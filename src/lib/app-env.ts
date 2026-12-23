import { createDatabase } from "./postgres";
import type { AppEnv } from "./types";

export function getAppEnv(): AppEnv {
  const databaseUrl = requiredEnvironmentVariable("DATABASE_URL");

  return {
    DATABASE_URL: databaseUrl,
    DB: createDatabase(databaseUrl),
    APP_BASE_URL: requiredEnvironmentVariable("APP_BASE_URL"),
    BETTER_AUTH_SECRET: requiredEnvironmentVariable("BETTER_AUTH_SECRET"),
    ADMIN_SETUP_TOKEN: process.env.ADMIN_SETUP_TOKEN,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_FROM: process.env.RESEND_FROM,
    TURNSTILE_SECRET_KEY: process.env.TURNSTILE_SECRET_KEY,
    TURNSTILE_SITE_KEY: process.env.TURNSTILE_SITE_KEY,
  };
}

function requiredEnvironmentVariable(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Required environment variable ${name} is not configured.`);
  }
  return value;
}
