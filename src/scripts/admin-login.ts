export {};

interface AuthResponse {
  error?: string;
  message?: string;
  twoFactorRedirect?: boolean;
}

const loginForm = document.querySelector<HTMLFormElement>("#admin-login-form");
const loginMessage = document.querySelector<HTMLElement>("#login-message");
const totpField = document.querySelector<HTMLElement>("#totp-field");
const resetForm = document.querySelector<HTMLFormElement>("#password-reset-request");
const resetMessage = document.querySelector<HTMLElement>("#reset-request-message");
let awaitingTotp = false;

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!loginMessage) return;

  const formData = new FormData(loginForm);
  const submitButton = loginForm.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (submitButton) submitButton.disabled = true;
  loginMessage.dataset.kind = "";
  loginMessage.textContent = awaitingTotp ? "Memverifikasi kode…" : "Memverifikasi akun…";

  try {
    const endpoint = awaitingTotp
      ? "/api/auth/two-factor/verify-totp"
      : "/api/auth/sign-in/email";
    const body = awaitingTotp
      ? { code: formData.get("totp"), trustDevice: false }
      : {
          email: formData.get("email"),
          password: formData.get("password"),
          callbackURL: "/admin",
        };
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
    const payload = (await response.json()) as AuthResponse;

    if (!response.ok) {
      throw new Error(payload.message ?? payload.error ?? "Login gagal. Periksa kredensial dan coba lagi.");
    }

    if (payload.twoFactorRedirect) {
      awaitingTotp = true;
      if (totpField) totpField.hidden = false;
      loginMessage.textContent = "Masukkan kode dari aplikasi autentikator Anda.";
      loginForm.querySelector<HTMLInputElement>("#login-totp")?.focus();
      return;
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
