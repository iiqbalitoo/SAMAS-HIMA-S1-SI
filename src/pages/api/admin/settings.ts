import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { writeAudit } from "../../../lib/db";
import { authorizeAdmin } from "../../../lib/guards";
import { json, sameOrigin } from "../../../lib/security";
import type { AppEnv } from "../../../lib/types";
import { z } from "zod";

const settingsSchema = z
  .object({
    retentionDays: z.union([
      z.literal(0),
      z.literal(30),
      z.literal(90),
      z.literal(180),
    ]),
  })
  .strict();

const purgeSchema = z
  .object({ confirmation: z.literal("PURGE_CLOSED_REPORTS") })
  .strict();

export const GET: APIRoute = async ({ request }) => {
  const appEnv = env as AppEnv;
  const authorization = await authorizeAdmin(request, appEnv, ["superadmin"]);
  if (authorization instanceof Response) return authorization;

  const [setting, categories, delivery] = await Promise.all([
    appEnv.DB.prepare(
      "SELECT value FROM system_settings WHERE key = 'report_retention_days'",
    ).first<{ value: string }>(),
    appEnv.DB.prepare(
      "SELECT id, label, active, sort_order FROM report_categories ORDER BY sort_order",
    ).all(),
    appEnv.DB.prepare(
      `SELECT COUNT(*) AS count FROM email_outbox WHERE status = 'failed'`,
    ).first<{ count: number }>(),
  ]);

  return json({
    retentionDays: Number(setting?.value ?? 0),
    automaticDeletion: false,
    categories: categories.results,
    emailConfigured: Boolean(appEnv.RESEND_API_KEY && appEnv.RESEND_FROM),
    turnstileConfigured: Boolean(
      appEnv.TURNSTILE_SECRET_KEY && appEnv.TURNSTILE_SITE_KEY,
    ),
    failedEmailNotifications: delivery?.count ?? 0,
  });
};

export const PATCH: APIRoute = async ({ request }) => {
  const appEnv = env as AppEnv;
  if (!sameOrigin(request, appEnv.APP_BASE_URL)) {
    return json({ error: "Invalid request origin." }, 403);
  }

  const authorization = await authorizeAdmin(request, appEnv, ["superadmin"]);
  if (authorization instanceof Response) return authorization;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json({ error: "Request body must be valid JSON." }, 400);
  }

  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return json({ error: "Invalid settings." }, 400);

  const now = new Date().toISOString();
  await appEnv.DB.prepare(
    `INSERT INTO system_settings (key, value, updated_at)
     VALUES ('report_retention_days', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  )
    .bind(String(parsed.data.retentionDays), now)
    .run();
  await writeAudit(
    appEnv,
    authorization.user.id,
    "settings.retention_updated",
    "settings",
    "report_retention_days",
    { retentionDays: parsed.data.retentionDays },
  );

  return json({
    ok: true,
    retentionDays: parsed.data.retentionDays,
    automaticDeletion: false,
  });
};

export const POST: APIRoute = async ({ request }) => {
  const appEnv = env as AppEnv;
  if (!sameOrigin(request, appEnv.APP_BASE_URL)) {
    return json({ error: "Invalid request origin." }, 403);
  }

  const authorization = await authorizeAdmin(request, appEnv, ["superadmin"]);
  if (authorization instanceof Response) return authorization;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json({ error: "Request body must be valid JSON." }, 400);
  }

  if (!purgeSchema.safeParse(input).success) {
    return json({ error: "Explicit purge confirmation is required." }, 400);
  }

  const setting = await appEnv.DB.prepare(
    "SELECT value FROM system_settings WHERE key = 'report_retention_days'",
  ).first<{ value: string }>();
  const retentionDays = Number(setting?.value ?? 0);
  if (![30, 90, 180].includes(retentionDays)) {
    return json({ error: "Set a retention period before manual cleanup." }, 409);
  }

  const cutoff = new Date(Date.now() - retentionDays * 86_400_000).toISOString();
  const now = new Date().toISOString();
  const deleteResult = await appEnv.DB.prepare(
    `DELETE FROM reports
     WHERE status = 'selesai' AND closed_at IS NOT NULL AND closed_at < ?`,
  )
    .bind(cutoff)
    .run();
  const deletedCount = deleteResult.meta.changes;

  await writeAudit(
    appEnv,
    authorization.user.id,
    "reports.manual_retention_purge",
    "reports",
    null,
    { retentionDays, deletedCount, cutoff, at: now },
  );

  return json({ ok: true, deletedCount, retentionDays });
};
