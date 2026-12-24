export {};

interface UpdateResponse {
  error?: string;
  status?: string;
  edited?: boolean;
}

const form = document.querySelector<HTMLFormElement>("#report-update-form");
const message = document.querySelector<HTMLElement>("#report-update-message");
const editForm = document.querySelector<HTMLFormElement>("#report-edit-form");
const editMessage = document.querySelector<HTMLElement>("#report-edit-message");
const deleteForm = document.querySelector<HTMLFormElement>("#report-delete-form");
const deleteConfirmation = document.querySelector<HTMLInputElement>(
  "#report-delete-confirm",
);
const deleteButton = document.querySelector<HTMLButtonElement>(
  "#report-delete-submit",
);
const deleteMessage = document.querySelector<HTMLElement>(
  "#report-delete-message",
);

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!message) return;
  const reportId = form.dataset.reportId;
  if (!reportId) return;

  const values = new FormData(form);
  const note = values.get("note");
  message.textContent = "Menyimpan perubahan…";

  try {
    const response = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        status: values.get("status"),
        ...(typeof note === "string" && note.trim() ? { note } : {}),
      }),
    });

    const payload = (await response.json()) as UpdateResponse;
    if (!response.ok) throw new Error(payload.error ?? "Perubahan tidak dapat disimpan.");
    message.dataset.kind = "success";
    message.textContent = "Perubahan tersimpan.";
    window.setTimeout(() => window.location.reload(), 500);
  } catch (error) {
    message.dataset.kind = "error";
    message.textContent =
      error instanceof Error ? error.message : "Perubahan tidak dapat disimpan.";
  }
});

editForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!editMessage) return;
  const reportId = editForm.dataset.reportId;
  if (!reportId) return;

  const values = new FormData(editForm);
  editMessage.dataset.kind = "";
  editMessage.textContent = "Menyimpan perubahan laporan…";

  try {
    const response = await fetch(
      `/api/admin/reports/${encodeURIComponent(reportId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          categoryId: values.get("categoryId"),
          title: values.get("title"),
          details: values.get("details"),
        }),
      },
    );

    const payload = (await response.json()) as UpdateResponse;
    if (!response.ok) {
      throw new Error(payload.error ?? "Perubahan laporan tidak dapat disimpan.");
    }
    editMessage.dataset.kind = "success";
    if (payload.edited === false) {
      editMessage.textContent = "Tidak ada perubahan pada laporan.";
      return;
    }
    editMessage.textContent = "Perubahan laporan tersimpan.";
    window.setTimeout(() => window.location.reload(), 500);
  } catch (error) {
    editMessage.dataset.kind = "error";
    editMessage.textContent =
      error instanceof Error
        ? error.message
        : "Perubahan laporan tidak dapat disimpan.";
  }
});

deleteConfirmation?.addEventListener("input", () => {
  const reportId = deleteForm?.dataset.reportId;
  if (deleteButton && reportId) {
    deleteButton.disabled = deleteConfirmation.value !== reportId;
  }
});

deleteForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!deleteMessage || !deleteConfirmation || !deleteButton) return;

  const reportId = deleteForm.dataset.reportId;
  if (!reportId || deleteConfirmation.value !== reportId) {
    deleteMessage.dataset.kind = "error";
    deleteMessage.textContent = "Kode laporan tidak cocok.";
    return;
  }

  deleteButton.disabled = true;
  deleteMessage.textContent = "Menghapus laporan…";

  try {
    const response = await fetch(
      `/api/admin/reports/${encodeURIComponent(reportId)}`,
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ confirmation: deleteConfirmation.value }),
      },
    );
    const payload = (await response.json()) as UpdateResponse;
    if (!response.ok) {
      throw new Error(payload.error ?? "Laporan tidak dapat dihapus.");
    }

    deleteMessage.dataset.kind = "success";
    deleteMessage.textContent = "Laporan dihapus. Mengalihkan ke antrean…";
    window.setTimeout(() => window.location.assign("/admin"), 500);
  } catch (error) {
    deleteMessage.dataset.kind = "error";
    deleteMessage.textContent =
      error instanceof Error ? error.message : "Laporan tidak dapat dihapus.";
    deleteButton.disabled = deleteConfirmation.value !== reportId;
  }
});
