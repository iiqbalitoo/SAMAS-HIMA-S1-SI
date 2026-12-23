import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { authorizeAdmin } from "../../../lib/guards";
import { json, sameOrigin } from "../../../lib/security";
import type { AppEnv } from "../../../lib/types";
import { z } from "zod";

const notificationUpdateSchema = z
  .object({ notificationId: z.uuid() })
  .strict();

export const GET: APIRoute = async ({ request }) => {
  const appEnv = env as AppEnv;
  const authorization = await authorizeAdmin(request, appEnv);
  if (authorization instanceof Response) return authorization;

  const notifications = await appEnv.DB.prepare(
    `SELECT id, report_id, title, message, created_at, read_at
     FROM notifications
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT 50`,
  )
    .bind(authorization.user.id)
    .all();

  return json({ notifications: notifications.results });
};

export const PATCH: APIRoute = async ({ request }) => {
  const appEnv = env as AppEnv;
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

  const parsed = notificationUpdateSchema.safeParse(input);
  if (!parsed.success) return json({ error: "Invalid notification." }, 400);

  await appEnv.DB.prepare(
    `UPDATE notifications SET read_at = ?
     WHERE id = ? AND user_id = ? AND read_at IS NULL`,
  )
    .bind(new Date().toISOString(), parsed.data.notificationId, authorization.user.id)
    .run();

  return json({ ok: true });
};
