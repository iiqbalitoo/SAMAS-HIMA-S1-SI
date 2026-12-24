import assert from "node:assert/strict";
import test from "node:test";
import { consumeSubmissionLimit, getClientIp } from "../src/lib/security.ts";

test("getClientIp uses the last trusted address in Vercel's forwarded chain", () => {
  const request = new Request("https://example.test/api/reports", {
    headers: {
      "x-forwarded-for": "spoofed-address, 203.0.113.12",
    },
  });

  assert.equal(getClientIp(request), "203.0.113.12");
});

test("getClientIp falls back to x-real-ip", () => {
  const request = new Request("https://example.test/api/reports", {
    headers: { "x-real-ip": "203.0.113.14" },
  });

  assert.equal(getClientIp(request), "203.0.113.14");
});

test("getClientIp prefers the platform-provided x-real-ip header", () => {
  const request = new Request("https://example.test/api/reports", {
    headers: {
      "x-forwarded-for": "spoofed-address, 203.0.113.12",
      "x-real-ip": "203.0.113.14",
    },
  });

  assert.equal(getClientIp(request), "203.0.113.14");
});

test("submission rate limit qualifies the existing counter in its upsert", async () => {
  const queries = [];
  const env = {
    BETTER_AUTH_SECRET: "test-secret",
    DB: {
      prepare(query) {
        queries.push(query);
        return {
          bind() {
            return this;
          },
          first: async () => ({ count: 1 }),
          run: async () => ({ results: [], success: true, meta: { changes: 0 } }),
        };
      },
    },
  };

  assert.equal(await consumeSubmissionLimit(env, "203.0.113.12"), true);
  assert.match(queries[0], /SET count = current_limit\.count \+ 1/);
  assert.match(queries[0], /WHERE current_limit\.count < 5/);
});
