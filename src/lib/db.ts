import type { AppEnv } from "./types";

export async function writeAudit(
  env: AppEnv,
  actorUserId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO audit_log
      (id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      crypto.randomUUID(),
      actorUserId,
      action,
      entityType,
      entityId,
      JSON.stringify(metadata),
      new Date().toISOString(),
    )
    .run();
}

export async function activeAdmins(env: AppEnv): Promise<
  Array<{ id: string; email: string }>
> {
  const result = await env.DB.prepare(
    `SELECT id, email
     FROM "user"
     WHERE role IN ('admin', 'superadmin')
       AND COALESCE(banned, FALSE) = FALSE
       AND COALESCE("twoFactorEnabled", FALSE) = TRUE`,
  ).all<{ id: string; email: string }>();

  return result.results;
}
