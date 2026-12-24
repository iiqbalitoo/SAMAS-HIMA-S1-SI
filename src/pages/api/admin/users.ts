import type { APIRoute } from "astro";
import { getAppEnv } from "../../../lib/app-env";
import { writeAudit } from "../../../lib/db";
import { authorizeAdmin } from "../../../lib/guards";
import { adminInviteSchema } from "../../../lib/reports";
import { json, sameOrigin } from "../../../lib/security";
import { z } from "zod";

const userActionSchema = z
  .object({
    userId: z.string().min(1).max(128),
    action: z.enum(["activate", "deactivate"]),
  })
  .strict();

const resendInviteSchema = z
  .object({
    userId: z.string().min(1).max(128),
    action: z.literal("resend-invite"),
  })
  .strict();

export const GET: APIRoute = async ({ request }) => {
  const appEnv = getAppEnv();
  const authorization = await authorizeAdmin(request, appEnv, ["superadmin"]);
  if (authorization instanceof Response) return authorization;

  const users = await appEnv.DB.prepare(
    `SELECT id, name, email, role, COALESCE(banned, FALSE) AS banned, "createdAt"
     FROM "user"
     WHERE role IN ('admin', 'superadmin')
     ORDER BY role DESC, name ASC`,
  ).all();

  return json({ users: users.results });
};

export const POST: APIRoute = async ({ request }) => {
  const appEnv = getAppEnv();
  if (!sameOrigin(request, appEnv.APP_BASE_URL)) {
    return json({ error: "Invalid request origin." }, 403);
  }

  let resetEmailError: string | null = null;
  const authorization = await authorizeAdmin(
    request,
    appEnv,
    ["superadmin"],
    (result) => {
      resetEmailError = result.success
        ? null
        : result.error ?? "Email provider rejected the request.";
    },
  );
  if (authorization instanceof Response) return authorization;

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return json({ error: "Request body must be valid JSON." }, 400);
  }

  const resend = resendInviteSchema.safeParse(input);
  if (resend.success) {
    const user = await appEnv.DB.prepare(
      `SELECT id, email FROM "user"
       WHERE id = ? AND role = 'admin' AND COALESCE(banned, FALSE) = FALSE`,
    )
      .bind(resend.data.userId)
      .first<{ id: string; email: string }>();
    if (!user) return json({ error: "Active admin account not found." }, 404);

    try {
      await authorization.auth.api.requestPasswordReset({
        body: {
          email: user.email,
          redirectTo: `${appEnv.APP_BASE_URL}/admin/reset-password`,
        },
      });
      if (resetEmailError) throw new Error(resetEmailError);
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : "Unknown email error.";
      console.error("Admin invitation email resend failed.", {
        userId: user.id,
        reason,
      });
      try {
        await writeAudit(
          appEnv,
          authorization.user.id,
          "admin.invite_resend_failed",
          "user",
          user.id,
        );
      } catch (auditError) {
        console.error("Admin invitation failure audit write failed.", {
          userId: user.id,
          reason:
            auditError instanceof Error
              ? auditError.message
              : "Unknown audit error.",
        });
      }
      return json(
        { error: `Password setup email failed. ${reason}` },
        502,
      );
    }
    await writeAudit(
      appEnv,
      authorization.user.id,
      "admin.invite_resent",
      "user",
      user.id,
    );
    return json({ ok: true, message: "Password setup email sent." });
  }

  const userAction = userActionSchema.safeParse(input);
  if (userAction.success) {
    if (userAction.data.userId === authorization.user.id) {
      return json({ error: "You cannot change your own account here." }, 400);
    }

    const user = await appEnv.DB.prepare(
      `SELECT id, role FROM "user"
       WHERE id = ? AND role = 'admin'`,
    )
      .bind(userAction.data.userId)
      .first<{ id: string; role: string }>();
    if (!user) return json({ error: "Admin account not found." }, 404);

    const statements =
      userAction.data.action === "deactivate"
        ? [
            appEnv.DB.prepare(
              `UPDATE "user" SET banned = TRUE, banReason = 'Deactivated by superadmin'
               WHERE id = ?`,
            ).bind(user.id),
            appEnv.DB.prepare('DELETE FROM "session" WHERE "userId" = ?').bind(user.id),
          ]
        : [
            appEnv.DB.prepare(
              `UPDATE "user" SET banned = FALSE, banReason = NULL, banExpires = NULL
               WHERE id = ?`,
            ).bind(user.id),
          ];

    const now = new Date().toISOString();
    statements.push(
      appEnv.DB.prepare(
        `INSERT INTO audit_log
          (id, actor_user_id, action, entity_type, entity_id, metadata_json, created_at)
         VALUES (?, ?, ?, 'user', ?, ?, ?)`,
      ).bind(
        crypto.randomUUID(),
        authorization.user.id,
        `admin.${userAction.data.action}`,
        user.id,
        JSON.stringify({ role: user.role }),
        now,
      ),
    );
    await appEnv.DB.batch(statements);

    return json({ ok: true });
  }

  const invite = adminInviteSchema.safeParse(input);
  if (!invite.success) {
    return json({ error: "Invalid admin account details." }, 400);
  }

  const temporaryPassword = createTemporaryPassword();
  const created = await authorization.auth.api.createUser({
    body: {
      email: invite.data.email,
      name: invite.data.name,
      password: temporaryPassword,
      role: "admin",
    },
    headers: request.headers,
  });

  let inviteSent = true;
  let inviteError = "";
  try {
    await authorization.auth.api.requestPasswordReset({
      body: {
        email: invite.data.email,
        redirectTo: `${appEnv.APP_BASE_URL}/admin/reset-password`,
      },
    });
    if (resetEmailError) throw new Error(resetEmailError);
  } catch (error) {
    inviteSent = false;
    inviteError =
      error instanceof Error ? error.message : "Unknown email error.";
    console.error("Admin account created but invitation email failed.", {
      userId: created.user.id,
      reason: inviteError,
    });
  }

  await writeAudit(
    appEnv,
    authorization.user.id,
    "admin.created",
    "user",
    created.user.id,
    { inviteSent },
  );

  return json(
    {
      ok: true,
      userId: created.user.id,
      inviteSent,
      message: inviteSent
        ? "Admin account created; password setup email sent."
        : `Admin account created, but the password setup email failed. ${inviteError} Retry the invitation from this page.`,
    },
    201,
  );
};

function createTemporaryPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(48));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
