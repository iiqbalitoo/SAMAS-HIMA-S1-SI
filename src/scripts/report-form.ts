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
const categorySelect =
  document.querySelector<HTMLSelectElement>("#report-type");
const categoryLabel =
  document.querySelector<HTMLElement>("#report-type-label");
const categoryChipGroup =
  document.querySelector<HTMLElement>("#report-category-chips");
const categoryError =
  document.querySelector<HTMLElement>("#category-error");
const reportCard = form?.closest<HTMLElement>(".report-card");
const categoryButtons: HTMLButtonElement[] = [];
let toastTimeout: number | undefined;

function indicateFormError(): void {
  if (
    !reportCard ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  reportCard.animate(
    [
      { transform: "translateX(0)" },
      { transform: "translateX(-5px)" },
      { transform: "translateX(5px)" },
      { transform: "translateX(-3px)" },
      { transform: "translateX(0)" },
    ],
    { duration: 360, easing: "ease-in-out" },
  );
}

if (
  categorySelect &&
  categoryLabel &&
  categoryChipGroup &&
  categorySelect.options.length > 1
) {
  for (const option of Array.from(categorySelect.options).slice(1)) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.textContent = option.textContent?.trim() ?? option.value;
    chip.setAttribute(
      "aria-pressed",
      String(categorySelect.value === option.value),
    );
    categoryChipGroup.append(chip);
    categoryButtons.push(chip);
    chip.addEventListener("click", () => {
      categorySelect.value = option.value;
      categorySelect.dispatchEvent(
        new Event("change", { bubbles: true }),
      );
    });
  }

  categorySelect.hidden = true;
  categorySelect.required = false;
  categoryChipGroup.hidden = false;
  categoryLabel.addEventListener("click", (event) => {
    event.preventDefault();
    categoryButtons[0]?.focus();
  });

  const syncCategorySelection = () => {
    for (const [index, option] of Array.from(categorySelect.options)
      .slice(1)
      .entries()) {
      categoryButtons[index]?.setAttribute(
        "aria-pressed",
        String(categorySelect.value === option.value),
      );
    }

    if (categoryError) {
      categoryError.hidden = true;
      categoryError.textContent = "";
      categoryChipGroup.removeAttribute("aria-invalid");
    }
  };
  categorySelect.addEventListener("change", syncCategorySelection);
}

toastDismiss?.addEventListener("click", () => {
  if (toast) {
    toast.hidden = true;
    toast.classList.remove("is-pop");
  }
  if (toastTimeout !== undefined) window.clearTimeout(toastTimeout);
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
    if (categorySelect && !String(formData.get("categoryId") ?? "")) {
      if (categoryError && categoryChipGroup) {
        categoryError.textContent = "Pilih kategori untuk melanjutkan.";
        categoryError.hidden = false;
        categoryChipGroup.setAttribute("aria-invalid", "true");
        categoryButtons[0]?.focus();
      }
      indicateFormError();
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Mengirim…";
    form.setAttribute("aria-busy", "true");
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
          name: formData.get("name"),
          contact: formData.get("contact"),
          turnstileToken: token,
        }),
      });

      const responseText = await response.text();
      let payload: {
        error?: string;
        message?: string;
        reportId?: string;
        fields?: Array<{ field: string; message: string }>;
      } = {};
      if (responseText) {
        try {
          payload = JSON.parse(responseText) as typeof payload;
        } catch {
          payload = {};
        }
      }

      if (!response.ok) {
        const categoryFieldError = payload.fields?.find(
          (field) => field.field === "categoryId",
        );
        if (categoryFieldError && categoryError && categoryChipGroup) {
          categoryError.textContent = categoryFieldError.message;
          categoryError.hidden = false;
          categoryChipGroup.setAttribute("aria-invalid", "true");
        }
        indicateFormError();
        const fallbackMessage =
          response.status >= 500
            ? "Server mengalami kendala saat menyimpan laporan. Coba lagi beberapa saat lagi."
            : "Laporan tidak dapat dikirim. Coba kembali.";
        const fieldMessage = payload.fields?.[0]?.message;
        result.textContent = fieldMessage
          ? `${payload.error ?? "Laporan tidak dapat dikirim."} ${fieldMessage}`
          : payload.error ?? fallbackMessage;
        if (window.turnstile && widgetId) window.turnstile.reset(widgetId);
        setToken("");
        submitButton.textContent = "Lempar ke Papan";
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
        toast.classList.remove("is-pop");
        if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          window.requestAnimationFrame(() => toast.classList.add("is-pop"));
        }
        if (toastTimeout !== undefined) window.clearTimeout(toastTimeout);
        toastTimeout = window.setTimeout(() => {
          toast.hidden = true;
          toast.classList.remove("is-pop");
        }, 5000);
      }
    } catch {
      result.textContent = "Koneksi gagal. Laporan belum dapat dikirim; periksa koneksi lalu coba kembali.";
      indicateFormError();
      if (window.turnstile && widgetId) window.turnstile.reset(widgetId);
      setToken("");
      submitButton.textContent = "Lempar ke Papan";
    } finally {
      form.removeAttribute("aria-busy");
    }
  });
}

export {};
