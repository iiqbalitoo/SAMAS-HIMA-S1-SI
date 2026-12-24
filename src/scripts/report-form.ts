interface TurnstileApi {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ): string;
  reset(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const form = document.querySelector<HTMLFormElement>("#report-form");
const result = document.querySelector<HTMLElement>("#submission-result");
const widget = document.querySelector<HTMLElement>("#turnstile-widget");
const toast = document.querySelector<HTMLElement>("#app-toast");
const toastMessage = document.querySelector<HTMLElement>("#app-toast-message");
const toastCopy = document.querySelector<HTMLButtonElement>("#toast-copy");
const toastDismiss = document.querySelector<HTMLButtonElement>("#toast-dismiss");

toastDismiss?.addEventListener("click", () => {
  if (toast) toast.hidden = true;
});

if (form && result && widget && form.dataset.sitekey) {
  const submitButton = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  let token = "";
  let widgetId = "";

  const setToken = (value: string) => {
    token = value;
    if (submitButton) submitButton.disabled = !value;
  };

  const loadTurnstile = () => {
    if (!window.turnstile) return;

    widgetId = window.turnstile.render(widget, {
      sitekey: form.dataset.sitekey ?? "",
      action: "report_submit",
      callback: setToken,
      "expired-callback": () => setToken(""),
      "error-callback": () => {
        setToken("");
        result.textContent = "Verifikasi keamanan gagal dimuat. Muat ulang halaman dan coba kembali.";
      },
    });
  };

  const script = document.createElement("script");
  script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  script.async = true;
  script.defer = true;
  script.addEventListener("load", loadTurnstile, { once: true });
  script.addEventListener(
    "error",
    () => {
      result.textContent = "Verifikasi keamanan tidak tersedia. Coba muat ulang halaman.";
    },
    { once: true },
  );
  document.head.append(script);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!token || !submitButton) return;

    const formData = new FormData(form);
    submitButton.disabled = true;
    submitButton.textContent = "Mengirim…";
    result.textContent = "Mengirim laporan dengan aman…";

    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          categoryId: formData.get("categoryId"),
          title: formData.get("title"),
          details: formData.get("details"),
          turnstileToken: token,
        }),
      });

      const payload = (await response.json()) as {
        error?: string;
        message?: string;
        reportId?: string;
        fields?: Array<{ field: string; message: string }>;
      };

      if (!response.ok) {
        const fieldMessage = payload.fields?.[0]?.message;
        result.textContent = fieldMessage
          ? `${payload.error ?? "Laporan tidak dapat dikirim."} ${fieldMessage}`
          : payload.error ?? "Laporan tidak dapat dikirim. Coba kembali.";
        if (window.turnstile && widgetId) window.turnstile.reset(widgetId);
        setToken("");
        submitButton.textContent = "Kirim laporan";
        return;
      }

      form.hidden = true;
      const reportId = payload.reportId ?? "tersimpan";
      result.classList.add("submission-success");
      const confirmation = document.createElement("strong");
      confirmation.textContent = payload.message ?? "Laporan diterima.";
      const codeLabel = document.createElement("span");
      codeLabel.textContent = "Simpan kode tiket ini untuk referensi:";
      const code = document.createElement("code");
      code.textContent = reportId;
      result.replaceChildren(confirmation, codeLabel, code);
      if (toast && toastMessage && toastCopy) {
        toastMessage.textContent = "Aspirasi terkirim. Simpan kode tiketmu.";
        toastCopy.hidden = false;
        toastCopy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(reportId);
            toastCopy.textContent = "Kode tersalin";
          } catch {
            toastCopy.textContent = "Salin kode dari kartu di bawah";
          }
        };
        toast.hidden = false;
      }
    } catch {
      result.textContent = "Koneksi gagal. Laporan belum dapat dikirim; periksa koneksi lalu coba kembali.";
      if (window.turnstile && widgetId) window.turnstile.reset(widgetId);
      setToken("");
      submitButton.textContent = "Kirim laporan";
    }
  });
}

export {};
