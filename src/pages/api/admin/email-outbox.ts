import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { dispatchEmailOutbox } from "../../../lib/notifications";
import { authorizeAdmin } from "../../../lib/guards";
import { json, sameOrigin } from "../../../lib/security";
import type { AppEnv } from "../../../lib/types";
import { z } from "zod";

const retrySchema = z.object({ outboxId: z.uuid() }).strict();

export const GET: APIRoute = async ({ request }) => {
  const appEnv = env as AppEnv;
  const authorization = await authorizeAdmin(request, appEnv, ["superadmin"]);
  if (authorization instanceof Response) return authorization;

  const deliveries = await appEnv.DB.prepare(
    `SELECT id, event_type, status, attempts, last_error, created_at, sent_at
     FROM email_outbox
     ORDER BY created_at DESC
     LIMIT 50`,
  ).all();

  return json({ deliveries: deliveries.results });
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

  const parsed = retrySchema.safeParse(input);
  if (!parsed.success) return json({ error: "Invalid delivery identifier." }, 400);

  const sent = await dispatchEmailOutbox(appEnv, parsed.data.outboxId);
  return json({ ok: sent, status: sent ? "sent" : "failed" }, sent ? 200 : 502);
};
