import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { createAuth } from "../../../lib/auth";
import type { AppEnv } from "../../../lib/types";
import { json } from "../../../lib/security";

export const ALL: APIRoute = async ({ request }) => {
  const auth = createAuth(env as AppEnv);
  const path = new URL(request.url).pathname;

  if (path.startsWith("/api/auth/admin/")) {
    const session = await auth.api.getSession({ headers: request.headers });
    if (
      !session ||
      session.user.role !== "superadmin" ||
      !session.user.twoFactorEnabled
    ) {
      return json({ error: "Superadmin access required." }, 403);
    }

    if (path.includes("impersonate")) {
      return json({ error: "This operation is disabled." }, 404);
    }
  }

  return auth.handler(request);
};
