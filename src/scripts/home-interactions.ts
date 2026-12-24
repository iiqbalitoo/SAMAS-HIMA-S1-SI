interface SavedVote {
  count: number;
  selected: boolean;
}

const ticketItems = Array.from(
  document.querySelectorAll<HTMLLIElement>(".ticket-item"),
);
const statusButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-status-filter]"),
);
const categoryButtons = Array.from(
  document.querySelectorAll<HTMLButtonElement>("[data-category-filter]"),
);
const searchInput = document.querySelector<HTMLInputElement>("#ticket-search");
const emptyMessage = document.querySelector<HTMLElement>("#empty-tickets");
const activeCategory = document.querySelector<HTMLElement>("#active-category");
const activeCategoryLabel = document.querySelector<HTMLElement>(
  "#active-category-label",
);
const demoStatus = document.querySelector<HTMLElement>("#demo-status");
const voteStorageKey = "samas-demo-votes-v1";

let selectedStatus = "semua";
let selectedCategory = "";
let savedVotes: Record<string, SavedVote> = {};

function renderTickets(): void {
  const query = searchInput?.value.trim().toLocaleLowerCase("id-ID") ?? "";
  let visibleCount = 0;

  for (const item of ticketItems) {
    const matchesStatus =
      selectedStatus === "semua" || item.dataset.status === selectedStatus;
    const matchesCategory =
      !selectedCategory || item.dataset.category === selectedCategory;
    const matchesQuery =
      !query ||
      `${item.dataset.title} ${item.dataset.code}`
        .toLocaleLowerCase("id-ID")
        .includes(query);
    const visible = matchesStatus && matchesCategory && matchesQuery;
    item.hidden = !visible;
    if (visible) visibleCount += 1;
  }

  if (emptyMessage) emptyMessage.hidden = visibleCount > 0;
  if (activeCategory) activeCategory.hidden = !selectedCategory;
  if (activeCategoryLabel) {
    activeCategoryLabel.textContent = selectedCategory
      ? `Kategori contoh: ${selectedCategory}`
      : "";
  }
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
  });
}

searchInput?.addEventListener("input", renderTickets);

for (const button of categoryButtons) {
  button.addEventListener("click", () => {
    selectedCategory = button.dataset.categoryFilter ?? "";
    renderTickets();
    document.querySelector("#papan")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "start",
    });
  });
}

document.querySelector("#clear-category")?.addEventListener("click", () => {
  selectedCategory = "";
  renderTickets();
});

const dialog = document.querySelector<HTMLDialogElement>("#ticket-dialog");
const dialogCode = document.querySelector<HTMLElement>("#dialog-code");
const dialogTitle = document.querySelector<HTMLElement>("#dialog-title");
const dialogStatus = document.querySelector<HTMLElement>("#dialog-status");
const dialogCategory = document.querySelector<HTMLElement>("#dialog-category");
const dialogDetail = document.querySelector<HTMLElement>("#dialog-detail");

for (const item of ticketItems) {
  item.querySelector<HTMLButtonElement>(".ticket-open")?.addEventListener(
    "click",
    () => {
      if (
        !dialog ||
        !dialogCode ||
        !dialogTitle ||
        !dialogStatus ||
        !dialogCategory ||
        !dialogDetail
      ) {
        return;
      }

      const state = item.dataset.status ?? "baru";
      dialogCode.textContent = `${item.dataset.code ?? ""} · CONTOH TIKET`;
      dialogTitle.textContent = item.dataset.title ?? "Contoh tiket";
      dialogCategory.textContent = item.dataset.category ?? "";
      dialogDetail.textContent = item.dataset.detail ?? "";
      dialogStatus.textContent =
        state === "selesai" ? "Selesai" : state === "diproses" ? "Diproses" : "Baru";
      dialogStatus.className = `status-pill ${
        state === "selesai"
          ? "status-done"
          : state === "diproses"
            ? "status-progress"
            : "status-new"
      }`;
      dialog.showModal();
    },
  );
}

function loadVotes(): void {
  try {
    const saved = window.localStorage.getItem(voteStorageKey);
    if (!saved) return;
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Format dukungan contoh tidak valid.");
    }

    for (const [code, value] of Object.entries(parsed)) {
      if (
        typeof value === "object" &&
        value !== null &&
        "count" in value &&
        "selected" in value &&
        typeof value.count === "number" &&
        Number.isSafeInteger(value.count) &&
        typeof value.selected === "boolean"
      ) {
        savedVotes[code] = {
          count: value.count,
          selected: value.selected,
        };
      }
    }
  } catch {
    if (demoStatus) {
      demoStatus.textContent =
        "Dukungan contoh tidak dapat dibaca dari penyimpanan browser.";
    }
    savedVotes = {};
  }
}

