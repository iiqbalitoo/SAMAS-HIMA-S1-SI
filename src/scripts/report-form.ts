import { launchPaperPlane, prefersReducedMotion } from "./home-sea";

interface TurnstileApi {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      action: string;
      size?: "normal" | "compact" | "flexible";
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
const paper = document.querySelector<HTMLElement>("#kirim");
const result = document.querySelector<HTMLElement>("#submission-result");
const widget = document.querySelector<HTMLElement>("#turnstile-widget");
const errorBox = document.querySelector<HTMLElement>("#err");
const toast = document.querySelector<HTMLElement>("#toast");
const toastText = document.querySelector<HTMLElement>("#toastText");
const toastCopy = document.querySelector<HTMLButtonElement>("#copy");
const toastClose = document.querySelector<HTMLButtonElement>("#toastClose");
const categorySelect =
  document.querySelector<HTMLSelectElement>("#report-type");
const categoryChipGroup = document.querySelector<HTMLElement>(
  "#report-category-chips",
);
const categoryError =
  document.querySelector<HTMLElement>("#category-error");
const anonymousSwitch =
  document.querySelector<HTMLInputElement>("#anonymous-switch");
const anonymousText = document.querySelector<HTMLElement>("#anonText");
const identityFields = document.querySelector<HTMLElement>("#idWrap");
const nameInput = document.querySelector<HTMLInputElement>("#report-name");
const contactInput =
  document.querySelector<HTMLInputElement>("#report-contact");
const titleInput = document.querySelector<HTMLInputElement>("#report-summary");
const detailInput =
  document.querySelector<HTMLTextAreaElement>("#report-detail");
const detailCount = document.querySelector<HTMLElement>("#detail-count");
const trackingCode = document.querySelector<HTMLInputElement>("#code");
const categoryButtons: HTMLButtonElement[] = [];

let toastTimeout: number | undefined;
let isAnonymous = true;
let isSubmitting = false;

try {
  isAnonymous = localStorage.getItem("samas.anonymous") !== "false";
} catch {
  isAnonymous = true;
}

function setError(message: string): void {
  if (errorBox) errorBox.textContent = message;
}

function setCategoryError(message: string): void {
  if (!categoryError || !categoryChipGroup) return;
  categoryError.textContent = message;
  categoryError.hidden = !message;
  if (message) categoryChipGroup.setAttribute("aria-invalid", "true");
  else categoryChipGroup.removeAttribute("aria-invalid");
}

function indicateFormError(): void {
  if (!paper || prefersReducedMotion()) return;
  paper.animate(
    [
      { transform: "translateX(0)" },
      { transform: "translateX(-9px)" },
      { transform: "translateX(9px)" },
      { transform: "translateX(-5px)" },
      { transform: "translateX(0)" },
    ],
    { duration: 320, easing: "ease-in-out" },
  );
}

function updateDetailCount(): void {
  if (!detailInput || !detailCount) return;
  detailCount.textContent = `${detailInput.value.length}/3000, minimal 20 karakter`;
}

function setAnonymousMode(value: boolean): void {
  isAnonymous = value;
  try {
    localStorage.setItem("samas.anonymous", String(isAnonymous));
  } catch {
    // Preference persistence is optional.
  }
  if (anonymousSwitch) anonymousSwitch.checked = isAnonymous;
  if (anonymousText) {
    anonymousText.textContent = isAnonymous
      ? "Identitas tidak diminta"
      : "Identitas disertakan";
  }
  if (identityFields) identityFields.hidden = isAnonymous;
}

async function copyText(
  value: string,
  button: HTMLButtonElement | null,
  idleLabel: string,
): Promise<void> {
  if (!button) return;
  try {
    await navigator.clipboard.writeText(value);
    button.textContent = "Tersalin";
  } catch {
    button.textContent = "Salin manual";
  }
  window.setTimeout(() => {
    if (button.isConnected) button.textContent = idleLabel;
  }, 2200);
}

function hideToast(): void {
  if (toast) {
    toast.hidden = true;
    toast.classList.remove("is-pop");
  }
  if (toastTimeout !== undefined) window.clearTimeout(toastTimeout);
  toastTimeout = undefined;
}

function showToast(code: string): void {
  if (!toast || !toastText || !toastCopy) return;
  toastText.textContent = `Terkirim. Simpan kode tiketmu: #${code}`;
  toastCopy.textContent = "Salin";
  toastCopy.onclick = () => {
    void copyText(code, toastCopy, "Salin");
  };
  toast.hidden = false;
  toast.classList.remove("is-pop");
  if (!prefersReducedMotion()) {
    window.requestAnimationFrame(() => toast.classList.add("is-pop"));
  }
  if (toastTimeout !== undefined) window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(hideToast, 12000);
}

function renderSuccess(code: string): void {
  if (!form || !result) return;

  form.hidden = true;
  result.classList.remove("is-loading");
  result.classList.add("is-success");

  const heading = document.createElement("strong");
  heading.textContent = "Laporan diterima. Simpan kode tiketmu.";

  const label = document.createElement("span");
  label.textContent = "Kode tiketmu";

  const codeElement = document.createElement("code");
  codeElement.textContent = code;

  const help = document.createElement("p");
  help.textContent =
    "Rahasiakan kode ini. Kamu bisa melacak status kapan saja tanpa menampilkan isi laporan.";

  const actions = document.createElement("div");
  actions.className = "result-actions";

  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.className = "btn btn-small";
  copyButton.textContent = "Salin kode";
  copyButton.addEventListener("click", () => {
    void copyText(code, copyButton, "Salin kode");
  });

  const trackLink = document.createElement("a");
  trackLink.className = "btn btn-small btn-ghost";
  trackLink.href = "#lacak";
  trackLink.dataset.trackCode = code;
  trackLink.textContent = "Lacak tiket";

  actions.append(copyButton, trackLink);
  result.replaceChildren(heading, label, codeElement, help, actions);
  result.hidden = false;

  if (trackingCode) trackingCode.value = code;
  showToast(code);
}

const friendlyErrors: Record<string, string> = {
  "Invalid request origin.":
    "Permintaan tidak dapat diverifikasi. Muat ulang halaman lalu coba lagi.",
  "Submission limit reached. Try again in a minute.":
    "Terlalu banyak laporan dari koneksi ini. Coba lagi dalam satu menit.",
  "Spam verification failed. Please try again.":
    "Verifikasi keamanan gagal. Coba lagi beberapa saat lagi.",
  "Secure submission is temporarily unavailable.":
    "Pengiriman aman sedang tidak tersedia. Coba lagi beberapa saat lagi.",
  "The reporting channel is not ready yet.":
    "Kanal laporan belum siap. Coba lagi beberapa saat lagi.",
  "This report category is not available.":
    "Kategori ini sedang tidak tersedia. Pilih kategori lain.",
  "Please check the required report fields.":
    "Periksa kembali isian laporan.",
};

function messageForError(
  serverMessage: string | undefined,
  status: number,
): string {
  if (serverMessage && friendlyErrors[serverMessage]) {
    return friendlyErrors[serverMessage];
  }
  if (status >= 500) {
    return (
      serverMessage ??
      "Server mengalami kendala saat menyimpan laporan. Coba lagi beberapa saat lagi."
    );
  }
  return serverMessage ?? "Laporan tidak dapat dikirim. Coba kembali.";
}

function validateForm(): boolean {
  if (!titleInput || !detailInput || !nameInput || !contactInput) return false;

  if (!categorySelect?.value) {
    setError("");
    setCategoryError("Pilih kategorinya dulu.");
    indicateFormError();
    (categoryButtons[0] ?? categorySelect)?.focus();
    return false;
  }

  if (!isAnonymous && !nameInput.value.trim() && !contactInput.value.trim()) {
    setError(
      "Isi nama/NIM atau kontakmu, atau nyalakan Mode Anonim kembali.",
    );
    indicateFormError();
    nameInput.focus();
    return false;
  }

  const title = titleInput.value.trim();
  if (title.length < 5) {
    setError(
      title.length === 0
        ? "Tambahkan judul singkat untuk aspirasimu."
        : "Judul aspirasi minimal 5 karakter.",
    );
    indicateFormError();
    titleInput.focus();
    return false;
  }

  if (detailInput.value.trim().length < 20) {
    setError("Ceritanya minimal 20 karakter.");
    indicateFormError();
    detailInput.focus();
    return false;
  }

  setError("");
  setCategoryError("");
  return true;
}

if (
  categorySelect &&
  categoryChipGroup &&
  categorySelect.options.length > 1
) {
  for (const option of Array.from(categorySelect.options).slice(1)) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = option.textContent?.trim() ?? option.value;
    chip.setAttribute(
      "aria-pressed",
      String(categorySelect.value === option.value),
    );
    categoryChipGroup.append(chip);
    categoryButtons.push(chip);
    chip.addEventListener("click", () => {
      categorySelect.value = option.value;
      categorySelect.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  categorySelect.hidden = true;
  categorySelect.required = false;
  categoryChipGroup.hidden = false;

  const syncCategorySelection = () => {
    for (const [index, option] of Array.from(categorySelect.options)
      .slice(1)
      .entries()) {
      categoryButtons[index]?.setAttribute(
        "aria-pressed",
        String(categorySelect.value === option.value),
      );
    }
    setCategoryError("");
  };
  categorySelect.addEventListener("change", syncCategorySelection);
}

anonymousSwitch?.addEventListener("change", () => {
  setAnonymousMode(anonymousSwitch.checked);
});
setAnonymousMode(isAnonymous);

detailInput?.addEventListener("input", updateDetailCount);
updateDetailCount();

toastClose?.addEventListener("click", hideToast);

if (form && result && errorBox) {
  const submitButton = form.querySelector<HTMLButtonElement>(
    'button[type="submit"]',
  );
  const submitLabel = submitButton?.dataset.label ?? "Lempar ke Papan →";
  let token = "";
  let widgetId = "";
  let turnstileReady = false;

  const syncSubmitState = () => {
    if (!submitButton) return;
    submitButton.disabled =
      !token ||
      isSubmitting ||
      form.hasAttribute("hidden") ||
      !turnstileReady;
  };

  const setToken = (value: string) => {
    token = value;
    syncSubmitState();
  };

  if (widget && form.dataset.sitekey) {
    turnstileReady = true;
    syncSubmitState();

    const loadTurnstile = () => {
      if (!window.turnstile) return;
      const compact = widget.clientWidth > 0 && widget.clientWidth < 310;
      widgetId = window.turnstile.render(widget, {
        sitekey: form.dataset.sitekey ?? "",
        action: "report_submit",
        size: compact ? "compact" : "normal",
        callback: setToken,
        "expired-callback": () => setToken(""),
        "error-callback": () => {
          setToken("");
          setError(
            "Verifikasi keamanan gagal dimuat. Muat ulang halaman dan coba kembali.",
          );
        },
      });
    };

    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.addEventListener("load", loadTurnstile, { once: true });
    script.addEventListener(
      "error",
      () => {
        setError(
          "Verifikasi keamanan tidak tersedia. Coba muat ulang halaman.",
        );
      },
      { once: true },
    );
    document.head.append(script);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (
      !submitButton ||
      isSubmitting ||
      !turnstileReady ||
      !token ||
      form.hasAttribute("hidden")
    ) {
      if (turnstileReady && !token) {
        setError(
          "Verifikasi keamanan belum selesai. Tunggu sebentar lalu coba lagi.",
        );
      }
      return;
    }

    if (!validateForm()) return;

    const from = submitButton.getBoundingClientRect();
    const formData = new FormData(form);
    const payload: Record<string, unknown> = {
      categoryId: formData.get("categoryId"),
      title: String(formData.get("title") ?? "").trim(),
      details: String(formData.get("details") ?? "").trim(),
      turnstileToken: token,
    };
    if (!isAnonymous) {
      payload.name = String(formData.get("name") ?? "").trim();
      payload.contact = String(formData.get("contact") ?? "").trim();
    }

    isSubmitting = true;
    syncSubmitState();
    submitButton.textContent = "Mengirim…";
    form.setAttribute("aria-busy", "true");
    setError("");

    let succeeded = false;
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });

      const responseText = await response.text();
      let body: {
        error?: string;
        message?: string;
        reportId?: string;
        fields?: Array<{ field: string; message: string }>;
      } = {};
      if (responseText) {
        try {
          body = JSON.parse(responseText) as typeof body;
        } catch {
          body = {};
        }
      }

      if (!response.ok) {
        const categoryFieldError = body.fields?.find(
          (field) => field.field === "categoryId",
        );
        if (categoryFieldError) {
          setCategoryError("Pilih kategori yang tersedia.");
        }
        setError(messageForError(body.error, response.status));
        indicateFormError();
        return;
      }

      const reportId = body.reportId?.trim();
      if (!reportId) {
        setError(
          "Laporan tersimpan, tetapi kode tiket tidak diterima. Muat ulang halaman lalu periksa kembali.",
        );
        indicateFormError();
        return;
      }

      succeeded = true;
      renderSuccess(reportId);
      launchPaperPlane(from, reportId);
    } catch {
      setError(
        "Koneksi gagal. Laporan belum dapat dikirim; periksa koneksi lalu coba kembali.",
      );
      indicateFormError();
    } finally {
      isSubmitting = false;
      form.removeAttribute("aria-busy");
      if (!succeeded) {
        if (window.turnstile && widgetId) window.turnstile.reset(widgetId);
        setToken("");
        if (submitButton) submitButton.textContent = submitLabel;
      }
    }
  });
}

export {};
