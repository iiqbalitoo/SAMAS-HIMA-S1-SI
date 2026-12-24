import type { APIRoute } from "astro";
import { getAppEnv } from "../../../lib/app-env";
import { normalizeReportCode } from "../../../lib/report-code";
import { json } from "../../../lib/security";

export const GET: APIRoute = async ({ request }) => {
  const raw = new URL(request.url).searchParams.get("code") ?? "";
  const code = normalizeReportCode(raw);
  if (!code) {
    return json({ error: "Masukkan kode tiket yang valid." }, 400);
  }

  const appEnv = getAppEnv();
  const ticket = await appEnv.DB.prepare(
    `SELECT status, created_at, updated_at, closed_at
     FROM reports
     WHERE id = ?`,
  )
    .bind(code)
    .first<{
      status: "baru" | "ditinjau" | "ditindaklanjuti" | "selesai";
      created_at: string;
      updated_at: string;
      closed_at: string | null;
    }>();

  if (!ticket) {
    return json({ error: "Kode tiket tidak ditemukan. Periksa kembali kode yang kamu simpan." }, 404);
  }

  return json({
    ticket: {
      status: ticket.status,
      createdAt: ticket.created_at,
      updatedAt: ticket.updated_at,
      closedAt: ticket.closed_at,
    },
  });
};
