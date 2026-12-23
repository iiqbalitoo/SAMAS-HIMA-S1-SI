interface ReportRow {
  id: string;
  category: string;
  title: string;
  status: "baru" | "ditinjau" | "ditindaklanjuti" | "selesai";
  created_at: string;
}

interface NotificationRow {
  id: string;
  report_id: string | null;
  title: string;
  message: string;
  created_at: string;
  read_at: string | null;
}

const reportBody = document.querySelector<HTMLTableSectionElement>("#report-table-body");
const reportMessage = document.querySelector<HTMLElement>("#reports-message");
const statusFilter = document.querySelector<HTMLSelectElement>("#report-status-filter");
const searchInput = document.querySelector<HTMLInputElement>("#report-search");
const toggleNotifications = document.querySelector<HTMLButtonElement>("#notifications-toggle");
const notificationsPanel = document.querySelector<HTMLElement>("#notifications-panel");
const notificationsList = document.querySelector<HTMLUListElement>("#notifications-list");
const notificationsMessage = document.querySelector<HTMLElement>("#notifications-message");

const statusLabels: Record<ReportRow["status"], string> = {
  baru: "Baru",
  ditinjau: "Ditinjau",
  ditindaklanjuti: "Ditindaklanjuti",
  selesai: "Selesai",
};

let searchTimer = 0;

async function loadReports(): Promise<void> {
  if (!reportBody || !reportMessage) return;
  reportMessage.textContent = "Memuat laporan…";

  const params = new URLSearchParams({ limit: "25" });
  if (statusFilter?.value) params.set("status", statusFilter.value);
  if (searchInput?.value.trim()) params.set("q", searchInput.value.trim());

  try {
    const response = await fetch(`/api/admin/reports?${params}`, {
      credentials: "same-origin",
    });
    const payload = (await response.json()) as { reports?: ReportRow[]; error?: string };
    if (!response.ok || !payload.reports) {
      throw new Error(payload.error ?? "Laporan tidak dapat dimuat.");
    }

    reportBody.replaceChildren();
    if (payload.reports.length === 0) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 4;
      cell.className = "admin-empty";
      cell.textContent = "Tidak ada laporan yang cocok.";
      row.append(cell);
      reportBody.append(row);
    } else {
      for (const report of payload.reports) {
        const row = document.createElement("tr");
        const titleCell = document.createElement("td");
        const link = document.createElement("a");
        link.href = `/admin/reports/${encodeURIComponent(report.id)}`;
        link.textContent = report.title;
        const id = document.createElement("small");
        id.textContent = report.id;
        titleCell.append(link, document.createElement("br"), id);

        const category = document.createElement("td");
        category.textContent = report.category;
        const status = document.createElement("td");
        const badge = document.createElement("span");
        badge.className = "admin-badge";
        badge.dataset.status = report.status;
        badge.textContent = statusLabels[report.status];
        status.append(badge);
        const date = document.createElement("td");
        date.textContent = new Date(report.created_at).toLocaleString("id-ID");
        row.append(titleCell, category, status, date);
        reportBody.append(row);
      }
    }
    reportMessage.textContent = `${payload.reports.length} laporan ditampilkan.`;
  } catch (error) {
    reportMessage.dataset.kind = "error";
    reportMessage.textContent =
      error instanceof Error ? error.message : "Laporan tidak dapat dimuat.";
  }
}

async function loadNotifications(): Promise<void> {
  if (!notificationsList || !notificationsMessage) return;
  notificationsMessage.textContent = "Memuat notifikasi…";

  try {
    const response = await fetch("/api/admin/notifications", {
      credentials: "same-origin",
    });
    const payload = (await response.json()) as {
      notifications?: NotificationRow[];
      error?: string;
    };
    if (!response.ok || !payload.notifications) {
      throw new Error(payload.error ?? "Notifikasi tidak dapat dimuat.");
    }

    notificationsList.replaceChildren();
    const unreadCount = payload.notifications.filter((item) => !item.read_at).length;
    const count = document.querySelector<HTMLElement>("#notification-count");
    if (count) count.textContent = String(unreadCount);

    for (const item of payload.notifications) {
      const listItem = document.createElement("li");
      listItem.className = "admin-note";
      const heading = document.createElement("strong");
      heading.textContent = item.title;
      const detail = document.createElement("p");
      detail.textContent = item.message;
      const date = document.createElement("small");
      date.textContent = new Date(item.created_at).toLocaleString("id-ID");
      listItem.append(heading, detail, date);
      if (item.report_id) {
        const link = document.createElement("a");
        link.className = "admin-link";
        link.href = `/admin/reports/${encodeURIComponent(item.report_id)}`;
        link.textContent = "Buka laporan";
        listItem.append(document.createElement("br"), link);
      }
      if (!item.read_at) {
        listItem.dataset.unread = "true";
        listItem.addEventListener("click", async () => {
          await fetch("/api/admin/notifications", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ notificationId: item.id }),
          });
          listItem.dataset.unread = "false";
          item.read_at = new Date().toISOString();
        });
      }
      notificationsList.append(listItem);
    }
    notificationsMessage.textContent = unreadCount
      ? `${unreadCount} notifikasi belum dibaca.`
      : "Semua notifikasi sudah dibaca.";
  } catch (error) {
    notificationsMessage.dataset.kind = "error";
    notificationsMessage.textContent =
      error instanceof Error ? error.message : "Notifikasi tidak dapat dimuat.";
  }
}

statusFilter?.addEventListener("change", () => void loadReports());
searchInput?.addEventListener("input", () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => void loadReports(), 250);
});
toggleNotifications?.addEventListener("click", () => {
  if (!notificationsPanel) return;
  notificationsPanel.hidden = !notificationsPanel.hidden;
  if (!notificationsPanel.hidden) void loadNotifications();
});

export {};
