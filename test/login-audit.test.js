import assert from "node:assert/strict";
import test from "node:test";
import { recordAdminLoginAudit } from "../src/lib/login-audit.ts";

function createEnv(adminUser) {
  const statements = [];
  return {
    env: {
      DB: {
        prepare(query) {
          const statement = { query, values: [] };
          statements.push(statement);
          return {
            bind(...values) {
              statement.values = values;
              return this;
            },
            async first() {
              return adminUser;
            },
            async run() {
              return { results: [], success: true, meta: { changes: 1 } };
            },
          };
        },
      },
    },
    statements,
  };
}

test("successful admin login is audited without storing email or credentials", async () => {
  const { env, statements } = createEnv({ id: "admin-1" });
  const request = new Request("https://example.test/api/auth/sign-in/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "admin@example.test",
      password: "dummy-test-password",
    }),
  });
  const response = Response.json({ user: { id: "admin-1" } });

  await recordAdminLoginAudit(env, request, response);

  assert.match(statements[0].query, /role IN \('admin', 'superadmin'\)/);
  const auditValues = statements[1].values;
  assert.equal(auditValues[1], "admin-1");
  assert.equal(auditValues[2], "auth.login_success");
  assert.deepEqual(JSON.parse(auditValues[5]), { method: "email" });
  assert.doesNotMatch(JSON.stringify(auditValues), /admin@example\.test|dummy-test-password/);
});

test("failed admin login audit normalizes the lookup email but does not store it", async () => {
  const { env, statements } = createEnv({ id: "admin-1" });
  const request = new Request("https://example.test/api/auth/sign-in/email", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      email: "ADMIN@EXAMPLE.TEST",
      password: "dummy-test-password",
    }),
  });

  await recordAdminLoginAudit(
    env,
    request,
    new Response("{}", { status: 401 }),
  );

  assert.deepEqual(statements[0].values, ["admin@example.test"]);
  const auditValues = statements[1].values;
  assert.equal(auditValues[1], null);
  assert.equal(auditValues[2], "auth.login_failed");
  assert.deepEqual(JSON.parse(auditValues[5]), {
    method: "email",
    statusCode: 401,
  });
  assert.doesNotMatch(JSON.stringify(auditValues), /admin@example\.test|dummy-test-password/);
});

test("failed login for an unknown account is audited without storing its identifier", async () => {
  const { env, statements } = createEnv(null);
  const request = new Request("https://example.test/api/auth/sign-in/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "unknown@example.test", password: "dummy" }),
  });

  await recordAdminLoginAudit(env, request, new Response("{}", { status: 401 }));

  assert.equal(statements.length, 2);
  const auditValues = statements[1].values;
  assert.equal(auditValues[2], "auth.login_failed");
  assert.equal(auditValues[3], "auth");
  assert.equal(auditValues[4], null);
  assert.deepEqual(JSON.parse(auditValues[5]), {
    method: "email",
    statusCode: 401,
  });
  assert.doesNotMatch(JSON.stringify(auditValues), /unknown@example\.test|dummy/);
});
