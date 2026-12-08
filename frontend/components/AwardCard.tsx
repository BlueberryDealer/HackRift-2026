"use client";

import Link from "next/link";
import { useState } from "react";
import type { AwardRecord, MatchResult } from "@/lib/types";
import { formatAmount, institutionLabel } from "@/lib/format";
import { cardReasons, plainMissing, plainReason } from "@/lib/plain";
import { BondBadge, DeadlineBadge, StatusChip, TypeBadge } from "./Badges";
import { AdvisorPanel, AgentLabel, FIT_TEXT } from "./AgentPanels";

/** A compact result card: name and amount, one row of chips, one line from the Advisor.
 *  "Why it fits" opens the full reasoning, so the card itself never repeats it. */
export function AwardCard({
  award,
  result,
  rank,
  hideUnknownDeadline = false,
}: {
  award: AwardRecord;
  result: MatchResult;
  rank?: number;
  hideUnknownDeadline?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const fails = result.reasons.filter((r) => r.startsWith("✗"));
  const meets = cardReasons(result.reasons, result.rank_factors);
  const checks = result.status === "does_not_meet" ? [] : result.missing.map(plainMissing);
  return (
    <article className="rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-sm space-y-2.5">
      <div className="flex items-start gap-3">
        {rank != null && (
          <span className="shrink-0 grid place-items-center size-7 rounded-full bg-accent text-ink font-medium text-sm font-mono">
            {rank}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="font-serif text-lg font-semibold leading-snug">
            <Link href={`/awards/${encodeURIComponent(award.id)}`} className="hover:underline">
              {award.name}
            </Link>
          </h3>
          <p className="text-sm text-muted truncate">
            {institutionLabel(award)}
            {award.provider ? ` · ${award.provider}` : ""}
          </p>
        </div>
        <p className="hidden sm:block shrink-0 text-right font-semibold leading-snug">{formatAmount(award)}</p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="sm:hidden mr-1 text-sm font-semibold">{formatAmount(award)}</span>
        <StatusChip status={result.status} />
        <TypeBadge award={award} />
        <BondBadge award={award} />
        <DeadlineBadge award={award} hideUnknown={hideUnknownDeadline} />
      </div>

      {/* One line from the Advisor: Claude's reason when the AI step ran, else the checks you passed. */}
      {result.status !== "does_not_meet" &&
        (result.ai ? (
          <p className="text-sm line-clamp-2" title={result.ai.reason}>
            <AgentLabel name="Scholaria Advisor" ai />
            <span className="ml-2 font-medium">{FIT_TEXT[result.ai.fit]}:</span> {result.ai.reason}
          </p>
        ) : (
          meets.length > 0 && (
            <p className="text-sm text-muted line-clamp-2">
              <AgentLabel name="Scholaria Advisor" ai={false} />
              <span className="ml-2">Matches {meets.slice(0, 3).join(", ")}</span>
            </p>
          )
        ))}

      {result.status === "does_not_meet" && fails.length > 0 && (
        <p className="text-sm text-no">{fails.map(plainReason).join(" · ")}</p>
      )}
      {checks.length > 0 && (
        <p className="text-sm text-info truncate" title={checks.join(" · ")}>
          <span className="font-medium">Check first:</span> {checks[0]}
          {checks.length > 1 && <span className="text-muted"> (+{checks.length - 1} more)</span>}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
        <Link
          href={`/awards/${encodeURIComponent(award.id)}`}
          className="rounded-lg bg-brand text-brand-ink px-3 py-1.5 font-medium transition hover:-translate-y-px"
        >
          How to apply
        </Link>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="rounded-lg bg-surface-2 px-3 py-1.5 font-medium hover:bg-line"
        >
          {open ? "Hide details" : "Why it fits"}
        </button>
        <a href={award.source_url} target="_blank" rel="noreferrer" className="text-muted hover:underline ml-auto">
          Official page ↗
        </a>
      </div>
      {open && <AdvisorPanel award={award} result={result} checks={checks} />}
    </article>
  );
}
