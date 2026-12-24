import type { APIRoute } from "astro";
import { getAppEnv } from "../../../../lib/app-env";
import { authorizeAdmin } from "../../../../lib/guards";
import {
  buildReportWorkbook,
  type WorkbookNote,
  type WorkbookReport,
  type WorkbookStatusChange,
} from "../../../../lib/report-workbook";
import { json } from "../../../../lib/security";

export const GET: APIRoute = async ({ request }) => {
  const appEnv = getAppEnv();
  const authorization = await authorizeAdmin(request, appEnv);
  if (authorization instanceof Response) return authorization;

  const reportResult = await appEnv.DB.prepare(
    `SELECT r.id, r.title, c.label AS category, r.status, r.details,
            r.created_at, r.updated_at, r.closed_at
     FROM reports r
     JOIN report_categories c ON c.id = r.category_id
     ORDER BY r.created_at DESC
     LIMIT ?`,
  )
    .bind(10_001)
    .all<WorkbookReport>();

  if (reportResult.results.length > 10_000) {
    return json(
      {
        error:
          "Rekap melebihi 10.000 laporan. Saring atau arsipkan data terlebih dahulu sebelum mengunduh.",
      },
      413,
    );
  }

  const noteResult = await appEnv.DB.prepare(
    `SELECT n.report_id, r.title AS report_title, u.name AS author,
            n.body, n.created_at
     FROM report_notes n
     JOIN reports r ON r.id = n.report_id
     JOIN "user" u ON u.id = n.author_user_id
     ORDER BY n.created_at DESC
     LIMIT ?`,
  )
    .bind(10_001)
    .all<WorkbookNote>();

  const historyResult = await appEnv.DB.prepare(
    `SELECT a.entity_id AS report_id, r.title AS report_title,
            a.metadata_json, a.created_at, COALESCE(u.name, 'Pengelola') AS actor
     FROM audit_log a
     JOIN reports r ON r.id = a.entity_id
     LEFT JOIN "user" u ON u.id = a.actor_user_id
     WHERE a.action = 'report.updated' AND a.entity_type = 'report'
     ORDER BY a.created_at DESC
     LIMIT ?`,
  )
    .bind(50_001)
    .all<{
      report_id: string;
      report_title: string;
      metadata_json: string;
      created_at: string | Date;
      actor: string;
    }>();

  if (noteResult.results.length > 10_000) {
    return json(
      {
        error:
          "Rekap memiliki lebih dari 10.000 catatan tindak lanjut dan belum dapat dimuat sebagai satu berkas.",
      },
      413,
    );
  }

  if (historyResult.results.length > 50_000) {
    return json(
      {
        error:
          "Rekap memiliki lebih dari 50.000 perubahan status dan belum dapat dimuat sebagai satu berkas.",
      },
      413,
    );
  }

  const statusChanges: WorkbookStatusChange[] = historyResult.results.map(
    (event) => {
      const metadata = JSON.parse(event.metadata_json) as {
        previousStatus?: unknown;
        status?: unknown;
        noteAdded?: unknown;
      };
      if (!isReportStatus(metadata.status)) {
        throw new Error(`Invalid report status in audit event ${event.report_id}.`);
      }
      if (
        metadata.previousStatus !== undefined &&
        !isReportStatus(metadata.previousStatus)
      ) {
        throw new Error(
          `Invalid previous report status in audit event ${event.report_id}.`,
        );
      }
      return {
        report_id: event.report_id,
        report_title: event.report_title,
        previous_status: isReportStatus(metadata.previousStatus)
          ? metadata.previousStatus
          : null,
        status: metadata.status,
        actor: event.actor,
        note_added: metadata.noteAdded === true,
        created_at: event.created_at,
      };
    },
  );

  const generatedAt = new Date();
  const workbook = await buildReportWorkbook({
    reports: reportResult.results,
    notes: noteResult.results,
    statusChanges,
    generatedBy: `${authorization.user.name} (${authorization.user.role === "superadmin" ? "Superadmin" : "Admin"})`,
    generatedAt,
  });
  const filename = `rekap-samas-${generatedAt.toISOString().slice(0, 10)}.xlsx`;
  const body = new ArrayBuffer(workbook.byteLength);
  new Uint8Array(body).set(workbook);

  return new Response(body, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": String(workbook.byteLength),
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "X-Content-Type-Options": "nosniff",
    },
  });
};

function isReportStatus(value: unknown): value is WorkbookReport["status"] {
  return (
    value === "baru" ||
    value === "ditinjau" ||
    value === "ditindaklanjuti" ||
    value === "selesai"
  );
}
