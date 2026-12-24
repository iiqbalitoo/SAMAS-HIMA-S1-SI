import assert from "node:assert/strict";
import test from "node:test";
import { sendEmail } from "../src/lib/email.ts";

test("Resend rejection details are useful and redact recipient addresses", async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json(
      {
        name: "validation_error",
        message:
          "The sender team@example.test is not verified for this account.",
      },
      { status: 403 },
    );
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  await assert.rejects(
    sendEmail(
      {
        RESEND_API_KEY: "re_test_key",
        RESEND_FROM: "sender@example.test",
      },
      ["admin@example.test"],
      "Test",
      "Test message",
    ),
    (error) => {
      assert.match(error.message, /403.*validation_error/);
      assert.match(error.message, /\[email redacted\]/);
      assert.doesNotMatch(error.message, /team@example\.test/);
      return true;
    },
  );
});
