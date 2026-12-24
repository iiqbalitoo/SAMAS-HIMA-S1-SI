interface SettingsResponse {
  retentionDays: number;
  automaticDeletion: false;
  emailConfigured: boolean;
  turnstileConfigured: boolean;
  failedEmailNotifications: number;
  error?: string;
}

interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role: string;
  banned: number | boolean;
  createdAt: string;
}

interface Delivery {
  id: string;
  event_type: string;
  status: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
}

interface AuditEvent {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata_json: string;
  created_at: string;
  actor_name: string | null;
  actor_email: string | null;
}

const settingsStatus = document.querySelector<HTMLElement>("#settings-status");
const retentionForm = document.querySelector<HTMLFormElement>("#retention-form");
const retentionMessage = document.querySelector<HTMLElement>("#retention-message");
const userForm = document.querySelector<HTMLFormElement>("#create-admin-form");
const usersBody = document.querySelector<HTMLTableSectionElement>("#admin-users-body");
const usersMessage = document.querySelector<HTMLElement>("#users-message");
const outboxBody = document.querySelector<HTMLTableSectionElement>("#email-outbox-body");
const auditBody = document.querySelector<HTMLTableSectionElement>("#audit-log-body");
const purgeButton = document.querySelector<HTMLButtonElement>("#purge-reports");
const auditActionLabels: Record<string, string> = {
  "admin.invite_resend_failed": "Kirim ulang undangan gagal",
  "auth.login_failed": "Login gagal",
  "auth.login_success": "Login berhasil",
  "report.deleted": "Laporan dihapus",
  "report.edited": "Isi laporan diedit",
  "report.updated": "Status laporan diperbarui",
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const payload = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "Permintaan gagal.");
  return payload;
}

function makeCell(row: HTMLTableRowElement, value: string): HTMLTableCellElement {
  const cell = document.createElement("td");
  cell.textContent = value;
  row.append(cell);
  return cell;
}

async function loadSettings(): Promise<void> {
  if (!settingsStatus) return;
  try {
    const data = await requestJson<SettingsResponse>("/api/admin/settings");
    const retention = document.querySelector<HTMLSelectElement>("#retention-days");
    if (retention) retention.value = String(data.retentionDays);
    settingsStatus.textContent =
      `Email: ${data.emailConfigured ? "siap" : "belum dikonfigurasi"} · ` +
      `Turnstile: ${data.turnstileConfigured ? "siap" : "belum dikonfigurasi"} · ` +
      `Notifikasi email gagal: ${data.failedEmailNotifications}`;
    if (!data.emailConfigured || !data.turnstileConfigured) {
      settingsStatus.dataset.kind = "error";
    }
  } catch (error) {
    settingsStatus.dataset.kind = "error";
    settingsStatus.textContent =
      error instanceof Error ? error.message : "Konfigurasi tidak dapat dimuat.";
  }
}

async function loadUsers(): Promise<void> {
  if (!usersBody) return;
  try {
    const data = await requestJson<{ users: ManagedUser[] }>("/api/admin/users");
    usersBody.replaceChildren();
    for (const user of data.users) {
      const row = document.createElement("tr");
      const identity = makeCell(row, "");
      const name = document.createElement("strong");
      name.textContent = user.name;
      const email = document.createElement("small");
      email.textContent = user.email;
      identity.append(name, document.createElement("br"), email);
      makeCell(row, user.role === "superadmin" ? "Superadmin" : "Admin");
      makeCell(row, user.banned ? "Dinonaktifkan" : "Aktif");

      const actions = document.createElement("td");
      const actionGroup = document.createElement("div");
      actionGroup.className = "admin-inline-actions";
      if (user.role === "admin") {
        actionGroup.append(
          actionButton("Kirim ulang setup", () => manageUser(user, "resend-invite")),
          actionButton(
            user.banned ? "Aktifkan" : "Nonaktifkan",
            () => manageUser(user, user.banned ? "activate" : "deactivate"),
            user.banned ? "admin-button-secondary" : "admin-button-danger",
          ),
        );
      }
      actions.append(actionGroup);
      row.append(actions);
      usersBody.append(row);
    }
  } catch (error) {
    if (usersMessage) {
      usersMessage.dataset.kind = "error";
      usersMessage.textContent =
        error instanceof Error ? error.message : "Akun admin tidak dapat dimuat.";
    }
  }
}