function renderVotes(): void {
  for (const item of ticketItems) {
    const button = item.querySelector<HTMLButtonElement>(".vote-button");
    const number = button?.querySelector<HTMLElement>(".vote-number");
    if (!button || !number) continue;

    const code = item.dataset.code ?? "";
    const vote = savedVotes[code];
    number.textContent = String(
      vote?.count ?? Number(item.dataset.votes ?? 0),
    );
    button.setAttribute("aria-pressed", String(vote?.selected ?? false));
    button.setAttribute(
      "aria-label",
      `Dukungan contoh: ${number.textContent}; pilih untuk ${
        vote?.selected ? "menghapus" : "menambah"
      } dukungan`,
    );
  }
}

function saveVotes(): boolean {
  try {
    window.localStorage.setItem(voteStorageKey, JSON.stringify(savedVotes));
    return true;
  } catch {
    if (demoStatus) {
      demoStatus.textContent =
        "Browser tidak mengizinkan menyimpan dukungan contoh. Perubahan tidak disimpan.";
    }
    return false;
  }
}

loadVotes();
renderVotes();

for (const item of ticketItems) {
  item.querySelector<HTMLButtonElement>(".vote-button")?.addEventListener(
    "click",
    (event) => {
      event.stopPropagation();
      const code = item.dataset.code ?? "";
      const baseCount = Number(item.dataset.votes ?? 0);
      const current = savedVotes[code] ?? {
        count: baseCount,
        selected: false,
      };
      const next = {
        count: current.count + (current.selected ? -1 : 1),
        selected: !current.selected,
      };
      savedVotes[code] = next;
      if (!saveVotes()) {
        savedVotes[code] = current;
        return;
      }

      renderVotes();
      if (demoStatus) {
        demoStatus.textContent = next.selected
          ? `Dukungan contoh untuk ${code} ditambahkan.`
          : `Dukungan contoh untuk ${code} dihapus.`;
      }

      const button = item.querySelector<HTMLButtonElement>(".vote-button");
      button?.classList.add("is-bouncing");
      window.setTimeout(() => button?.classList.remove("is-bouncing"), 220);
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
const simulationStatus =
  document.querySelector<HTMLElement>("#simulation-status");
const simulationSteps = Array.from(
  document.querySelectorAll<HTMLElement>("[data-sim-step]"),
);
simulationSteps[0]?.classList.add("is-active");
const simulationMessages = [
  "Tiket contoh sudah diterima dan mendapatkan kode.",
  "Pengelola mengecek kategori dan isi laporan.",
  "Laporan diteruskan ke pihak yang dapat membantu.",
  "Status contoh diperbarui setelah tindak lanjut.",
];

simulationButton?.addEventListener("click", async () => {
  if (
    !simulation ||
    !simulationProgress ||
    !simulationProgressTrack ||
    !simulationMessage ||
    !simulationStatus
  ) {
    return;
  }

  simulationButton.disabled = true;
  simulationButton.textContent = "Simulasi berjalan…";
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
    simulationStatus.textContent = [
      "Terkirim · contoh",
      "Diverifikasi · contoh",
      "Ditindaklanjuti · contoh",
      "Selesai · contoh",
    ][step];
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
  simulationButton.innerHTML =
    'Ulangi simulasi <span aria-hidden="true">↻</span>';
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
const quickMessage =
  document.querySelector<HTMLElement>("#quick-report-message");
const reportSummary =
  document.querySelector<HTMLInputElement>("#report-summary");

quickReportForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  const summary = quickSummary?.value.trim() ?? "";
  if (summary && reportSummary) {
    reportSummary.value = summary;
    if (quickMessage) {
      quickMessage.textContent =
        "Ringkasan sudah disiapkan. Kamu bisa meninjaunya sebelum mengirim.";
    }
  } else if (quickMessage) {
    quickMessage.textContent =
      "Kamu bisa langsung melanjutkan dan mengisi formulir aspirasi.";
  }

  document.querySelector("#form")?.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
    block: "start",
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
