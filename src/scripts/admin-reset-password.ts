export {};

interface ResetResponse {
  error?: string;
  message?: string;
}

const form = document.querySelector<HTMLFormElement>("#password-reset-form");
const message = document.querySelector<HTMLElement>("#password-reset-message");

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!message) return;
  const values = new FormData(form);
  const password = values.get("password");
  const confirmation = values.get("confirm");
  if (password !== confirmation) {
    message.dataset.kind = "error";
    message.textContent = "Kata sandi tidak sama.";
    return;
  }

  const token = new URLSearchParams(window.location.search).get("token");
  if (!token) {
    message.dataset.kind = "error";
    message.textContent = "Tautan reset tidak valid atau sudah kedaluwarsa.";
    return;
  }

  try {
    const response = await fetch("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ newPassword: password, token }),
    });

    const payload = (await response.json()) as ResetResponse;
    if (!response.ok) {
      throw new Error(payload.message ?? payload.error ?? "Kata sandi tidak dapat diubah.");
    }
    message.dataset.kind = "success";
    message.textContent = "Kata sandi berhasil diubah. Silakan login dan aktifkan MFA.";
    form.reset();
  } catch (error) {
    message.dataset.kind = "error";
    message.textContent =
      error instanceof Error ? error.message : "Kata sandi tidak dapat diubah.";
  }
});