async function manageUser(
  user: ManagedUser,
  action: "activate" | "deactivate" | "resend-invite",
): Promise<void> {
  if (action !== "resend-invite") {
    const prompt =
      action === "deactivate"
        ? `Nonaktifkan akun ${user.email}? Semua sesi aktif akan dicabut.`
        : `Aktifkan kembali akun ${user.email}?`;
    if (!window.confirm(prompt)) return;
  }

  try {
    const payload =
      action === "resend-invite"
        ? { userId: user.id, action }
        : { userId: user.id, action };
    const result = await requestJson<{ message?: string }>("/api/admin/users", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (usersMessage) {
      usersMessage.dataset.kind = "success";
      usersMessage.textContent = result.message ?? "Akun admin diperbarui.";
    }
    await loadUsers();
  } catch (error) {
    if (usersMessage) {
      usersMessage.dataset.kind = "error";
      usersMessage.textContent =
        error instanceof Error ? error.message : "Akun admin tidak dapat diperbarui.";
    }
  }
}

function actionButton(
  label: string,
  action: () => void,
  variant = "admin-button-secondary",
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `admin-button ${variant}`;
  button.textContent = label;
  button.addEventListener("click", () => void action());
  return button;
}

async function loadOutbox(): Promise<void> {
  if (!outboxBody) return;
  try {
    const data = await requestJson<{ deliveries: Delivery[] }>("/api/admin/email-outbox");
    outboxBody.replaceChildren();
    for (const delivery of data.deliveries) {
      const row = document.createElement("tr");
      makeCell(row, delivery.event_type);
      makeCell(row, delivery.status);
      makeCell(row, String(delivery.attempts));
      makeCell(row, delivery.last_error ?? "—");
      const actionCell = document.createElement("td");
      if (delivery.status !== "sent") {
        actionCell.append(
          actionButton("Coba lagi", async () => {
            try {
              await requestJson("/api/admin/email-outbox", {
                method: "POST",
                body: JSON.stringify({ outboxId: delivery.id }),
              });
              await loadOutbox();
              await loadSettings();
            } catch (error) {
              if (settingsStatus) {
                settingsStatus.dataset.kind = "error";
                settingsStatus.textContent =
                  error instanceof Error ? error.message : "Email tidak dapat dikirim.";
              }
            }
          }),
        );
      }
      row.append(actionCell);
      outboxBody.append(row);
    }
  } catch (error) {
    if (settingsStatus) {
      settingsStatus.dataset.kind = "error";
      settingsStatus.textContent =
        error instanceof Error ? error.message : "Status email tidak dapat dimuat.";
    }
  }
}

async function loadAudit(): Promise<void> {
  if (!auditBody) return;
  try {
    const data = await requestJson<{ events: AuditEvent[] }>("/api/admin/audit");
    auditBody.replaceChildren();
    for (const event of data.events) {
      const row = document.createElement("tr");
      makeCell(row, new Date(event.created_at).toLocaleString("id-ID"));
      makeCell(row, event.actor_name ?? "Sistem");
      makeCell(row, auditActionLabels[event.action] ?? event.action);
      makeCell(row, `${event.entity_type}${event.entity_id ? ` · ${event.entity_id}` : ""}`);
      makeCell(row, event.metadata_json);
      auditBody.append(row);
    }
  } catch (error) {
    if (settingsStatus) {
      settingsStatus.dataset.kind = "error";
      settingsStatus.textContent =
        error instanceof Error ? error.message : "Audit log tidak dapat dimuat.";
    }
  }
}

retentionForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!retentionMessage) return;
  const retentionDays = Number(new FormData(retentionForm).get("retentionDays"));
  try {
    await requestJson("/api/admin/settings", {
      method: "PATCH",
      body: JSON.stringify({ retentionDays }),
    });
    retentionMessage.dataset.kind = "success";
    retentionMessage.textContent = "Batas masa simpan manual berhasil disimpan.";
  } catch (error) {
    retentionMessage.dataset.kind = "error";
    retentionMessage.textContent =
      error instanceof Error ? error.message : "Pengaturan tidak dapat disimpan.";
  }
});

userForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!usersMessage) return;
  const values = new FormData(userForm);
  usersMessage.textContent = "Membuat akun admin…";
  try {
    const result = await requestJson<{
      inviteSent?: boolean;
      message?: string;
    }>("/api/admin/users", {
      method: "POST",
      body: JSON.stringify({
        name: values.get("name"),
        email: values.get("email"),
      }),
    });
    usersMessage.dataset.kind = result.inviteSent ? "success" : "error";
    usersMessage.textContent = result.message ?? "Akun admin berhasil dibuat.";
    userForm.reset();
    await loadUsers();
  } catch (error) {
    usersMessage.dataset.kind = "error";
    usersMessage.textContent =
      error instanceof Error ? error.message : "Akun admin tidak dapat dibuat.";
  }
});

purgeButton?.addEventListener("click", async () => {
  if (
    !window.confirm(
      "Hapus permanen semua laporan berstatus selesai yang melewati batas masa simpan?",
    )
  ) {
    return;
  }
  if (!retentionMessage) return;
  try {
    const result = await requestJson<{ deletedCount: number; retentionDays: number }>(
      "/api/admin/settings",
      {
        method: "POST",
        body: JSON.stringify({ confirmation: "PURGE_CLOSED_REPORTS" }),
      },
    );
    retentionMessage.dataset.kind = "success";
    retentionMessage.textContent =
      `${result.deletedCount} laporan selesai yang berusia lebih dari ${result.retentionDays} hari dihapus.`;
  } catch (error) {
    retentionMessage.dataset.kind = "error";
    retentionMessage.textContent =
      error instanceof Error ? error.message : "Penghapusan manual gagal.";
  }
});

void Promise.all([loadSettings(), loadUsers(), loadOutbox(), loadAudit()]);

export {};
