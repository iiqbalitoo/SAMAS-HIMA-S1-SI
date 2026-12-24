import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { adminAc, userAc } from "better-auth/plugins/admin/access";
import { admin } from "better-auth/plugins";
import { drizzle } from "drizzle-orm/neon-serverless";
import { authSchema } from "./auth-schema";
import { sendEmail } from "./email";
import { getPostgresPool } from "./postgres";
import type { AppEnv } from "./types";

const MIN_SECRET_LENGTH = 32;

export interface ResetPasswordEmailResult {
  success: boolean;
  error?: string;
}

export function createAuth(
  env: AppEnv,
  allowSignUp = false,
  onResetPasswordEmailResult?: (result: ResetPasswordEmailResult) => void,
) {
  if (env.BETTER_AUTH_SECRET.length < MIN_SECRET_LENGTH) {
    throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters.");
  }

  const appOrigin = new URL(env.APP_BASE_URL);
  if (appOrigin.protocol !== "https:" && appOrigin.hostname !== "localhost") {
    throw new Error("APP_BASE_URL must use HTTPS outside local development.");
  }

  return betterAuth({
    appName: "HIMA SI Pelaporan",
    baseURL: env.APP_BASE_URL,
    trustedOrigins: [env.APP_BASE_URL],
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(
      drizzle({ client: getPostgresPool(env.DATABASE_URL), schema: authSchema }),
      { provider: "pg", schema: authSchema },
    ),
    emailAndPassword: {
      enabled: true,
      disableSignUp: !allowSignUp,
      minPasswordLength: 14,
      maxPasswordLength: 128,
      sendResetPassword: async ({ user, url }) => {
        try {
          await sendEmail(
            env,
            [user.email],
            "Atur ulang kata sandi akun HIMA SI",
            `Halo ${user.name},\n\nGunakan tautan berikut untuk mengatur ulang kata sandi akun admin Anda:\n${url}\n\nJika Anda tidak meminta tautan ini, abaikan email ini.`,
          );
          onResetPasswordEmailResult?.({ success: true });
        } catch (error) {
          const reason =
            error instanceof Error ? error.message : "Unknown email error.";
          onResetPasswordEmailResult?.({ success: false, error: reason });
          console.error("Password reset email failed.", {
            reason,
          });
          throw error;
        }
      },
    },
    session: {
      expiresIn: 8 * 60 * 60,
      updateAge: 15 * 60,
      freshAge: 15 * 60,
    },
    advanced: {
      cookiePrefix: "hima-si",
      ipAddress: {
        ipAddressHeaders: ["x-real-ip", "x-forwarded-for"],
      },
    },
    plugins: [
      admin({
        defaultRole: "user",
        adminRoles: ["superadmin"],
        roles: {
          user: userAc,
          admin: userAc,
          superadmin: adminAc,
        },
      }),
    ],
  });
}
