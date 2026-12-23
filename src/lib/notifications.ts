import { activeAdmins } from "./db";
import { sendEmail } from "./email";
import type { AppEnv } from "./types";

export async function queueAdminNotification(
  env: AppEnv,
  reportId: string,
  title: string,
  message: string,
): Promise<string> {
  const recipients = await activeAdmins(env);
  if (recipients.length === 0) {
    throw new Error("No active admin with MFA is configured.");
  }

  const now = new Date().toISOString();
  const outboxId = crypto.randomUUID();
  const statements = recipients.map((recipient) =>
    env.DB.prepare(
      `INSERT INTO notifications
        (id, user_id, report_id, title, message, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).bind(
      crypto.randomUUID(),
      recipient.id,
      reportId,
      title,
      message,
      now,
    ),
  );

  statements.push(
    env.DB.prepare(
      `INSERT INTO email_outbox
        (id, event_type, payload_json, status, created_at)
       VALUES (?, 'new_report', ?, 'queued', ?)`,
    ).bind(outboxId, JSON.stringify({ reportId }), now),
  );

  await env.DB.batch(statements);
  return outboxId;
}

export async function dispatchEmailOutbox(
  env: AppEnv,
  outboxId: string,
): Promise<boolean> {
  const row = await env.DB.prepare(
    `SELECT id, event_type, payload_json, status
     FROM email_outbox
     WHERE id = ?`,
  )
    .bind(outboxId)
    .first<{
      id: string;
      event_type: string;
      payload_json: string;
      status: "queued" | "sent" | "failed";
    }>();

  if (!row) {
    throw new Error("Email outbox item was not found.");
  }

  if (row.status === "sent") return true;

  try {
    const recipients = await activeAdmins(env);
    const payload = JSON.parse(row.payload_json) as { reportId?: string };
    if (!payload.reportId || row.event_type !== "new_report") {
      throw new Error("Email outbox item has an unsupported payload.");
    }

    await sendEmail(
      env,
      recipients.map(({ email }) => email),
      `Laporan baru ${payload.reportId}`,
      `Ada laporan baru yang menunggu ditinjau.\n\nID laporan: ${payload.reportId}\nBuka dashboard: ${new URL(`/admin/reports/${payload.reportId}`, env.APP_BASE_URL)}`,
    );

    await env.DB.prepare(
      `UPDATE email_outbox
       SET status = 'sent', attempts = attempts + 1, last_error = NULL, sent_at = ?
       WHERE id = ?`,
    )
      .bind(new Date().toISOString(), outboxId)
      .run();

    return true;
  } catch (error) {
    const reason =
      error instanceof Error ? error.message.slice(0, 300) : "Unknown email error.";
    await env.DB.prepare(
      `UPDATE email_outbox
       SET status = 'failed', attempts = attempts + 1, last_error = ?
       WHERE id = ?`,
    )
      .bind(reason, outboxId)
      .run();
    console.error("Admin notification email failed.", { outboxId, reason });
    return false;
  }
}
