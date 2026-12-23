import type { AppEnv } from "./types";

interface ResendResponse {
  id?: string;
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
    throw new Error(`Email provider rejected the request (${response.status}).`);
  }

  const result = (await response.json()) as ResendResponse;
  if (!result.id) {
    throw new Error("Email provider returned no delivery identifier.");
  }

  return result.id;
}
