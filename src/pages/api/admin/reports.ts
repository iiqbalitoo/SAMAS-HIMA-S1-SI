import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { authorizeAdmin } from "../../../lib/guards";
import { json } from "../../../lib/security";
import type { AppEnv } from "../../../lib/types";

const allowedStatuses = new Set([
  "baru",
  "ditinjau",
  "ditindaklanjuti",
  "selesai",
]);

export const GET: APIRoute = async ({ request }) => {
  const appEnv = env as AppEnv;
  const authorization = await authorizeAdmin(request, appEnv);
  if (authorization instanceof Response) return authorization;

  const params = new URL(request.url).searchParams;
  const status = params.get("status") ?? "";
  const query = (params.get("q") ?? "").trim().slice(0, 100);
  const limit = parseBoundedInteger(params.get("limit"), 25, 1, 50);
  const offset = parseBoundedInteger(params.get("offset"), 0, 0, 10000);

  if (status && !allowedStatuses.has(status)) {
    return json({ error: "Invalid report status filter." }, 400);
  }

  const conditions: string[] = [];
  const values: string[] = [];
  if (status) {
    conditions.push("r.status = ?");
    values.push(status);
  }
  if (query) {
    conditions.push("(r.title LIKE ? OR r.id LIKE ?)");
    values.push(`%${query}%`, `%${query}%`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [reports, total] = await Promise.all([
    appEnv.DB.prepare(
      `SELECT r.id, r.category_id, c.label AS category, r.title, r.status,
              r.created_at, r.updated_at, r.closed_at
       FROM reports r
       JOIN report_categories c ON c.id = r.category_id
       ${where}
       ORDER BY r.created_at DESC
       LIMIT ? OFFSET ?`,
    )
      .bind(...values, limit, offset)
      .all(),
    appEnv.DB.prepare(
      `SELECT COUNT(*) AS count
       FROM reports r
       JOIN report_categories c ON c.id = r.category_id
       ${where}`,
    )
      .bind(...values)
      .first<{ count: number }>(),
  ]);

  return json({
    reports: reports.results,
    total: total?.count ?? 0,
    limit,
    offset,
  });
};

function parseBoundedInteger(
  value: string | null,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  if (value === null || !/^\d+$/.test(value)) return fallback;
  return Math.min(maximum, Math.max(minimum, Number(value)));
}
