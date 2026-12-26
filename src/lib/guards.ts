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

const STEP_UP_MAX_AGE_MS = 5 * 60 * 1000; // 5 menit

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

/**
 * Step-up auth untuk aksi destruktif (hapus laporan, nonaktifkan admin, dll.).
 * Mengharuskan MFA aktif dan sesi segar (re-autentikasi dalam batas waktu).
 */
export async function requireStepUpAuth(
  request: Request,
  env: AppEnv,
  allowedRoles: AdminRole[] = ["admin", "superadmin"],
): Promise<AdminAuthorization> {
  const result = await authorizeAdmin(request, env, allowedRoles);
  if (result instanceof Response) return result;

  const { auth, user } = result;

  if (!user.twoFactorEnabled) {
    return json(
      { error: "MFA TOTP wajib diaktifkan sebelum melakukan aksi ini." },
      403,
    );
  }

  const session = await auth.api.getSession({ headers: request.headers });
  const sessionDate =
    session?.session?.createdAt
      ? new Date(session.session.createdAt)
      : null;
  const now = Date.now();
  if (
    !sessionDate ||
    now - sessionDate.getTime() > STEP_UP_MAX_AGE_MS
  ) {
    return json(
      { error: "Autentikasi ulang diperlukan untuk aksi ini. Masuk kembali." },
      403,
    );
  }

  return { auth, user };
}
