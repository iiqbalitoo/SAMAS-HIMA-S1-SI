export {};

interface MfaSetupResponse {
  error?: string;
  message?: string;
  totpURI?: string;
  backupCodes?: string[];
}

const enrollForm = document.querySelector<HTMLFormElement>("#mfa-enroll-form");
const verifyForm = document.querySelector<HTMLFormElement>("#mfa-verify-form");
const setupPanel = document.querySelector<HTMLElement>("#mfa-setup");
const secretElement = document.querySelector<HTMLElement>("#mfa-secret");
const backupCodesElement = document.querySelector<HTMLElement>("#backup-codes");
const message = document.querySelector<HTMLElement>("#mfa-message");

enrollForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!message || !setupPanel || !secretElement || !backupCodesElement) return;
  message.textContent = "Menyiapkan MFA…";

  try {
    const password = new FormData(enrollForm).get("password");
    const response = await fetch("/api/auth/two-factor/enable", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ password, method: "totp", issuer: "HIMA SI" }),
    });
    const payload = (await response.json()) as MfaSetupResponse;
    if (!response.ok || !payload.totpURI) {
      throw new Error(payload.message ?? payload.error ?? "MFA tidak dapat disiapkan.");
    }

    const uri = new URL(payload.totpURI);
    secretElement.textContent = uri.searchParams.get("secret") ?? "Buka tautan TOTP di aplikasi Anda.";
    backupCodesElement.replaceChildren(
      ...(payload.backupCodes ?? []).map((code) => {
        const item = document.createElement("code");
        item.textContent = code;
        return item;
      }),
    );
    setupPanel.hidden = false;
    enrollForm.hidden = true;
    message.textContent = "Simpan kode pemulihan sekarang. Kode tidak akan ditampilkan kembali.";
  } catch (error) {
    message.dataset.kind = "error";
    message.textContent =
      error instanceof Error ? error.message : "MFA tidak dapat disiapkan.";
  }
});

verifyForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!message || !verifyForm) return;
  message.textContent = "Memverifikasi kode…";

  try {
    const code = new FormData(verifyForm).get("code");
    const response = await fetch("/api/auth/two-factor/verify-totp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ code, trustDevice: false }),
    });

    const payload = (await response.json()) as MfaSetupResponse;
    if (!response.ok) {
      throw new Error(payload.message ?? payload.error ?? "Kode MFA tidak valid.");
    }
    window.location.assign("/admin");
  } catch (error) {
    message.dataset.kind = "error";
    message.textContent =
      error instanceof Error ? error.message : "Kode MFA tidak valid.";
  }
});
