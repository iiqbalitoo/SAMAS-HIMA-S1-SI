import {
  TICKET_STEPS,
  prefersReducedMotion,
  renderRoute,
  sailTo,
  scrollToChart,
  statusToStep,
  type TicketStatus,
} from "./home-sea";

const quickForm = document.querySelector<HTMLFormElement>("#quick");
const quickInput = document.querySelector<HTMLInputElement>("#qtext");
const quickMessage = document.querySelector<HTMLElement>("#quick-msg");
const reportSummary =
  document.querySelector<HTMLInputElement>("#report-summary");

// Posisi tiang air (buoy) diatur via JS agar tidak perlu inline style (CSP).
for (const buoy of document.querySelectorAll<HTMLElement>(".buoy")) {
  const left = buoy.dataset.left;
  if (left) buoy.style.left = `${left}%`;
}

quickForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const summary = quickInput?.value.trim() ?? "";

  if (summary && reportSummary) {
    reportSummary.value = summary;
    if (quickMessage) {
      quickMessage.textContent =
        "Ringkasan sudah dipindahkan ke judul formulir. Kamu bisa meninjaunya sebelum mengirim.";
    }
  } else if (quickMessage) {
    quickMessage.textContent =
      "Kamu bisa langsung melanjutkan dan mengisi formulir aspirasi.";
  }

  document.querySelector("#kirim")?.scrollIntoView({
    behavior: prefersReducedMotion() ? "auto" : "smooth",
    block: "start",
  });
  window.setTimeout(
    () => reportSummary?.focus({ preventScroll: true }),
    prefersReducedMotion() ? 0 : 420,
  );
});

const water = document.querySelector<HTMLButtonElement>("#water");
water?.addEventListener("click", (event) => {
  const calm = prefersReducedMotion();
  const bounds = water.getBoundingClientRect();
  const keyboardTriggered = event.detail === 0;
  const pointerX = keyboardTriggered
    ? bounds.width / 2
    : event.clientX - bounds.left;
  const pointerY = keyboardTriggered
    ? bounds.height / 2
    : event.clientY - bounds.top;

  const fish = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  fish.setAttribute("viewBox", "0 0 44 28");
  fish.setAttribute("aria-hidden", "true");
  fish.classList.add("sea-fish");
  fish.innerHTML =
    '<path fill="#fff" stroke="#0B1B3B" stroke-width="2" stroke-linejoin="round" d="M3 14Q18-4 32 12l9-8v20l-9-8Q18 32 3 14z"></path><circle cx="12" cy="12" r="2.5" fill="#0B1B3B"></circle>';

  const left = Math.max(8, Math.min(pointerX - 22, bounds.width - 52));
  const top = Math.max(8, Math.min(pointerY - 14, bounds.height - 36));
  fish.style.left = `${left}px`;
  fish.style.top = `${top}px`;
  water.append(fish);

  if (calm) {
    window.setTimeout(() => fish.remove(), 650);
    return;
  }

  const swim = fish.animate(
    [
      { opacity: 0, transform: "translate(30px, 20px) rotate(40deg) scale(.8)" },
      {
        opacity: 1,
        transform: "translate(0, -40px) rotate(0deg) scale(1)",
        offset: 0.5,
      },
      { opacity: 0, transform: "translate(-40px, -70px) rotate(-50deg) scale(.9)" },
    ],
    { duration: 950, easing: "ease-out" },
  );
  swim.addEventListener("finish", () => fish.remove(), { once: true });
});

interface TicketStatusResponse {
  ticket?: {
    status: TicketStatus;
    createdAt: string;
    updatedAt: string;
    closedAt: string | null;
  };
  error?: string;
}

const trackingForm = document.querySelector<HTMLFormElement>("#trackForm");
const trackingCode = document.querySelector<HTMLInputElement>("#code");
const trackingResult = document.querySelector<HTMLElement>("#result");
const trackingRoute = document.querySelector<HTMLElement>("#route");

document.addEventListener("click", (event) => {
  const trigger = (event.target as HTMLElement | null)?.closest<HTMLElement>(
    "[data-track-code]",
  );
  if (!trigger || !trackingCode) return;
  trackingCode.value = trigger.dataset.trackCode ?? "";
});

trackingForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!trackingCode || !trackingResult) return;

  const code = trackingCode.value.trim().replace(/^#/, "").toUpperCase();
  const submitButton = trackingForm.querySelector<HTMLButtonElement>(
    'button[type="submit"]',
  );
  if (!code) {
    trackingResult.textContent = "Masukkan kode tiket terlebih dahulu.";
    trackingRoute?.setAttribute("hidden", "");
    trackingCode.focus();
    return;
  }
  if (!submitButton) return;

  submitButton.disabled = true;
  submitButton.textContent = "Mencari…";
  trackingResult.textContent = "Memeriksa status tiket…";

  try {
    const response = await fetch(
      `/api/reports/track?code=${encodeURIComponent(code)}`,
      { credentials: "same-origin", cache: "no-store" },
    );
    const payload = (await response.json()) as TicketStatusResponse;
    if (!response.ok || !payload.ticket) {
      throw new Error(payload.error ?? "Status tiket tidak dapat dimuat.");
    }

    const activeStep = statusToStep(payload.ticket.status);
    const current = TICKET_STEPS[activeStep];
    const heading = document.createElement("strong");
    heading.textContent = `Tiket #${code} · ${current.label}`;
    const received = document.createElement("small");
    const receivedAt = new Date(payload.ticket.createdAt);
    received.textContent = Number.isNaN(receivedAt.getTime())
      ? current.description
      : `${current.description} Diterima ${receivedAt.toLocaleString("id-ID")}.`;

    trackingResult.replaceChildren(heading, received);
    renderRoute(trackingRoute, activeStep);
    sailTo(activeStep, code);
    scrollToChart();
  } catch (error) {
    trackingRoute?.setAttribute("hidden", "");
    trackingResult.textContent =
      error instanceof Error
        ? error.message
        : "Status tiket tidak dapat dimuat. Coba lagi.";
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Lacak";
  }
});

export {};
