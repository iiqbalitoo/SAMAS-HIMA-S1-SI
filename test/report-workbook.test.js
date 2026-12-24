import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { buildReportWorkbook } from "../src/lib/report-workbook.ts";

test("report workbook contains summary, report details, follow-ups, and status history", async () => {
  const workbookBytes = await buildReportWorkbook({
    generatedBy: "Admin (Admin)",
    generatedAt: new Date("2026-01-02T10:00:00.000Z"),
    reports: [
      {
        id: "ticket-1",
        title: "Perbaikan fasilitas",
        category: "Fasilitas",
        status: "selesai",
        details: "Deskripsi lengkap laporan.",
        created_at: "2026-01-01T10:00:00.000Z",
        updated_at: "2026-01-01T12:00:00.000Z",
        closed_at: "2026-01-01T12:00:00.000Z",
      },
    ],
    notes: [
      {
        report_id: "ticket-1",
        report_title: "Perbaikan fasilitas",
        author: "Admin",
        body: "Tindak lanjut sudah dilakukan.",
        created_at: "2026-01-01T11:00:00.000Z",
      },
    ],
    statusChanges: [
      {
        report_id: "ticket-1",
        report_title: "Perbaikan fasilitas",
        previous_status: "ditinjau",
        status: "selesai",
        actor: "Admin",
        note_added: true,
        created_at: "2026-01-01T12:00:00.000Z",
      },
    ],
  });
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(workbookBytes);

  assert.deepEqual(
    workbook.worksheets.map((worksheet) => worksheet.name),
    [
      "Ringkasan",
      "Daftar Laporan",
      "Catatan Tindak Lanjut",
      "Riwayat Status",
    ],
  );
  assert.equal(
    workbook.getWorksheet("Ringkasan").getCell("B8").value,
    1,
  );
  assert.equal(
    workbook.getWorksheet("Daftar Laporan").getCell("J5").value,
    "Deskripsi lengkap laporan.",
  );
  assert.equal(
    workbook.getWorksheet("Catatan Tindak Lanjut").getCell("E5").value,
    "Tindak lanjut sudah dilakukan.",
  );
  assert.equal(
    workbook.getWorksheet("Riwayat Status").getCell("D6").value,
    "Selesai",
  );
});
