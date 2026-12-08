// Shared look for every dropdown on the site (Select and ProgrammePicker), so they match.

export const LIST_CLASS =
  "absolute left-0 z-30 mt-1 max-h-72 min-w-full overflow-y-auto rounded-xl border border-line bg-surface py-1 shadow-lg";

export const GROUP_CLASS =
  "sticky top-0 bg-surface px-3 pb-1 pt-2.5 text-[11px] font-medium uppercase tracking-wider text-muted";

export function optionClass(active: boolean, muted = false, nowrap = false) {
  return `flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm ${nowrap ? "whitespace-nowrap" : ""} ${
    active ? "bg-surface-2" : ""
  } ${muted ? "text-muted" : "text-ink"}`;
}

export function Chevron({ open = false }: { open?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      className={`pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted transition-transform ${
        open ? "rotate-180" : ""
      }`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 6l4 4 4-4" />
    </svg>
  );
}

export function Tick() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-brand" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3.5 8.5l3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
