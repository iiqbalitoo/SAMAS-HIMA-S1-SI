export {};

interface BootstrapResponse {
  error?: string;
  message?: string;
}

const form = document.querySelector<HTMLFormElement>("#bootstrap-form");
const message = document.querySelector<HTMLElement>("#bootstrap-message");

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!message) return;
  const values = new FormData(form);
  const password = values.get("password");
  if (password !== values.get("confirm")) {
    message.dataset.kind = "error";
    message.textContent = "Kata sandi tidak sama.";
    return;
  }

  try {
    const response = await fetch("/api/bootstrap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        token: values.get("token"),
        name: values.get("name"),
        email: values.get("email"),
        password,
      }),
    });

    const payload = (await response.json()) as BootstrapResponse;
    if (!response.ok) {
      throw new Error(payload.error ?? "Superadmin tidak dapat dibuat.");
    }
    message.dataset.kind = "success";
    message.textContent = "Superadmin dibuat. Hapus ADMIN_SETUP_TOKEN dari environment Vercel, lalu login dan aktifkan MFA.";
    form.reset();
  } catch (error) {
    message.dataset.kind = "error";
    message.textContent =
      error instanceof Error ? error.message : "Superadmin tidak dapat dibuat.";
  }
});
