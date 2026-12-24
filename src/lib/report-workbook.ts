import ExcelJS from "exceljs";

export type ReportStatus =
  | "baru"
  | "ditinjau"
  | "ditindaklanjuti"
  | "selesai";

export interface WorkbookReport {
  id: string;
  title: string;
  category: string;
  status: ReportStatus;
  details: string;
  created_at: string | Date;
  updated_at: string | Date;
  closed_at: string | Date | null;
}

export interface WorkbookNote {
  report_id: string;
  report_title: string;
  author: string;
  body: string;
  created_at: string | Date;
}

export interface WorkbookStatusChange {
  report_id: string;
  report_title: string;
  previous_status: ReportStatus | null;
  status: ReportStatus;
  actor: string;
  note_added: boolean;
  created_at: string | Date;
}

const colors = {
  navy: "0C2340",
  blue: "1D4ED8",
  sky: "38BDF8",
  ice: "E0F2FE",
  border: "BFDBFE",
  white: "FFFFFF",
  slate: "3B5980",
};

const statusLabels: Record<ReportStatus, string> = {
  baru: "Baru",
  ditinjau: "Ditinjau",
  ditindaklanjuti: "Ditindaklanjuti",
  selesai: "Selesai",
};

const statusOrder: ReportStatus[] = [
  "baru",
  "ditinjau",
  "ditindaklanjuti",
  "selesai",
];

function toExcelDate(value: string | Date | null): Date | string | null {
  if (value === null || value instanceof Date) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date;
}

function setSectionHeader(
  worksheet: ExcelJS.Worksheet,
  rowNumber: number,
  endColumn: number,
): void {
  const row = worksheet.getRow(rowNumber);
  row.height = 24;
  row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
    if (columnNumber > endColumn) return;
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: colors.blue } };
    cell.font = { name: "Aptos", bold: true, color: { argb: colors.white } };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = { bottom: { style: "thin", color: { argb: colors.border } } };
  });
}

function setTableHeader(worksheet: ExcelJS.Worksheet, rowNumber: number): void {
  const row = worksheet.getRow(rowNumber);
  row.height = 30;
  row.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: colors.navy } };
    cell.font = { name: "Aptos", bold: true, color: { argb: colors.white } };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = { bottom: { style: "thin", color: { argb: colors.sky } } };
  });
}

function setSheetDefaults(worksheet: ExcelJS.Worksheet): void {
  worksheet.properties.defaultRowHeight = 20;
  worksheet.getColumn(1).font = { name: "Aptos", color: { argb: colors.navy } };
}

function statusFill(status: ReportStatus): string {
  return status === "selesai" ? colors.blue : colors.ice;
}

