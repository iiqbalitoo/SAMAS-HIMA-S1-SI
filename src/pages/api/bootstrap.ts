import type { APIRoute } from "astro";
import { getAppEnv } from "../../lib/app-env";
import { createAuth } from "../../lib/auth";
import { writeAudit } from "../../lib/db";
import { consumeSubmissionLimit, getClientIp, json, sameOrigin } from "../../lib/security";
import { z } from "zod";

const bootstrapSchema = z
  .object({
    token: z.string().min(32).max(512),
    name: z.string().trim().min(2).max(100),
    email: z.email().max(254),
    password: z.string().min(14).max(128),
  })
  .strict();

export const POST: APIRoute = async ({ request }) => {
  const appEnv = getAppEnv();

  if (!sameOrigin(request, appEnv.APP_BASE_URL)) {
    return json({ error: "Invalid request origin." }, 403);
  }

  const ipAddress = getClientIp(request);
  if (!ipAddress) {
    return json({ error: "Request could not be verified." }, 400);
  }
  if (!(await consumeSubmissionLimit(appEnv, ipAddress))) {
    return json(
      { error: "Terlalu banyak percobaan setup. Coba lagi dalam beberapa saat." },
      429,
      { "Retry-After": "60" },
    );
  }

  if (!appEnv.ADMIN_SETUP_TOKEN) {
    return json({ error: "Initial setup is disabled." }, 404);
  }

  const contentType = request.headers.get("Content-Type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return json({ error: "Content-Type must be application/json." }, 415);
  }

  const contentLength = Number(request.headers.get("Content-Length") ?? 0);
  if (contentLength > 4096) {
    return json({ error: "Request body is too large." }, 413);
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json({ error: "Request body must be valid JSON." }, 400);
  }

  const parsed = bootstrapSchema.safeParse(input);
  if (!parsed.success) {
    return json({ error: "Invalid setup details." }, 400);
  }

  if (!(await verifySetupToken(parsed.data.token, appEnv.ADMIN_SETUP_TOKEN))) {
    return json({ error: "Invalid setup token." }, 403);
  }

  const state = await appEnv.DB.prepare(
    "SELECT value FROM system_settings WHERE key = 'bootstrap_state'",
  ).first<{ value: string }>();
  if (state?.value !== "open") {
    return json({ error: "Initial setup has already been claimed." }, 409);
  }

  const userCount = await appEnv.DB.prepare('SELECT COUNT(*)::int AS count FROM "user"')
    .first<{ count: number }>();
  if ((userCount?.count ?? 0) > 0) {
    await appEnv.DB.prepare(
      `UPDATE system_settings
       SET value = 'completed', updated_at = ?
       WHERE key = 'bootstrap_state'`,
    )
      .bind(new Date().toISOString())
      .run();
    return json({ error: "An account already exists; setup is closed." }, 409);
  }

  const claim = await appEnv.DB.prepare(
    `UPDATE system_settings
     SET value = 'claimed', updated_at = ?
     WHERE key = 'bootstrap_state' AND value = 'open'`,
  )
    .bind(new Date().toISOString())
    .run();
  if (claim.meta.changes !== 1) {
    return json({ error: "Initial setup has already been claimed." }, 409);
  }

  try {
    const auth = createAuth(appEnv, true);
    const result = await auth.api.signUpEmail({
      body: {
        email: parsed.data.email,
        name: parsed.data.name,
        password: parsed.data.password,
      },
    });

    await appEnv.DB.prepare(
      `UPDATE "user"
       SET role = 'superadmin', "emailVerified" = TRUE
       WHERE id = ?`,
    )
      .bind(result.user.id)
      .run();

    await appEnv.DB.prepare(
      `UPDATE system_settings
       SET value = 'completed', updated_at = ?
       WHERE key = 'bootstrap_state' AND value = 'claimed'`,
    )
      .bind(new Date().toISOString())
      .run();
    await writeAudit(
      appEnv,
      result.user.id,
      "bootstrap.completed",
      "user",
      result.user.id,
    );

    return json({ ok: true, message: "Superadmin created. Remove ADMIN_SETUP_TOKEN, then sign in to the dashboard." }, 201);
  } catch (error) {
    console.error("Initial superadmin bootstrap failed.", {
      reason: error instanceof Error ? error.message : "Unknown error.",
    });
    return json(
      {
        error:
          "Setup failed. The one-time setup lock remains closed; follow the recovery instructions in the deployment guide.",
      },
      500,
    );
  }
};

async function verifySetupToken(candidate: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [candidateHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(candidate)),
    crypto.subtle.digest("SHA-256", encoder.encode(expected)),
  ]);
  const candidateBytes = new Uint8Array(candidateHash);
  const expectedBytes = new Uint8Array(expectedHash);
  let difference = 0;

  for (let index = 0; index < candidateBytes.length; index += 1) {
    difference |= candidateBytes[index] ^ expectedBytes[index];
  }

  return difference === 0;
}
