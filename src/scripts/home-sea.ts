export type TicketStatus =
  | "baru"
  | "ditinjau"
  | "ditindaklanjuti"
  | "selesai";

export const TICKET_STEPS: ReadonlyArray<{
  status: TicketStatus;
  label: string;
  description: string;
}> = [
  {
    status: "baru",
    label: "Dikirim",
    description: "Suaramu sudah masuk.",
  },
  {
    status: "ditinjau",
    label: "Ditinjau",
    description: "Pengelola sedang membaca.",
  },
  {
    status: "ditindaklanjuti",
    label: "Ditindaklanjuti",
    description: "Sedang diurus.",
  },
  {
    status: "selesai",
    label: "Selesai",
    description: "Kapalmu sudah berlabuh.",
  },
];

export function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function statusToStep(status: TicketStatus): number {
  return Math.max(
    0,
    TICKET_STEPS.findIndex((step) => step.status === status),
  );
}

function displayBoatCode(code: string): string {
  return code.length > 10 ? `${code.slice(0, 8)}…` : code;
}

export function scrollToChart(): void {
  const chart = document.querySelector<HTMLElement>("#alur");
  if (!chart) return;
  chart.scrollIntoView({
    behavior: prefersReducedMotion() ? "auto" : ("instant" as ScrollBehavior),
    block: "start",
  });
}

export function renderRoute(
  route: HTMLElement | null,
  activeStep: number,
): void {
  if (!route) return;
  route.hidden = false;
  const items = Array.from(
    route.querySelectorAll<HTMLElement>("[data-route-step]"),
  );
  for (const [index, item] of items.entries()) {
    item.classList.toggle("past", index <= activeStep);
    item.classList.toggle("now", index === activeStep);
  }
}

export function sailTo(step: number, code: string): void {
  const safeStep = Math.max(0, Math.min(TICKET_STEPS.length - 1, step));
  const boat = document.querySelector<HTMLElement>("#boat");
  const boatCode = document.querySelector<HTMLElement>("#boatCode");
  const stops = Array.from(
    document.querySelectorAll<HTMLElement>("#stops > li"),
  );
  const buoys = Array.from(
    document.querySelectorAll<HTMLElement>("#buoys > .buoy"),
  );
  const peek = document.querySelector<HTMLElement>("#peek");

  if (boat) boat.style.left = `${12.5 + safeStep * 25}%`;
  if (boatCode) boatCode.textContent = `#${displayBoatCode(code)}`;

  for (const [index, stop] of stops.entries()) {
    if (index === safeStep) stop.setAttribute("aria-current", "step");
    else stop.removeAttribute("aria-current");
  }

  for (const [index, buoy] of buoys.entries()) {
    buoy.classList.toggle("past", index <= safeStep);
  }

  if (peek) {
    const current = TICKET_STEPS[safeStep];
    peek.textContent = `Tiket #${code}: ${current.label}. ${current.description}`;
  }
}

export function launchPaperPlane(from: DOMRect, code: string): void {
  const boat = document.querySelector<HTMLElement>("#boat");
  const calm = prefersReducedMotion();

  if (boat && !calm) boat.style.transition = "none";
  sailTo(0, code);
  scrollToChart();

  if (calm || !boat) return;

  // Force the browser to commit the first-stop position before hiding the boat.
  void boat.offsetWidth;
  boat.style.transition = "";
  boat.style.visibility = "hidden";

  const destination = boat.getBoundingClientRect();
  const plane = document.createElement("div");
  plane.className = "fly";
  plane.setAttribute("aria-hidden", "true");
  plane.innerHTML =
    '<svg width="56" height="56" viewBox="0 0 24 24" fill="#fff" stroke="#0B1B3B" stroke-width="1.4" stroke-linejoin="round"><path d="M22 2 2 9l9 4 4 9zM11 13 22 2"/></svg>';
  document.body.append(plane);

  const startX = from.left + from.width / 2 - 28;
  const startY = Math.min(from.top, window.innerHeight - 80);
  const endX = destination.left + destination.width / 2 - 28;
  const endY = destination.top + 20;

  const flight = plane.animate(
    [
      {
        transform: `translate(${startX}px, ${startY}px) scale(.7)`,
        opacity: 1,
      },
      {
        transform: `translate(${(startX + endX) / 2 + 70}px, ${Math.max(
          Math.min(startY, endY) - 110,
          70,
        )}px) rotate(-35deg) scale(1.4)`,
        offset: 0.45,
      },
      {
        transform: `translate(${endX}px, ${endY}px) rotate(70deg) scale(.5)`,
        opacity: 0.9,
      },
    ],
    { duration: 1200, easing: "ease-in-out" },
  );

  flight.addEventListener(
    "finish",
    () => {
      plane.remove();
      boat.style.visibility = "";
      boat.animate(
        [
          { scale: "0" },
          { scale: "1.3", offset: 0.65 },
          { scale: "1" },
        ],
        { duration: 500, easing: "cubic-bezier(.3, 1.6, .5, 1)" },
      );
    },
    { once: true },
  );
}
