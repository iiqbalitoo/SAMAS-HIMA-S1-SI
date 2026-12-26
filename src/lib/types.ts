export interface DatabaseResult<T = unknown> {
  results: T[];
  success: boolean;
  meta: {
    changes: number;
  };
}

export interface DatabasePreparedStatement {
  bind(...values: unknown[]): DatabasePreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<DatabaseResult<T>>;
  run(): Promise<DatabaseResult>;
}

export interface AppDatabase {
  prepare(query: string): DatabasePreparedStatement;
  batch(statements: DatabasePreparedStatement[]): Promise<DatabaseResult[]>;
}

export interface AppEnv {
  DATABASE_URL: string;
  DB: AppDatabase;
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
