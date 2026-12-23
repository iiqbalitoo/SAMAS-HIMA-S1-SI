export {};

interface UpdateResponse {
  error?: string;
  status?: string;
}

const form = document.querySelector<HTMLFormElement>("#report-update-form");
const message = document.querySelector<HTMLElement>("#report-update-message");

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
