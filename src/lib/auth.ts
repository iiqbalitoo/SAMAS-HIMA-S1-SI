import { betterAuth } from "better-auth";
import { admin, twoFactor } from "better-auth/plugins";
import { sendEmail } from "./email";
import type { AppEnv } from "./types";

const MIN_SECRET_LENGTH = 32;

export function createAuth(env: AppEnv, allowSignUp = false) {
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
    database: env.DB,
    emailAndPassword: {
      enabled: true,
      disableSignUp: !allowSignUp,
      minPasswordLength: 14,
      maxPasswordLength: 128,
      sendResetPassword: async ({ user, url }) => {
        await sendEmail(
          env,
          [user.email],
          "Atur ulang kata sandi akun HIMA SI",
          `Halo ${user.name},\n\nGunakan tautan berikut untuk mengatur ulang kata sandi akun admin Anda:\n${url}\n\nJika Anda tidak meminta tautan ini, abaikan email ini.`,
        );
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
        ipAddressHeaders: ["cf-connecting-ip"],
      },
    },
    plugins: [
      admin({
        defaultRole: "user",
        adminRoles: ["superadmin"],
      }),
      twoFactor({
        issuer: "HIMA SI",
      }),
    ],
  });
}
