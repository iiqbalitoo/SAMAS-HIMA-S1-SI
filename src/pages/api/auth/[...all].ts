import type { APIRoute } from "astro";
import { getAppEnv } from "../../../lib/app-env";
import { createAuth } from "../../../lib/auth";
import { recordAdminLoginAudit } from "../../../lib/login-audit";
import { json } from "../../../lib/security";

export const ALL: APIRoute = async ({ request }) => {
  const appEnv = getAppEnv();
  const auth = createAuth(appEnv);
  const path = new URL(request.url).pathname;

  if (path.startsWith("/api/auth/admin/")) {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session || session.user.role !== "superadmin") {
      return json({ error: "Superadmin access required." }, 403);
    }

    if (path.includes("impersonate")) {
      return json({ error: "This operation is disabled." }, 404);
    }
  }

  const loginRequest =
    request.method === "POST" && path === "/api/auth/sign-in/email"
      ? request.clone()
      : null;
  const response = await auth.handler(request);

  if (loginRequest) {
    try {
      await recordAdminLoginAudit(appEnv, loginRequest, response);
    } catch (error) {
      console.error("Admin login audit write failed.", {
        reason: error instanceof Error ? error.message : "Unknown audit error.",
      });
    }
  }

  return response;
};
