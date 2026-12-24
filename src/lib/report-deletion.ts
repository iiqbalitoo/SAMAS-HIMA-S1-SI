import type { AppEnv } from "./types";

const DELETE_REPORT_SQL = `
WITH removed_report AS (
  DELETE FROM reports
  WHERE id = ?
  RETURNING id, status
),
removed_outbox AS (
  DELETE FROM email_outbox
  WHERE event_type = 'new_report'
    AND payload_json::jsonb ->> 'reportId' IN (
      SELECT id FROM removed_report
    )
  RETURNING id
),
audit_entry AS (
  INSERT INTO audit_log
    (id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at)
  SELECT ?, ?, 'report.deleted', 'report', removed_report.id,
         jsonb_build_object(
           'previousStatus', removed_report.status,
           'emailOutboxRowsRemoved', (SELECT count(*) FROM removed_outbox)
         )::text,
         ?
  FROM removed_report
  RETURNING entity_id
)
SELECT entity_id FROM audit_entry;
`;

export async function deleteReportWithAudit(
  env: AppEnv,
  reportId: string,
  actorUserId: string,
): Promise<boolean> {
  const result = await env.DB.prepare(DELETE_REPORT_SQL)
    .bind(reportId, crypto.randomUUID(), actorUserId, new Date().toISOString())
    .first<{ entity_id: string }>();

  return result?.entity_id === reportId;
}
