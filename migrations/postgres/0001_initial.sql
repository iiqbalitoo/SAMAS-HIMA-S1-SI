CREATE TABLE IF NOT EXISTS "user" (
  id text PRIMARY KEY NOT NULL,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL DEFAULT false,
  image text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  role text DEFAULT 'user',
  banned boolean DEFAULT false,
  "banReason" text,
  "banExpires" timestamptz,
  "twoFactorEnabled" boolean DEFAULT false
);

CREATE TABLE IF NOT EXISTS "session" (
  id text PRIMARY KEY NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  token text NOT NULL UNIQUE,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "impersonatedBy" text
);

CREATE TABLE IF NOT EXISTS account (
  id text PRIMARY KEY NOT NULL,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS verification (
  id text PRIMARY KEY NOT NULL,
  identifier text NOT NULL,
  value text NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "twoFactor" (
  id text PRIMARY KEY NOT NULL,
  secret text NOT NULL,
  "backupCodes" text NOT NULL,
  "userId" text NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  verified boolean DEFAULT true,
  "failedVerificationCount" integer DEFAULT 0,
  "lockedUntil" timestamptz
);

CREATE INDEX IF NOT EXISTS session_user_id_idx ON "session" ("userId");
CREATE INDEX IF NOT EXISTS account_user_id_idx ON account ("userId");
CREATE INDEX IF NOT EXISTS verification_identifier_idx ON verification (identifier);
CREATE INDEX IF NOT EXISTS two_factor_secret_idx ON "twoFactor" (secret);
CREATE INDEX IF NOT EXISTS two_factor_user_id_idx ON "twoFactor" ("userId");

CREATE TABLE IF NOT EXISTS report_categories (
  id text PRIMARY KEY,
  label text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);

INSERT INTO report_categories (id, label, sort_order) VALUES
  ('aspirasi', 'Aspirasi dan saran', 1),
  ('akademik', 'Kendala akademik', 2),
  ('layanan', 'Pelayanan atau kegiatan HIMA SI', 3),
  ('kekerasan', 'Perundungan atau kekerasan', 4),
  ('lainnya', 'Lainnya', 5)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS reports (
  id text PRIMARY KEY,
  category_id text NOT NULL REFERENCES report_categories (id),
  title text NOT NULL CHECK (char_length(title) BETWEEN 5 AND 100),
  details text NOT NULL CHECK (char_length(details) BETWEEN 20 AND 3000),
  status text NOT NULL DEFAULT 'baru'
    CHECK (status IN ('baru', 'ditinjau', 'ditindaklanjuti', 'selesai')),
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  closed_at timestamptz
);

CREATE INDEX IF NOT EXISTS reports_created_at_idx ON reports (created_at DESC);
CREATE INDEX IF NOT EXISTS reports_status_idx ON reports (status, created_at DESC);

CREATE TABLE IF NOT EXISTS report_notes (
  id text PRIMARY KEY,
  report_id text NOT NULL REFERENCES reports (id) ON DELETE CASCADE,
  author_user_id text NOT NULL REFERENCES "user" (id),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS report_notes_report_idx
  ON report_notes (report_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  report_id text REFERENCES reports (id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL,
  read_at timestamptz
);

CREATE INDEX IF NOT EXISTS notifications_user_idx
  ON notifications (user_id, read_at, created_at DESC);

CREATE TABLE IF NOT EXISTS email_outbox (
  id text PRIMARY KEY,
  event_type text NOT NULL,
  payload_json text NOT NULL,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'sent', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL,
  sent_at timestamptz
);

CREATE INDEX IF NOT EXISTS email_outbox_status_idx
  ON email_outbox (status, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_log (
  id text PRIMARY KEY,
  actor_user_id text REFERENCES "user" (id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  metadata_json text NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS audit_log_created_at_idx
  ON audit_log (created_at DESC);

CREATE TABLE IF NOT EXISTS rate_limits (
  key text NOT NULL,
  bucket integer NOT NULL,
  count integer NOT NULL,
  PRIMARY KEY (key, bucket)
);

CREATE TABLE IF NOT EXISTS system_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL
);

INSERT INTO system_settings (key, value, updated_at) VALUES
  ('bootstrap_state', 'open', now()),
  ('report_retention_days', '0', now())
ON CONFLICT (key) DO NOTHING;
