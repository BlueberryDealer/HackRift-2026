"use client";

import Link from "next/link";
import { useState } from "react";
import type { AwardRecord, MatchResult } from "@/lib/types";
import { formatAmount, institutionLabel } from "@/lib/format";
import { BondBadge, DeadlineBadge, StatusChip, TypeBadge } from "./Badges";
import { AdvisorPanel } from "./AgentPanels";

const FIT_TEXT = { strong: "Strong fit", good: "Good fit", possible: "Possible fit", weak: "Weak fit" } as const;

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
  // The two rules that lifted it most, shown on the card itself; the full list is under "Why this?".
  const lifts = (result.rank_factors ?? [])
    .filter((f) => f.points > 0)
    .sort((x, y) => y.points - x.points)
    .slice(0, 2);
  return (
    <article className="rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap sm:flex-nowrap items-start gap-x-3 gap-y-1">
        {rank != null && (
          <span className="shrink-0 grid place-items-center size-8 rounded-full bg-accent text-ink font-medium text-sm font-mono">
            {rank}
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip status={result.status} />
            <TypeBadge award={award} />
          </div>
          <h3 className="font-serif text-lg font-semibold leading-snug">
            <Link href={`/awards/${award.id}`} className="hover:underline">
              {award.name}
            </Link>
          </h3>
          <p className="text-sm text-muted">
            {institutionLabel(award)}
            {award.provider ? ` · ${award.provider}` : ""}
          </p>
        </div>
        <div className={`w-full sm:w-auto sm:text-right sm:shrink-0 ${rank != null ? "pl-11 sm:pl-0" : ""}`}>
          <p className="font-semibold">{formatAmount(award)}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <DeadlineBadge award={award} hideUnknown={hideUnknownDeadline} />
        <BondBadge award={award} />
      </div>

      {lifts.length > 0 && result.status !== "does_not_meet" && (
        <p className="text-sm text-muted">
          <span className="font-medium text-ink">Ranked up for:</span> {lifts.map((f) => f.label).join(" · ")}
        </p>
      )}

      {result.ai && (
        <div className="rounded-xl bg-surface-2/60 p-3 text-sm space-y-1">
          <p>
            <span className="font-medium">✦ {FIT_TEXT[result.ai.fit]}:</span> {result.ai.reason}
          </p>
          {result.ai.watch_out && <p className="text-muted">Watch out: {result.ai.watch_out}</p>}
          {result.ai.demoted && (
            <p className="text-info">Moved to &quot;needs more info&quot;: the source states a rule our checks didn&apos;t cover.</p>
          )}
        </div>
      )}

      {result.status === "does_not_meet" && fails.length > 0 && (
        <p className="text-sm text-no">{fails.map((f) => f.slice(2)).join(" · ")}</p>
      )}
      {result.status !== "does_not_meet" && result.missing.length > 0 && (
        <div className="text-sm">
          <p className="font-medium text-info">To confirm:</p>
          <ul className="list-disc pl-5 text-muted">
            {result.missing.slice(0, 3).map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="rounded-lg bg-surface-2 px-3 py-1.5 font-medium hover:bg-line"
        >
          {open ? "Hide" : "Why this?"}
        </button>
        <Link href={`/awards/${award.id}`} className="font-medium text-brand hover:underline">
          Details & how to apply →
        </Link>
        <a href={award.source_url} target="_blank" rel="noreferrer" className="text-muted hover:underline ml-auto">
          Official page ↗
        </a>
      </div>
      {open && <AdvisorPanel award={award} result={result} />}
    </article>
  );
}
