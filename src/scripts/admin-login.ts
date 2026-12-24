export {};

interface AuthResponse {
  error?: string;
  message?: string;
}

const loginForm = document.querySelector<HTMLFormElement>("#admin-login-form");
const loginMessage = document.querySelector<HTMLElement>("#login-message");
const resetForm = document.querySelector<HTMLFormElement>("#password-reset-request");
const resetMessage = document.querySelector<HTMLElement>("#reset-request-message");

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!loginMessage) return;

  const formData = new FormData(loginForm);
  const submitButton = loginForm.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (submitButton) submitButton.disabled = true;
  loginMessage.dataset.kind = "";
  loginMessage.textContent = "Memverifikasi akun…";

  try {
    const response = await fetch("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        email: formData.get("email"),
        password: formData.get("password"),
        callbackURL: "/admin",
      }),
    });
    const payload = (await response.json()) as AuthResponse;

    if (!response.ok) {
      throw new Error(payload.message ?? payload.error ?? "Login gagal. Periksa kredensial dan coba lagi.");
    }

    window.location.assign("/admin");
  } catch (error) {
    loginMessage.dataset.kind = "error";
    loginMessage.textContent =
      error instanceof Error ? error.message : "Login gagal. Coba kembali.";
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
});

resetForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!resetMessage || !loginForm) return;
  const email = new FormData(loginForm).get("email");
  if (typeof email !== "string" || !email) {
    resetMessage.dataset.kind = "error";
    resetMessage.textContent = "Isi email akun terlebih dahulu.";
    return;
  }

  try {
    const response = await fetch("/api/auth/request-password-reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        email,
        redirectTo: `${window.location.origin}/admin/reset-password`,
      }),
    });

    if (!response.ok) throw new Error("Permintaan reset tidak dapat diproses.");
    resetMessage.dataset.kind = "success";
    resetMessage.textContent = "Jika akun tersedia, tautan pengaturan ulang akan dikirim ke email tersebut.";
  } catch {
    resetMessage.dataset.kind = "error";
    resetMessage.textContent = "Permintaan reset gagal. Coba kembali nanti.";
  }
});
