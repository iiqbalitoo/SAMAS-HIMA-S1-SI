export interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta: {
    changes: number;
  };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<D1Result[]>;
}

export interface AppEnv {
  DB: D1Database;
  APP_BASE_URL: string;
  BETTER_AUTH_SECRET: string;
  ADMIN_SETUP_TOKEN?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  TURNSTILE_SECRET_KEY?: string;
  TURNSTILE_SITE_KEY?: string;
}

export type AdminRole = "admin" | "superadmin";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role?: string | null;
  twoFactorEnabled?: boolean | null;
}
