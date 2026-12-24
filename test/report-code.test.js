import assert from "node:assert/strict";
import test from "node:test";
import {
  generateReportCode,
  normalizeReportCode,
} from "../src/lib/report-code.ts";

test("generated report codes are short, unambiguous, and uppercase", () => {
  for (let index = 0; index < 100; index += 1) {
    const code = generateReportCode();
    assert.match(code, /^[2-9A-HJ-NP-Z]{8}$/);
    assert.equal(normalizeReportCode(code), code);
  }
});

test("report code normalization accepts lowercase input and legacy UUIDs", () => {
  assert.equal(normalizeReportCode("  k7m2p9qx  "), "K7M2P9QX");
  assert.equal(
    normalizeReportCode("0f8fad5b-d9cb-469f-a165-70867728950e"),
    "0f8fad5b-d9cb-469f-a165-70867728950e",
  );
  assert.equal(
    normalizeReportCode("0F8FAD5B-D9CB-469F-A165-70867728950E"),
    "0f8fad5b-d9cb-469f-a165-70867728950e",
  );
});

test("report code normalization rejects invalid or ambiguous codes", () => {
  assert.equal(normalizeReportCode(""), null);
  assert.equal(normalizeReportCode("K7M2P9Q"), null);
  assert.equal(normalizeReportCode("K7M2P9Q0"), null);
  assert.equal(normalizeReportCode("K7M2P9QI"), null);
  assert.equal(normalizeReportCode("bukan-kode"), null);
});
