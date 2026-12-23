import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

const timestampColumn = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "date" });

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image: text("image"),
  createdAt: timestampColumn("createdAt").notNull(),
  updatedAt: timestampColumn("updatedAt").notNull(),
  role: text("role").default("user"),
  banned: boolean("banned").default(false),
  banReason: text("banReason"),
  banExpires: timestampColumn("banExpires"),
  twoFactorEnabled: boolean("twoFactorEnabled").default(false),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestampColumn("expiresAt").notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestampColumn("createdAt").notNull(),
  updatedAt: timestampColumn("updatedAt").notNull(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  impersonatedBy: text("impersonatedBy"),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("accessToken"),
  refreshToken: text("refreshToken"),
  idToken: text("idToken"),
  accessTokenExpiresAt: timestampColumn("accessTokenExpiresAt"),
  refreshTokenExpiresAt: timestampColumn("refreshTokenExpiresAt"),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestampColumn("createdAt").notNull(),
  updatedAt: timestampColumn("updatedAt").notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestampColumn("expiresAt").notNull(),
  createdAt: timestampColumn("createdAt").notNull(),
  updatedAt: timestampColumn("updatedAt").notNull(),
});

export const twoFactor = pgTable("twoFactor", {
  id: text("id").primaryKey(),
  secret: text("secret").notNull(),
  backupCodes: text("backupCodes").notNull(),
  userId: text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  verified: boolean("verified").default(true),
  failedVerificationCount: integer("failedVerificationCount").default(0),
  lockedUntil: timestampColumn("lockedUntil"),
});

export const authSchema = { user, session, account, verification, twoFactor };
