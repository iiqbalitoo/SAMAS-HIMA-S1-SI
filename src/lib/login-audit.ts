import { writeAudit } from "./db.ts";
import type { AppEnv } from "./types";

interface SignInResponse {
  user?: {
    id?: unknown;
  };
}

export async function recordAdminLoginAudit(
  env: AppEnv,
  request: Request,
  response: Response,
): Promise<void> {
  if (response.ok) {
    const payload = (await response.clone().json()) as SignInResponse;
    const userId = payload.user?.id;
    if (typeof userId !== "string") return;

    const user = await env.DB.prepare(
      `SELECT id FROM "user"
       WHERE id = ? AND role IN ('admin', 'superadmin')`,
    )
      .bind(userId)
      .first<{ id: string }>();
    if (!user) return;

    await writeAudit(env, user.id, "auth.login_success", "user", user.id, {
      method: "email",
    });
    return;
  }

  const email = await getSubmittedEmail(request);
  const user = email
    ? await env.DB.prepare(
        `SELECT id FROM "user"
         WHERE lower(email) = ? AND role IN ('admin', 'superadmin')`,
      )
        .bind(email)
        .first<{ id: string }>()
    : null;

  await writeAudit(
    env,
    null,
    "auth.login_failed",
    user ? "user" : "auth",
    user?.id ?? null,
    {
      method: "email",
      statusCode: response.status,
    },
  );
}

async function getSubmittedEmail(request: Request): Promise<string | null> {
  const contentType = request.headers.get("Content-Type")?.toLowerCase() ?? "";
  let email: unknown;

  try {
    if (contentType.startsWith("application/json")) {
      const body: unknown = await request.json();
      if (body && typeof body === "object" && "email" in body) {
        email = body.email;
      }
    } else if (contentType.startsWith("application/x-www-form-urlencoded")) {
      email = new URLSearchParams(await request.text()).get("email");
    }
  } catch {
    return null;
  }

  if (typeof email !== "string") return null;
  const normalized = email.trim().toLowerCase();
  return normalized.length <= 254 && normalized.includes("@") ? normalized : null;
}
