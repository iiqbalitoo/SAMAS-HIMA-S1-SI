const ticketItems = Array.from(
  document.querySelectorAll<HTMLLIElement>(".ticket-item"),
);
const statusButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-status-filter]"),
);
const searchInput = document.querySelector<HTMLInputElement>("#ticket-search");
const emptyMessage = document.querySelector<HTMLElement>("#empty-tickets");

let selectedStatus = "semua";
const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function renderTickets(): void {
  const query = searchInput?.value.trim().toLocaleLowerCase("id-ID") ?? "";
  let visibleCount = 0;

  for (const item of ticketItems) {
    const matchesStatus =
      selectedStatus === "semua" || item.dataset.status === selectedStatus;
    const matchesQuery =
      !query ||
      `${item.dataset.title} ${item.dataset.code}`
        .toLocaleLowerCase("id-ID")
        .includes(query);
    const visible = matchesStatus && matchesQuery;
    item.hidden = !visible;
    if (visible) visibleCount += 1;
  }

  if (emptyMessage) emptyMessage.hidden = visibleCount > 0;
}

for (const button of statusButtons) {
  button.addEventListener("click", () => {
    selectedStatus = button.dataset.statusFilter ?? "semua";
    for (const candidate of statusButtons) {
      candidate.setAttribute(
        "aria-pressed",
        String(candidate === button),
      );
    }
    renderTickets();
    if (!prefersReducedMotion()) {
      ticketItems
        .filter((item) => !item.hidden)
        .forEach((item, index) => {
          item.animate(
            [
              { opacity: 0, transform: "translateY(12px)" },
              { opacity: 1, transform: "translateY(0)" },
            ],
            {
              duration: 340,
              delay: index * 36,
              easing: "cubic-bezier(.22, 1, .36, 1)",
            },
          );
        });
    }
  });
}

searchInput?.addEventListener("input", renderTickets);

const dialog = document.querySelector<HTMLDialogElement>("#ticket-dialog");
const dialogCode = document.querySelector<HTMLElement>("#dialog-code");
const dialogTitle = document.querySelector<HTMLElement>("#dialog-title");
const dialogCategory = document.querySelector<HTMLElement>("#dialog-category");
const dialogDetail = document.querySelector<HTMLElement>("#dialog-detail");
const dialogTimelineSteps = Array.from(
  document.querySelectorAll<HTMLElement>("[data-ticket-step]"),
);

for (const item of ticketItems) {
  item.querySelector<HTMLButtonElement>(".ticket-open")?.addEventListener(
    "click",
    () => {
      if (
        !dialog ||
        !dialogCode ||
        !dialogTitle ||
        !dialogCategory ||
        !dialogDetail
      ) {
        return;
      }

      dialogCode.textContent = item.dataset.code ?? "TIKET";
      dialogTitle.textContent = item.dataset.title ?? "Aspirasi";
      dialogCategory.textContent = item.dataset.category ?? "";
      dialogDetail.textContent = item.dataset.detail ?? "";
      const activeStep =
        item.dataset.status === "selesai"
          ? 3
          : item.dataset.status === "diproses"
            ? 2
            : 0;
      for (const step of dialogTimelineSteps) {
        const index = Number(step.dataset.ticketStep);
        step.classList.toggle("timeline-done", index < activeStep);
        step.classList.toggle("timeline-current", index === activeStep);
      }
      dialog.showModal();
    },
  );
}

const simulation = document.querySelector<HTMLElement>("#ticket-simulation");
const simulationButton =
  document.querySelector<HTMLButtonElement>("#simulate-ticket");
const simulationProgress =
  document.querySelector<HTMLElement>("#simulation-progress");
const simulationProgressTrack =
  document.querySelector<HTMLElement>(".simulation-progress");
const simulationMessage =
  document.querySelector<HTMLElement>("#simulation-message");
const simulationSteps = Array.from(
  document.querySelectorAll<HTMLElement>("[data-sim-step]"),
);
simulationSteps[0]?.classList.add("is-active");
const simulationMessages = [
  "Laporan diterima.",
  "Pengelola memeriksa isi laporan.",
  "Laporan diteruskan ke pihak terkait.",
  "Status diperbarui setelah ditindaklanjuti.",
];

