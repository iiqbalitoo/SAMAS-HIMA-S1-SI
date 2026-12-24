import type { AppEnv } from "./types";

export function json(
  body: unknown,
  status = 200,
  additionalHeaders?: HeadersInit,
): Response {
  const headers = new Headers(additionalHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Content-Type-Options", "nosniff");

  return new Response(JSON.stringify(body), { status, headers });
}

export function sameOrigin(request: Request, appBaseUrl: string): boolean {
  const origin = request.headers.get("Origin");
  if (!origin) return false;

  try {
    return new URL(origin).origin === new URL(appBaseUrl).origin;
  } catch {
    return false;
  }
}

export function getClientIp(request: Request): string | null {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && isValidIp(realIp)) return realIp;

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const addresses = forwarded.split(",").map((address) => address.trim());
    const clientAddress = addresses.find((address) => isValidIp(address));
    if (clientAddress) return clientAddress;
  }

  return null;
}

function isValidIp(value: string): boolean {
  return /^[0-9a-fA-F:.]{3,45}$/.test(value) && !value.includes(" ");
}

export async function consumeSubmissionLimit(
  env: AppEnv,
  ipAddress: string,
): Promise<boolean> {
  const key = await createPrivateRateKey(env.BETTER_AUTH_SECRET, ipAddress);
  const bucket = Math.floor(Date.now() / 60_000);
  const result = await env.DB.prepare(
    `INSERT INTO rate_limits AS current_limit (key, bucket, count)
     VALUES (?, ?, 1)
     ON CONFLICT(key, bucket) DO UPDATE SET count = current_limit.count + 1
     WHERE current_limit.count < 5
     RETURNING current_limit.count`,
  )
    .bind(key, bucket)
    .first<{ count: number }>();

  if (bucket % 60 === 0) {
    await env.DB.prepare("DELETE FROM rate_limits WHERE bucket < ?")
      .bind(bucket - 60)
      .run();
  }

  return result !== null;
}

export async function verifyTurnstile(
  env: AppEnv,
  token: string,
  ipAddress: string,
): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_SITE_KEY) {
    throw new Error("Turnstile is not configured.");
  }

  const body = new URLSearchParams({
    secret: env.TURNSTILE_SECRET_KEY,
    response: token,
    remoteip: ipAddress,
  });

  const response = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    },
  );

  if (!response.ok) {
    throw new Error(`Turnstile verification failed (${response.status}).`);
  }

  const result = (await response.json()) as {
    success?: boolean;
    hostname?: string;
    action?: string;
  };

  return (
    result.success === true &&
    result.hostname === new URL(env.APP_BASE_URL).hostname &&
    result.action === "report_submit"
  );
}

async function createPrivateRateKey(secret: string, value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value),
  );

  return Array.from(new Uint8Array(signature), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
