import assert from "node:assert/strict";
import test from "node:test";
import { reportEditSchema, reportStatusSchema } from "../src/lib/reports.ts";

test("report edit schema trims report content and rejects status fields", () => {
  const parsed = reportEditSchema.safeParse({
    categoryId: "akademik",
    title: "  Judul laporan yang diperbarui  ",
    details: "  Isi laporan yang cukup panjang untuk lolos validasi.  ",
  });

  assert.equal(parsed.success, true);
  if (!parsed.success) return;
  assert.equal(parsed.data.title, "Judul laporan yang diperbarui");
  assert.equal(
    parsed.data.details,
    "Isi laporan yang cukup panjang untuk lolos validasi.",
  );

  assert.equal(
    reportEditSchema.safeParse({
      categoryId: "akademik",
      title: "Judul laporan yang diperbarui",
      details: "Isi laporan yang cukup panjang untuk lolos validasi.",
      status: "selesai",
    }).success,
    false,
  );
});

test("report edit schema enforces report content limits", () => {
  assert.equal(
    reportEditSchema.safeParse({
      categoryId: "lainnya",
      title: "Pendek",
      details: "Terlalu singkat.",
    }).success,
    false,
  );
  assert.equal(
    reportEditSchema.safeParse({
      categoryId: "tidak-ada",
      title: "Judul laporan yang valid",
      details: "Isi laporan yang cukup panjang untuk lolos validasi.",
    }).success,
    false,
  );
});

test("status update and report edit payloads are handled separately", () => {
  assert.equal(
    reportStatusSchema.safeParse({
      categoryId: "akademik",
      title: "Judul laporan yang valid",
      details: "Isi laporan yang cukup panjang untuk lolos validasi.",
    }).success,
    false,
  );
});