simulationButton?.addEventListener("click", async () => {
  if (
    !simulation ||
    !simulationProgress ||
    !simulationProgressTrack ||
    !simulationMessage
  ) {
    return;
  }

  simulationButton.disabled = true;
  simulationButton.textContent = "Memproses…";
  simulationProgress.style.width = "0%";
  simulation.dataset.step = "0";
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  for (let step = 0; step < simulationSteps.length; step += 1) {
    simulation.dataset.step = String(step);
    const progressValue = Math.round(
      (step / (simulationSteps.length - 1)) * 100,
    );
    simulationProgress.style.width = `${progressValue}%`;
    simulationProgressTrack.setAttribute(
      "aria-valuenow",
      String(progressValue),
    );
    simulationMessage.textContent = simulationMessages[step];
    simulationSteps.forEach((element, index) => {
      element.classList.toggle("is-active", index <= step);
    });
    await new Promise((resolve) =>
      window.setTimeout(resolve, reduceMotion ? 30 : 550),
    );
  }

  simulation.dataset.step = "3";
  simulationProgress.style.width = "100%";
  simulationProgressTrack.setAttribute("aria-valuenow", "100");
  simulationButton.disabled = false;
  simulationButton.textContent = "Ulangi simulasi";
});

for (const link of document.querySelectorAll<HTMLAnchorElement>(
  ".mobile-nav-panel a",
)) {
  link.addEventListener("click", () => {
    const menu = link.closest("details");
    if (menu) menu.open = false;
  });
}

const chart = document.querySelector<HTMLElement>(".category-chart");
if (chart && "IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        chart.classList.add("is-visible");
        observer.disconnect();
      }
    },
    { threshold: 0.2 },
  );
  observer.observe(chart);
} else {
  chart?.classList.add("is-visible");
}

const quickReportForm =
  document.querySelector<HTMLFormElement>("#quick-report");
const quickSummary =
  document.querySelector<HTMLInputElement>("#quick-summary");
const quickPlane = document.querySelector<SVGElement>("#quick-plane");
const quickMessage =
  document.querySelector<HTMLElement>("#quick-report-message");
const reportSummary =
  document.querySelector<HTMLInputElement>("#report-summary");

quickReportForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const summary = quickSummary?.value.trim() ?? "";
  if (summary && reportSummary) {
    reportSummary.value = summary;
    if (!prefersReducedMotion()) {
      quickPlane?.animate(
        [
          { transform: "translate(0, 0) rotate(0) scale(1)" },
          { transform: "translate(20px, -12px) rotate(12deg) scale(1.12)", offset: 0.45 },
          { transform: "translate(0, 0) rotate(0) scale(1)" },
        ],
        { duration: 720, easing: "cubic-bezier(.22, 1, .36, 1)" },
      );
      reportSummary.classList.remove("summary-highlight");
      window.requestAnimationFrame(() =>
        reportSummary?.classList.add("summary-highlight"),
      );
      window.setTimeout(
        () => reportSummary?.classList.remove("summary-highlight"),
        1450,
      );
    }
    if (quickMessage) {
      quickMessage.textContent =
        "Ringkasan sudah disiapkan. Kamu bisa meninjaunya sebelum mengirim.";
    }
  } else if (quickMessage) {
    quickMessage.textContent =
      "Kamu bisa langsung melanjutkan dan mengisi formulir aspirasi.";
  }

  document.querySelector("#form")?.scrollIntoView({
    behavior: prefersReducedMotion() ? "instant" : "smooth",
    block: "start",
  });

  const headline = document.querySelector<HTMLElement>("#hero-title");
  if (headline && !prefersReducedMotion()) {
    const text = headline.textContent?.trim() ?? "";
    if (text) {
      const words = text.split(/\s+/);
      headline.setAttribute("aria-label", text);
      const fragment = document.createDocumentFragment();
      for (const [index, word] of words.entries()) {
        const animatedWord = document.createElement("span");
        animatedWord.className = "headline-word";
        animatedWord.setAttribute("aria-hidden", "true");
        animatedWord.style.setProperty("--word-delay", `${index * 0.08}s`);
        animatedWord.textContent = word;
        fragment.append(animatedWord);
        if (index < words.length - 1) {
          fragment.append(document.createTextNode(" "));
        }
      }
      headline.replaceChildren(fragment);
    }
  }

  const sun = document.querySelector<SVGElement>(".hero-sun");
  const sunPupils = Array.from(
    document.querySelectorAll<SVGElement>(".hero-sun .pupil"),
  );
  if (sun && sunPupils.length > 0) {
    let latestPointer = { x: 0, y: 0 };
    let pendingFrame = 0;
    document.addEventListener(
      "pointermove",
      (event) => {
        if (
          prefersReducedMotion() ||
          window.matchMedia("(pointer: coarse)").matches
        ) {
          return;
        }

        latestPointer = { x: event.clientX, y: event.clientY };
        if (pendingFrame) return;
        pendingFrame = window.requestAnimationFrame(() => {
          pendingFrame = 0;
          const bounds = sun.getBoundingClientRect();
          const centerX = bounds.left + bounds.width / 2;
          const centerY = bounds.top + bounds.height / 2;
          const offsetX = Math.max(-2.5, Math.min(2.5, (latestPointer.x - centerX) / 18));
          const offsetY = Math.max(-2.5, Math.min(2.5, (latestPointer.y - centerY) / 18));
          for (const pupil of sunPupils) {
            pupil.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
          }
        });
      },
      { passive: true },
    );
  }

  const heroSea = document.querySelector<HTMLButtonElement>(".hero-sea");
  heroSea?.addEventListener("click", (event) => {
    const fish = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    fish.setAttribute("viewBox", "0 0 52 32");
    fish.setAttribute("aria-hidden", "true");
    fish.classList.add("sea-fish");
    const body = document.createElementNS("http://www.w3.org/2000/svg", "path");
    body.setAttribute("d", "M4 16c8-11 24-11 33 0-9 11-25 11-33 0Zm33 0 11-9v18z");
    body.setAttribute("fill", "#0b1b3b");
    const eye = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    eye.setAttribute("cx", "14");
    eye.setAttribute("cy", "14");
    eye.setAttribute("r", "1.5");
    eye.setAttribute("fill", "#fff");
    fish.append(body, eye);

    const seaBounds = heroSea.getBoundingClientRect();
    fish.style.left = `${Math.max(8, Math.min(event.clientX - seaBounds.left, seaBounds.width - 52))}px`;
    fish.style.top = `${Math.max(8, Math.min(event.clientY - seaBounds.top, seaBounds.height - 32))}px`;
    heroSea.append(fish);
    if (prefersReducedMotion()) {
      window.setTimeout(() => fish.remove(), 650);
      return;
    }

    const swim = fish.animate(
      [
        { opacity: 0, transform: "translateX(0) scale(.8)" },
        { opacity: 1, transform: "translateX(28px) scale(1)", offset: 0.2 },
        { opacity: 1, transform: "translateX(76px) scale(1)" },
        { opacity: 0, transform: "translateX(94px) scale(.9)" },
      ],
      { duration: 980, easing: "ease-out" },
    );
    swim.addEventListener("finish", () => fish.remove(), { once: true });
  });
  reportSummary?.focus({ preventScroll: true });
});

