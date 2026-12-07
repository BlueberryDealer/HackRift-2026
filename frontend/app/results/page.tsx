"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AwardCard } from "@/components/AwardCard";
import { api, profileStore } from "@/lib/api";
import { RESULT_TABS, tabOf, type MatchResponse, type MatchResult, type ResultTab, type StudentProfile } from "@/lib/types";

type AiState = "loading" | "done" | "off";

export default function ResultsPage() {
  const [profile, setProfile] = useState<StudentProfile | null | undefined>(undefined);
  const [data, setData] = useState<MatchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiState, setAiState] = useState<AiState>("loading");
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [tab, setTab] = useState<ResultTab>("bursaries_grants");

  // Two steps: the rules-only ranking shows at once, then the AI rerank (one Claude call on the
  // backend, a few seconds) replaces it with Claude's order and a reason per pick.
  useEffect(() => {
    const p = profileStore.load();
    setProfile(p);
    if (!p) return;
    let cancelled = false;
    api
      .match(p, { ai: false })
      .then((d) => {
        if (cancelled) return;
        setData((cur) => cur ?? d);
        if (d.engine !== "backend") setAiState("off"); // mock matcher: no AI step
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    api
      .match(p, { ai: true })
      .then((d) => {
        if (cancelled) return;
        if (d.ai?.used) setData(d);
        else setData((cur) => cur ?? d);
        setAiState(d.ai?.used ? "done" : "off");
        if (d.ai && !d.ai.used) setAiNote(d.ai.note ?? null);
      })
      .catch(() => !cancelled && setAiState("off"));
    return () => {
      cancelled = true;
    };
  }, []);

  if (profile === null) {
    return (
      <Shell>
        <p>
          No answers yet. <Link href="/check" className="text-brand underline">Start here</Link>.
        </p>
      </Shell>
    );
  }
  if (error) return <Shell><p className="text-no">Couldn&apos;t load results: {error}</p></Shell>;
  if (!data || !profile) return <Shell><p className="text-muted">Checking every award against your answers…</p></Shell>;

  // /match returns only awards that aren't "does not meet", every likely-meets ranked first.
  // Each tab keeps that order (and the AI's order within a status) for its own award types.
  const byTab = Object.fromEntries(
    RESULT_TABS.map((t) => [t.key, data.results.filter((r) => tabOf(data.awards[r.award_id].type) === t.key)]),
  ) as Record<ResultTab, MatchResult[]>;
  const shown = byTab[tab];
  const top = shown.slice(0, 5);
  const moreNeedsInfo = shown.slice(5);
  const tabLabel = RESULT_TABS.find((t) => t.key === tab)!.label.toLowerCase();
  const { checked, likely_meets, needs_info, does_not_meet, hidden, hidden_by_field } = data.counts;
  const skippedQuestions = Object.entries(hidden_by_field ?? {})
    .sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0))
    .map(([f, n]) => `${SKIPPED_LABELS[f] ?? f} (${n})`)
    .join(", ");

  return (
    <Shell>
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="text-sm space-y-0.5">
          <p className="font-medium">
            {[profile.university, profile.study_year && `Year ${profile.study_year}`, profile.citizenship, profile.enrolment_status]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="text-muted">
            {profile.programme ?? "Programme not given"} · PCI{" "}
            {data.pci_monthly_sgd != null ? `S$${data.pci_monthly_sgd.toLocaleString("en-SG", { maximumFractionDigits: 0 })}/month` : "unknown"}
          </p>
        </div>
        <Link href="/check" className="text-sm font-medium text-brand hover:underline shrink-0">
          ← Edit answers
        </Link>
      </div>

      <MoeTierLine tier={data.moe_tier ?? null} />

      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span><strong className="text-ok">{likely_meets}</strong> likely meet</span>
        <span><strong className="text-info">{needs_info}</strong> need more info</span>
        <span><strong className="text-no">{does_not_meet}</strong> don&apos;t meet</span>
        <span className="text-muted">of {checked} awards checked</span>
      </div>

      {hidden > 0 && (
        <p className="text-sm text-muted">
          {hidden} award{hidden === 1 ? " is" : "s are"} hidden because you skipped optional questions: {skippedQuestions}.{" "}
          <Link href="/check" className="text-brand hover:underline">Answer them</Link> to see if they fit.
        </p>
      )}

      <AiStatus state={aiState} data={data} note={aiNote} />

      <div role="tablist" aria-label="Award type" className="flex gap-2 border-b border-line">
        {RESULT_TABS.map((t) => {
          const rows = byTab[t.key];
          const likely = rows.filter((r) => r.status === "likely_meets").length;
          const on = tab === t.key;
          return (
            <button
              key={t.key}
              id={`tab-${t.key}`}
              role="tab"
              type="button"
              aria-selected={on}
              aria-controls="tab-panel"
              onClick={() => setTab(t.key)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm text-left ${
                on ? "border-ink font-semibold" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {t.label}
              <span className="block text-xs font-normal text-muted">
                {likely} likely · {rows.length - likely} need info
              </span>
            </button>
          );
        })}
      </div>

      <section id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="space-y-4">
        <h2 className="font-serif text-2xl font-semibold">
          Your top {top.length} {tabLabel}
        </h2>
        {top.length === 0 && <p className="text-muted">No {tabLabel} matched. Try filling in more details.</p>}
        {top.map((r, i) => (
          <AwardCard key={r.award_id} award={data.awards[r.award_id]} result={r} rank={i + 1} />
        ))}
      </section>

      {moreNeedsInfo.length > 0 && (
        <details key={tab} className="space-y-4">
          <summary className="cursor-pointer font-semibold">More {tabLabel} that might fit ({moreNeedsInfo.length})</summary>
          <div className="space-y-4 mt-4">
            {moreNeedsInfo.map((r) => (
              <AwardCard key={r.award_id} award={data.awards[r.award_id]} result={r} />
            ))}
          </div>
        </details>
      )}

      {data.engine === "mock" && (
        <p className="text-xs text-muted">Results from the draft matcher. Ranking: every likely match first, then needs more info; within each, yearly amount, bond and deadline.</p>
      )}
      <p className="text-xs text-muted">
        Eligibility is decided by fixed rules from each award&apos;s official page. The AI only reorders awards within the same
        status and explains them; it can move an award to &quot;needs more info&quot; when it quotes a rule from the source, but never the other way.
        The provider makes the final decision.
      </p>
    </Shell>
  );
}

const SKIPPED_LABELS: Record<string, string> = {
  gender: "gender",
  nationality: "nationality",
  race: "race",
  first_degree: "first degree",
  housing_type: "housing type",
  course_cluster: "course cluster",
  gpa: "GPA",
};

const sgd = (n: number) => `S$${n.toLocaleString("en-SG", { maximumFractionDigits: 0 })}`;

/** "Your PCI of S$1,575 is Tier 3" for MOE government bursaries, with the source. */
function MoeTierLine({ tier }: { tier: MatchResponse["moe_tier"] }) {
  if (!tier) return null;
  const measure =
    tier.basis === "ghi" && tier.ghi_monthly_sgd != null
      ? `gross household income of ${sgd(tier.ghi_monthly_sgd)}/month`
      : tier.pci_monthly_sgd != null
        ? `PCI of ${sgd(tier.pci_monthly_sgd)}`
        : "household income";
  return (
    <p className="text-sm">
      {tier.eligible ? (
        <>
          Your {measure} is <strong>Tier {tier.tier}</strong> for government bursaries
        </>
      ) : (
        <>Your household income is above the government bursary tiers (PCI over S$3,000 and income over S$12,000)</>
      )}{" "}
      <span className="text-muted">
        (MOE, {tier.academic_year ?? "AY2026"}
        {tier.source_url && (
          <>
            ,{" "}
            <a href={tier.source_url} target="_blank" rel="noreferrer" className="underline">
              source
            </a>
          </>
        )}
        ). Need-based awards that don&apos;t state an income limit are checked against these tiers.
      </span>
    </p>
  );
}

function AiStatus({ state, data, note }: { state: AiState; data: MatchResponse; note: string | null }) {
  if (state === "loading")
    return (
      <p className="text-sm text-muted flex items-center gap-2" role="status">
        <span aria-hidden className="inline-block size-2 rounded-full bg-accent animate-pulse" />
        AI advisor is reading your top matches against their criteria…
      </p>
    );
  if (state === "off")
    return note ? <p className="text-xs text-muted">AI advisor not used: {note}.</p> : null;
  const ai = data.ai;
  if (!ai?.used) return null;
  return (
    <div className="text-sm text-muted space-y-1" role="status">
      <p>
        ✦ Ranked by the AI advisor ({ai.shortlist_size} best matches across both tabs reviewed{ai.cached ? ", cached" : ""})
        {ai.demoted ? `. ${ai.demoted} moved to “needs more info” because the source states a rule we hadn't checked.` : "."}
        {ai.guardrail === "checked" && " Explanations safety-checked by Jev."}
      </p>
      {ai.note && <p className="text-xs">Note: {ai.note}.</p>}
      {ai.disclaimer && <p className="text-xs text-info">⚠ {ai.disclaimer}</p>}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">{children}</div>;
}
