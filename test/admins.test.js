import assert from "node:assert/strict";
import test from "node:test";
import { activeAdmins } from "../src/lib/db.ts";

test("active admin recipients do not depend on MFA configuration", async () => {
  const rows = [{ id: "admin-1", email: "admin@example.test" }];
  let query = "";
  const env = {
    DB: {
      prepare(sql) {
        query = sql;
        return {
          async all() {
            return { results: rows };
          },
        };
      },
    },
  };

  assert.deepEqual(await activeAdmins(env), rows);
  assert.match(query, /role IN \('admin', 'superadmin'\)/);
  assert.doesNotMatch(query, /twoFactorEnabled/);
});
