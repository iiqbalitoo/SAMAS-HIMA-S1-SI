import type { AppEnv } from "./types";

interface ResendResponse {
  id?: string;
}

interface ResendErrorResponse {
  name?: unknown;
  message?: unknown;
}

export async function sendEmail(
  env: AppEnv,
  recipients: string[],
  subject: string,
  text: string,
): Promise<string> {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM) {
    throw new Error("Email delivery is not configured.");
  }

  if (recipients.length === 0) {
    throw new Error("No active admin email recipients are configured.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.RESEND_FROM,
      to: recipients,
      subject,
      text,
    }),
  });

  if (!response.ok) {
    const detail = await readResendError(response);
    throw new Error(
      `Email provider rejected the request (${response.status})${detail ? `: ${detail}` : "."}`,
    );
  }

  const result = (await response.json()) as ResendResponse;
  if (!result.id) {
    throw new Error("Email provider returned no delivery identifier.");
  }

  return result.id;
}

async function readResendError(response: Response): Promise<string> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return "";
  }

  if (!payload || typeof payload !== "object") return "";
  const error = payload as ResendErrorResponse;
  const name = safeErrorText(error.name);
  const message = safeErrorText(error.message);
  return [name, message].filter(Boolean).join(": ").slice(0, 220);
}

function safeErrorText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(
      /[A-Z0-9._%+-]+@([A-Z0-9.-]+\.[A-Z]{2,})/gi,
      "[email redacted]@$1",
    )
    .replace(/\bBearer\s+\S+/gi, "Bearer [credential redacted]")
    .replace(/\bre_[A-Za-z0-9_-]{20,}\b/g, "[credential redacted]")
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 160);
}
