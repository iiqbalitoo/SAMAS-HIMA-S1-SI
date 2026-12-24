import type { APIRoute } from "astro";
import { getAppEnv } from "../../lib/app-env";
import { activeAdmins } from "../../lib/db";
import { dispatchEmailOutbox } from "../../lib/notifications";
import { generateReportCode } from "../../lib/report-code";
import { reportSubmissionSchema } from "../../lib/reports";
import { consumeSubmissionLimit, getClientIp, json, sameOrigin, verifyTurnstile } from "../../lib/security";

const MAX_BODY_BYTES = 16_384;

export const POST: APIRoute = async ({ request }) => {
  const appEnv = getAppEnv();

  if (!sameOrigin(request, appEnv.APP_BASE_URL)) {
    return json({ error: "Invalid request origin." }, 403);
  }

  const contentType = request.headers.get("Content-Type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    return json({ error: "Content-Type must be application/json." }, 415);
  }

  const contentLength = Number(request.headers.get("Content-Length") ?? 0);
  if (contentLength > MAX_BODY_BYTES) {
    return json({ error: "Request body is too large." }, 413);
  }

  const ipAddress = getClientIp(request);
  if (!ipAddress) {
    return json({ error: "Request could not be verified." }, 400);
  }

  let input: unknown;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
      return json({ error: "Request body is too large." }, 413);
    }
    input = JSON.parse(raw);
  } catch {
    return json({ error: "Request body must be valid JSON." }, 400);
  }

  const parsed = reportSubmissionSchema.safeParse(input);
  if (!parsed.success) {
    return json(
      {
        error: "Please check the required report fields.",
        fields: parsed.error.issues.map(({ path, message }) => ({
          field: path.join("."),
          message,
        })),
      },
      400,
    );
  }

  try {
    if (!(await consumeSubmissionLimit(appEnv, ipAddress))) {
      return json(
        { error: "Submission limit reached. Try again in a minute." },
        429,
        { "Retry-After": "60" },
      );
    }

    if (!(await verifyTurnstile(appEnv, parsed.data.turnstileToken, ipAddress))) {
      return json({ error: "Spam verification failed. Please try again." }, 400);
    }
  } catch (error) {
    console.error("Report security verification failed.", {
      reason: error instanceof Error ? error.message : "Unknown verification error.",
    });
    return json({ error: "Secure submission is temporarily unavailable." }, 503);
  }

  let reportId = generateReportCode();
  const now = new Date().toISOString();
  const outboxId = crypto.randomUUID();

  try {
    const admins = await activeAdmins(appEnv);
    if (admins.length === 0) {
      return json({ error: "The reporting channel is not ready yet." }, 503);
    }

    let uniqueCodeFound = false;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const existing = await appEnv.DB.prepare(
        "SELECT id FROM reports WHERE id = ?",
      )
        .bind(reportId)
        .first<{ id: string }>();
      if (!existing) {
        uniqueCodeFound = true;
        break;
      }
      reportId = generateReportCode();
    }
    if (!uniqueCodeFound) {
      throw new Error("Could not allocate a unique report code.");
    }

    const category = await appEnv.DB.prepare(
      "SELECT id FROM report_categories WHERE id = ? AND active = TRUE",
    )
      .bind(parsed.data.categoryId)
      .first<{ id: string }>();
    if (!category) {
      return json({ error: "This report category is not available." }, 400);
    }

    const notificationStatements = admins.map((admin) =>
      appEnv.DB.prepare(
        `INSERT INTO notifications
          (id, user_id, report_id, title, message, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(
        crypto.randomUUID(),
        admin.id,
        reportId,
        "Laporan baru masuk",
        `Laporan ${reportId} menunggu ditinjau.`,
        now,
      ),
    );

    await appEnv.DB.batch([
      appEnv.DB.prepare(
        `INSERT INTO reports
          (id, category_id, title, details, name, contact, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'baru', ?, ?)`,
      ).bind(
        reportId,
        parsed.data.categoryId,
        parsed.data.title,
        parsed.data.details,
        parsed.data.name ?? null,
        parsed.data.contact ?? null,
        now,
        now,
      ),
      ...notificationStatements,
      appEnv.DB.prepare(
        `INSERT INTO email_outbox
          (id, event_type, payload_json, status, created_at)
         VALUES (?, 'new_report', ?, 'queued', ?)`,
      ).bind(outboxId, JSON.stringify({ reportId }), now),
      appEnv.DB.prepare(
        `INSERT INTO audit_log
          (id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at)
         VALUES (?, NULL, 'report.created', 'report', ?, ?, ?)`,
      ).bind(
        crypto.randomUUID(),
        reportId,
        JSON.stringify({ categoryId: parsed.data.categoryId }),
        now,
      ),
    ]);

    const emailSent = await dispatchEmailOutbox(appEnv, outboxId);
    if (!emailSent) {
      console.warn("Report was saved with an email notification pending.", { reportId });
    }

    return json(
      {
        ok: true,
        reportId,
        emailNotification: emailSent ? "sent" : "pending",
        message: "Laporan diterima. Simpan kode laporan ini untuk referensi Anda.",
      },
      201,
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown database error.";
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code ?? "")
        : "";
    console.error("Report submission failed while saving.", {
      reportId,
      code,
      reason,
    });
    return json(
      { error: "Laporan belum dapat disimpan. Coba lagi beberapa saat lagi." },
      500,
    );
  }
};

export const GET: APIRoute = async () =>
  json({ error: "Method not allowed." }, 405, { Allow: "POST" });
