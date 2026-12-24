import type { APIRoute } from "astro";
import { getAppEnv } from "../../../../lib/app-env";
import { authorizeAdmin } from "../../../../lib/guards";
import { deleteReportWithAudit } from "../../../../lib/report-deletion";
import { reportStatusSchema } from "../../../../lib/reports";
import { json, sameOrigin } from "../../../../lib/security";
import { z } from "zod";

const deleteConfirmationSchema = z
  .object({ confirmation: z.string().min(1).max(128) })
  .strict();

export const GET: APIRoute = async ({ request, params }) => {
  const appEnv = getAppEnv();
  const authorization = await authorizeAdmin(request, appEnv);
  if (authorization instanceof Response) return authorization;

  const report = await appEnv.DB.prepare(
    `SELECT r.id, r.category_id, c.label AS category, r.title, r.details,
            r.status, r.created_at, r.updated_at, r.closed_at
     FROM reports r
     JOIN report_categories c ON c.id = r.category_id
     WHERE r.id = ?`,
  )
    .bind(params.id)
    .first();
  if (!report) return json({ error: "Report not found." }, 404);

  const notes = await appEnv.DB.prepare(
    `SELECT n.id, n.body, n.created_at, u.name AS author
     FROM report_notes n
     JOIN "user" u ON u.id = n.author_user_id
     WHERE n.report_id = ?
     ORDER BY n.created_at DESC`,
  )
    .bind(params.id)
    .all();

  return json({ report, notes: notes.results });
};

export const PATCH: APIRoute = async ({ request, params }) => {
  const appEnv = getAppEnv();
  if (!sameOrigin(request, appEnv.APP_BASE_URL)) {
    return json({ error: "Invalid request origin." }, 403);
  }

  const authorization = await authorizeAdmin(request, appEnv);
  if (authorization instanceof Response) return authorization;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json({ error: "Request body must be valid JSON." }, 400);
  }

  const parsed = reportStatusSchema.safeParse(input);
  if (!parsed.success) {
    return json({ error: "Invalid report update." }, 400);
  }

  const current = await appEnv.DB.prepare(
    "SELECT status FROM reports WHERE id = ?",
  )
    .bind(params.id)
    .first<{ status: string }>();
  if (!current) return json({ error: "Report not found." }, 404);

  const now = new Date().toISOString();
  const statements = [
    appEnv.DB.prepare(
      `UPDATE reports
       SET status = ?, updated_at = ?, closed_at = ?
       WHERE id = ?`,
    ).bind(
      parsed.data.status,
      now,
      parsed.data.status === "selesai" ? now : null,
      params.id,
    ),
  ];

  if (parsed.data.note) {
    statements.push(
      appEnv.DB.prepare(
        `INSERT INTO report_notes (id, report_id, author_user_id, body, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      ).bind(
        crypto.randomUUID(),
        params.id,
        authorization.user.id,
        parsed.data.note,
        now,
      ),
    );
  }

  statements.push(
    appEnv.DB.prepare(
      `INSERT INTO audit_log
        (id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at)
       VALUES (?, ?, 'report.updated', 'report', ?, ?, ?)`,
    ).bind(
      crypto.randomUUID(),
      authorization.user.id,
      params.id,
      JSON.stringify({
        previousStatus: current.status,
        status: parsed.data.status,
        noteAdded: Boolean(parsed.data.note),
      }),
      now,
    ),
  );

  await appEnv.DB.batch(statements);
  return json({ ok: true, status: parsed.data.status });
};

export const DELETE: APIRoute = async ({ request, params }) => {
  const appEnv = getAppEnv();
  if (!sameOrigin(request, appEnv.APP_BASE_URL)) {
    return json({ error: "Invalid request origin." }, 403);
  }

  const authorization = await authorizeAdmin(request, appEnv, ["superadmin"]);
  if (authorization instanceof Response) return authorization;

  const reportId = params.id;
  if (!reportId) return json({ error: "Report not found." }, 404);

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json({ error: "Request body must be valid JSON." }, 400);
  }

  const parsed = deleteConfirmationSchema.safeParse(input);
  if (!parsed.success || parsed.data.confirmation !== reportId) {
    return json(
      { error: "Type the exact report ID to confirm permanent deletion." },
      400,
    );
  }

  const deleted = await deleteReportWithAudit(
    appEnv,
    reportId,
    authorization.user.id,
  );
  if (!deleted) return json({ error: "Report not found." }, 404);

  return json({ ok: true });
};
