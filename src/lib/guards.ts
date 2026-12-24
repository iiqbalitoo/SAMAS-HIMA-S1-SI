import { createAuth } from "./auth";
import type { ResetPasswordEmailResult } from "./auth";
import { json } from "./security";
import type { AdminRole, AppEnv, AuthenticatedUser } from "./types";

export type AdminAuthorization =
  | {
      auth: ReturnType<typeof createAuth>;
      user: AuthenticatedUser;
    }
  | Response;

export async function authorizeAdmin(
  request: Request,
  env: AppEnv,
  allowedRoles: AdminRole[] = ["admin", "superadmin"],
  onResetPasswordEmailResult?: (result: ResetPasswordEmailResult) => void,
): Promise<AdminAuthorization> {
  const auth = createAuth(env, false, onResetPasswordEmailResult);
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session) {
    return json({ error: "Authentication required." }, 401);
  }

  const user = session.user as AuthenticatedUser;
  if (!user.role || !allowedRoles.includes(user.role as AdminRole)) {
    return json({ error: "Insufficient permissions." }, 403);
  }

  return { auth, user };
}