type TicketStatus = "baru" | "ditinjau" | "ditindaklanjuti" | "selesai";

interface TicketStatusResponse {
  ticket?: {
    status: TicketStatus;
    createdAt: string;
    updatedAt: string;
    closedAt: string | null;
  };
  error?: string;
}

const trackingForm =
  document.querySelector<HTMLFormElement>("#ticket-tracking-form");
const trackingCode =
  document.querySelector<HTMLInputElement>("#tracking-code");
const trackingResult =
  document.querySelector<HTMLElement>("#tracking-result");

trackingForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!trackingCode || !trackingResult) return;

  const code = trackingCode.value.trim().replace(/^#/, "");
  const submitButton =
    trackingForm.querySelector<HTMLButtonElement>('button[type="submit"]');
  if (!code || !submitButton) return;

  submitButton.disabled = true;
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

    const labels: Record<TicketStatus, string> = {
      baru: "Baru diterima",
      ditinjau: "Sedang ditinjau",
      ditindaklanjuti: "Sedang ditindaklanjuti",
      selesai: "Selesai",
    };
    const steps = [
      "Diterima",
      "Ditinjau",
      "Ditindaklanjuti",
      "Selesai",
    ] as const;
    const activeStep = {
      baru: 0,
      ditinjau: 1,
      ditindaklanjuti: 2,
      selesai: 3,
    }[payload.ticket.status];
    const heading = document.createElement("strong");
    heading.textContent = `Tiket ${code} · ${labels[payload.ticket.status]}`;
    const received = document.createElement("small");
    const receivedAt = new Date(payload.ticket.createdAt);
    received.textContent = Number.isNaN(receivedAt.getTime())
      ? ""
      : `Diterima ${receivedAt.toLocaleString("id-ID")}`;
    const timeline = document.createElement("ol");
    timeline.className = "tracking-timeline";

    for (const [index, label] of steps.entries()) {
      const step = document.createElement("li");
      step.textContent = label;
      if (index <= activeStep) step.classList.add("is-complete");
      timeline.append(step);
    }

    trackingResult.replaceChildren(heading, received, timeline);
  } catch (error) {
    trackingResult.textContent =
      error instanceof Error
        ? error.message
        : "Status tiket tidak dapat dimuat. Coba lagi.";
  } finally {
    submitButton.disabled = false;
  }
});

renderTickets();
