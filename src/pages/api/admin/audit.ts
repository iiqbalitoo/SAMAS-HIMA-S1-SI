import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { authorizeAdmin } from "../../../lib/guards";
import { json } from "../../../lib/security";
import type { AppEnv } from "../../../lib/types";

export const GET: APIRoute = async ({ request }) => {
  const appEnv = env as AppEnv;
  const authorization = await authorizeAdmin(request, appEnv, ["superadmin"]);
  if (authorization instanceof Response) return authorization;

  const events = await appEnv.DB.prepare(
    `SELECT a.id, a.action, a.entity_type, a.entity_id, a.metadata_json,
            a.created_at, u.name AS actor_name, u.email AS actor_email
     FROM audit_log a
     LEFT JOIN "user" u ON u.id = a.actor_user_id
     ORDER BY a.created_at DESC
     LIMIT 100`,
  ).all();

  return json({ events: events.results });
};
