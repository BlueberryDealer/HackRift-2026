import type { AwardRecord, MatchStatus } from "@/lib/types";
import { deadlineState, STATUS_TEXT } from "@/lib/format";

const base = "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap";

export function StatusChip({ status }: { status: MatchStatus }) {
  const cls = {
    likely_meets: "bg-ok-bg text-ok",
    needs_info: "bg-info-bg text-info",
    does_not_meet: "bg-no-bg text-no",
  }[status];
  const icon = { likely_meets: "✓", needs_info: "?", does_not_meet: "✗" }[status];
  return (
    <span className={`${base} ${cls}`}>
      <span aria-hidden>{icon}</span>
      {STATUS_TEXT[status]}
    </span>
  );
}

/** `hideUnknown`: the results page already says once, at the top, that most deadlines aren't published. */
export function DeadlineBadge({ award, hideUnknown = false }: { award: AwardRecord; hideUnknown?: boolean }) {
  const d = deadlineState(award);
  if (hideUnknown && d.state === "unknown")
    return d.stale ? <span className={`${base} bg-info-bg text-info`}>⚠ Dates may be outdated</span> : null;
  const cls =
    d.state === "open" ? "bg-ok-bg text-ok" : d.state === "closed" ? "bg-no-bg text-no" : "bg-surface-2 text-muted";
  return (
    <span className="inline-flex flex-wrap gap-1">
      <span className={`${base} ${cls}`}>{d.label}</span>
      {d.stale && <span className={`${base} bg-info-bg text-info`}>⚠ Dates may be outdated</span>}
    </span>
  );
}

export function BondBadge({ award }: { award: AwardRecord }) {
  if (award.bond_years == null) return <span className={`${base} bg-surface-2 text-muted`}>Bond not stated</span>;
  if (award.bond_years === 0) return <span className={`${base} bg-surface-2 text-ink`}>No bond</span>;
  return (
    <span className={`${base} bg-info-bg text-info`}>
      ⚠ {award.bond_years}-year bond
    </span>
  );
}

export function TypeBadge({ award }: { award: AwardRecord }) {
  return <span className={`${base} bg-surface-2 text-muted capitalize`}>{award.type}</span>;
}

export function ReviewBadge({ award }: { award: AwardRecord }) {
  return award.review_status === "approved" ? (
    <span className={`${base} bg-ok-bg text-ok`}>Checked by team</span>
  ) : (
    <span className={`${base} bg-surface-2 text-muted`}>Not yet checked by team</span>
  );
}