export async function buildReportWorkbook({
  reports,
  notes,
  statusChanges,
  generatedBy,
  generatedAt = new Date(),
}: {
  reports: WorkbookReport[];
  notes: WorkbookNote[];
  statusChanges: WorkbookStatusChange[];
  generatedBy: string;
  generatedAt?: Date;
}): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SAMAS";
  workbook.lastModifiedBy = generatedBy;
  workbook.created = generatedAt;
  workbook.modified = generatedAt;
  workbook.subject = "Rekap laporan aspirasi dan tindak lanjut";
  workbook.title = "Rekap Laporan SAMAS";
  workbook.company = "Himpunan Mahasiswa Sistem Informasi";
  workbook.description =
    "Rekap internal laporan, status, isi, dan catatan tindak lanjut.";

  const statusCounts = new Map<ReportStatus, number>(
    statusOrder.map((status) => [status, 0]),
  );
  const categoryCounts = new Map<string, number>();
  const closeDurations: number[] = [];

  for (const report of reports) {
    statusCounts.set(report.status, (statusCounts.get(report.status) ?? 0) + 1);
    categoryCounts.set(
      report.category,
      (categoryCounts.get(report.category) ?? 0) + 1,
    );
    if (report.closed_at) {
      const duration =
        new Date(report.closed_at).getTime() -
        new Date(report.created_at).getTime();
      if (Number.isFinite(duration) && duration >= 0) {
        closeDurations.push(duration / 3_600_000);
      }
    }
  }

  const historyRows = [
    ...reports.map((report) => ({
      report_id: report.id,
      report_title: report.title,
      previous_status: null,
      status: "baru" as const,
      actor: "Sistem",
      note_added: false,
      created_at: report.created_at,
    })),
    ...statusChanges,
  ].sort(
    (left, right) =>
      new Date(left.created_at).getTime() -
      new Date(right.created_at).getTime(),
  );

  const summary = workbook.addWorksheet("Ringkasan");
  summary.columns = [
    { width: 35 },
    { width: 24 },
    { width: 20 },
    { width: 20 },
  ];
  summary.mergeCells("A1:D1");
  summary.getCell("A1").value = "SAMAS · REKAP LAPORAN";
  summary.getCell("A1").font = {
    name: "Aptos Display",
    size: 20,
    bold: true,
    color: { argb: colors.white },
  };
  summary.getCell("A1").fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: colors.navy },
  };
  summary.getCell("A1").alignment = { vertical: "middle" };
  summary.getRow(1).height = 42;
  summary.mergeCells("A2:D2");
  summary.getCell("A2").value =
    "Sistem Aspirasi Mahasiswa · Dokumen internal pengelola";
  summary.getCell("A2").font = {
    name: "Aptos",
    size: 11,
    italic: true,
    color: { argb: colors.slate },
  };
  summary.getRow(2).height = 25;

  summary.addRow([]);
  summary.addRow(["Dibuat pada", generatedAt, "Dibuat oleh", generatedBy]);
  summary.addRow(["Cakupan", "Semua laporan", "Jumlah laporan", reports.length]);
  summary.addRow([
    "Catatan tindak lanjut",
    notes.length,
    "Riwayat status",
    historyRows.length,
  ]);
  summary.getCell("B4").numFmt = "dd mmm yyyy, hh:mm";
  for (const rowNumber of [4, 5, 6]) {
    const row = summary.getRow(rowNumber);
    row.getCell(1).font = { bold: true, color: { argb: colors.slate } };
    row.getCell(3).font = { bold: true, color: { argb: colors.slate } };
    row.eachCell((cell) => {
      cell.alignment = { vertical: "middle", wrapText: true };
    });
  }

  summary.addRow(["Metrik utama", "Jumlah"]);
  setSectionHeader(summary, 7, 2);
  const completed = statusCounts.get("selesai") ?? 0;
  const averageHours = closeDurations.length
    ? closeDurations.reduce((sum, duration) => sum + duration, 0) /
      closeDurations.length
    : null;
  [
    ["Total laporan", reports.length],
    ["Belum selesai", reports.length - completed],
    ["Selesai", completed],
    ["Rata-rata waktu penyelesaian (jam)", averageHours],
  ].forEach((row) => summary.addRow(row));
  [8, 9, 10].forEach((rowNumber) => {
    summary.getRow(rowNumber).getCell(2).numFmt = "#,##0";
  });
  summary.getRow(11).getCell(2).numFmt = "#,##0.0";

  summary.addRow([]);
  summary.addRow(["Rincian status", "Jumlah", "Proporsi"]);
  setSectionHeader(summary, 13, 3);
  statusOrder.forEach((status) => {
    const row = summary.addRow([
      statusLabels[status],
      statusCounts.get(status) ?? 0,
      reports.length ? (statusCounts.get(status) ?? 0) / reports.length : 0,
    ]);
    row.getCell(2).numFmt = "#,##0";
    row.getCell(3).numFmt = "0.0%";
  });

  summary.addRow([]);
  summary.addRow(["Rincian kategori", "Jumlah", "Proporsi"]);
  setSectionHeader(summary, 19, 3);
  [...categoryCounts.entries()]
    .sort((left, right) => left[0].localeCompare(right[0], "id"))
    .forEach(([category, count]) => {
      const row = summary.addRow([
        category,
        count,
        reports.length ? count / reports.length : 0,
      ]);
      row.getCell(2).numFmt = "#,##0";
      row.getCell(3).numFmt = "0.0%";
    });
  summary.views = [{ state: "frozen", ySplit: 2 }];

  const reportSheet = workbook.addWorksheet("Daftar Laporan");
  reportSheet.columns = [
    { width: 8 },
    { width: 38 },
    { width: 34 },
    { width: 28 },
    { width: 22 },
    { width: 22 },
    { width: 22 },
    { width: 22 },
    { width: 20 },
    { width: 70 },
  ];
  reportSheet.mergeCells("A1:J1");
  reportSheet.getCell("A1").value = "DAFTAR LAPORAN";
  reportSheet.getCell("A1").font = {
    name: "Aptos Display",
    size: 16,
    bold: true,
    color: { argb: colors.white },
  };
  reportSheet.getCell("A1").fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: colors.navy },
  };
  reportSheet.getRow(1).height = 34;
  reportSheet.mergeCells("A2:J2");
  reportSheet.getCell("A2").value =
    "Setiap baris berisi isi laporan lengkap; gunakan filter pada baris judul untuk meninjau data.";
  reportSheet.getCell("A2").font = {
    italic: true,
    color: { argb: colors.slate },
  };
  reportSheet.getRow(2).height = 24;
  reportSheet.addRow([]);
  reportSheet.addRow([
    "No.",
    "Kode tiket",
    "Judul laporan",
    "Kategori",
    "Status",
    "Diterima",
    "Terakhir diperbarui",
    "Selesai",
    "Durasi selesai (jam)",
    "Isi laporan",
  ]);
  setTableHeader(reportSheet, 4);

  reports.forEach((report, index) => {
    const closedAt = toExcelDate(report.closed_at);
    const createdAt = toExcelDate(report.created_at);
    const duration =
      closedAt instanceof Date && createdAt instanceof Date
        ? (closedAt.getTime() - createdAt.getTime()) / 3_600_000
        : null;
    const row = reportSheet.addRow([
      index + 1,
      report.id,
      report.title,
      report.category,
      statusLabels[report.status],
      createdAt,
      toExcelDate(report.updated_at),
      closedAt,
      duration !== null && duration >= 0 ? duration : null,
      report.details,
    ]);
    row.height = 54;
    row.alignment = { vertical: "top", wrapText: true };
    row.getCell(1).alignment = { horizontal: "center", vertical: "top" };
    row.getCell(5).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: statusFill(report.status) },
    };
    if (report.status === "selesai") {
      row.getCell(5).font = { bold: true, color: { argb: colors.white } };
    }
  });
  for (const column of [6, 7, 8]) {
    reportSheet.getColumn(column).numFmt = "dd mmm yyyy, hh:mm";
  }
  reportSheet.getColumn(9).numFmt = "#,##0.0";
  reportSheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: Math.max(4, reports.length + 4), column: 10 },
  };
  reportSheet.views = [{ state: "frozen", ySplit: 4, xSplit: 2 }];
  reportSheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9,
    margins: {
      left: 0.25,
      right: 0.25,
      top: 0.5,
      bottom: 0.5,
      header: 0.2,
      footer: 0.2,
    },
  };
  reportSheet.headerFooter.oddFooter =
    "&LInternal · SAMAS&CHalaman &P dari &N&RRekap laporan";
  reportSheet.eachRow((row, rowNumber) => {
    if (rowNumber <= 4) return;
    row.eachCell((cell) => {
      cell.border = {
        bottom: { style: "hair", color: { argb: colors.border } },
      };
    });
  });
  setSheetDefaults(reportSheet);

  const noteSheet = workbook.addWorksheet("Catatan Tindak Lanjut");
  noteSheet.columns = [
    { width: 38 },
    { width: 34 },
    { width: 25 },
    { width: 22 },
    { width: 70 },
  ];
  noteSheet.mergeCells("A1:E1");
  noteSheet.getCell("A1").value = "CATATAN TINDAK LANJUT INTERNAL";
  noteSheet.getCell("A1").font = {
    name: "Aptos Display",
    size: 16,
    bold: true,
    color: { argb: colors.white },
  };
  noteSheet.getCell("A1").fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: colors.navy },
  };
  noteSheet.getRow(1).height = 34;
  noteSheet.mergeCells("A2:E2");
  noteSheet.getCell("A2").value =
    "Catatan internal hanya tersedia untuk pengelola yang berwenang.";
  noteSheet.getCell("A2").font = {
    italic: true,
    color: { argb: colors.slate },
  };
  noteSheet.getRow(2).height = 24;
  noteSheet.addRow([]);
  noteSheet.addRow([
    "Kode tiket",
    "Judul laporan",
    "Ditulis oleh",
    "Waktu catatan",
    "Catatan internal",
  ]);
  setTableHeader(noteSheet, 4);
  notes.forEach((note) => {
    const row = noteSheet.addRow([
      note.report_id,
      note.report_title,
      note.author,
      toExcelDate(note.created_at),
      note.body,
    ]);
    row.height = 48;
    row.alignment = { vertical: "top", wrapText: true };
  });
  noteSheet.getColumn(4).numFmt = "dd mmm yyyy, hh:mm";
  noteSheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: Math.max(4, notes.length + 4), column: 5 },
  };
  noteSheet.views = [{ state: "frozen", ySplit: 4, xSplit: 1 }];
  setSheetDefaults(noteSheet);

  const historySheet = workbook.addWorksheet("Riwayat Status");
  historySheet.columns = [
    { width: 38 },
    { width: 34 },
    { width: 24 },
    { width: 24 },
    { width: 25 },
    { width: 20 },
    { width: 22 },
  ];
  historySheet.mergeCells("A1:G1");
  historySheet.getCell("A1").value = "RIWAYAT STATUS LAPORAN";
  historySheet.getCell("A1").font = {
    name: "Aptos Display",
    size: 16,
    bold: true,
    color: { argb: colors.white },
  };
  historySheet.getCell("A1").fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: colors.navy },
  };
  historySheet.getRow(1).height = 34;
  historySheet.mergeCells("A2:G2");
  historySheet.getCell("A2").value =
    "Termasuk status awal saat laporan diterima dan seluruh perubahan status tercatat.";
  historySheet.getCell("A2").font = {
    italic: true,
    color: { argb: colors.slate },
  };
  historySheet.getRow(2).height = 24;
  historySheet.addRow([]);
  historySheet.addRow([
    "Kode tiket",
    "Judul laporan",
    "Status sebelumnya",
    "Status baru",
    "Diperbarui oleh",
    "Catatan ditambahkan",
    "Waktu perubahan",
  ]);
  setTableHeader(historySheet, 4);
  historyRows.forEach((event) => {
    const row = historySheet.addRow([
      event.report_id,
      event.report_title,
      event.previous_status ? statusLabels[event.previous_status] : "—",
      statusLabels[event.status],
      event.actor,
      event.note_added ? "Ya" : "Tidak",
      toExcelDate(event.created_at),
    ]);
    row.height = 34;
    row.alignment = { vertical: "top", wrapText: true };
    row.getCell(4).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: statusFill(event.status) },
    };
    if (event.status === "selesai") {
      row.getCell(4).font = { bold: true, color: { argb: colors.white } };
    }
  });
  historySheet.getColumn(7).numFmt = "dd mmm yyyy, hh:mm";
  historySheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: Math.max(4, historyRows.length + 4), column: 7 },
  };
  historySheet.views = [{ state: "frozen", ySplit: 4, xSplit: 1 }];
  setSheetDefaults(historySheet);

  return new Uint8Array(await workbook.xlsx.writeBuffer());
}
