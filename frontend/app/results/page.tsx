"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AwardCard } from "@/components/AwardCard";
import { PrintPlan } from "@/components/PrintPlan";
import { biggestAward, formatAmount } from "@/lib/format";
import { api, profileStore } from "@/lib/api";
import { RESULT_TABS, tabOf, type AwardRecord, type MatchResponse, type MatchResult, type ResultTab, type StudentProfile } from "@/lib/types";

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
  const rest = shown.slice(5);
  // Most awards don't publish a deadline: say so once, above the list, instead of on every card.
  const noDeadline = top.filter((r) => !data.awards[r.award_id].application_deadline).length >= 3;
  const tabLabel = RESULT_TABS.find((t) => t.key === tab)!.label.toLowerCase();
  const { hidden, hidden_by_field } = data.counts;
  const skippedQuestions = Object.entries(hidden_by_field ?? {})
    .sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0))
    .map(([f, n]) => `${SKIPPED_LABELS[f] ?? f} (${n})`)
    .join(", ");

  const { likely: likelyHere, biggest } = biggestAward(shown, data.awards);

  return (
    <>
    <PrintPlan data={data} profile={profile} />
    <Shell print>
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="text-sm space-y-0.5">
          <p className="font-medium">
            {[profile.university, profile.study_year && `Year ${profile.study_year}`, profile.citizenship, profile.enrolment_status]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="text-muted line-clamp-2 sm:line-clamp-none">
            {profile.programme ?? "Programme not given"} · PCI{" "}
            {data.pci_monthly_sgd != null ? `S$${data.pci_monthly_sgd.toLocaleString("en-SG", { maximumFractionDigits: 0 })}/month` : "unknown"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-4 text-sm">
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-full border border-line px-3 py-1.5 font-medium hover:bg-surface-2"
          >
            Save my plan (PDF)
          </button>
          <Link href="/check" className="font-medium text-brand hover:underline">
            ← Edit answers
          </Link>
        </div>
      </div>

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
        {likelyHere > 0 && (
          <p className="text-sm">
            You likely qualify for <strong>{likelyHere}</strong> {tabLabel}.
            {biggest && (
              <>
                {" "}Of those that publish an amount, the biggest pays <strong>{formatAmount(biggest)}</strong> (
                {biggest.name}).
              </>
            )}{" "}
            <span className="text-muted">Some awards can&apos;t be combined, so check each one&apos;s terms.</span>
          </p>
        )}
        {top.length === 0 && <p className="text-muted">No {tabLabel} matched. Try filling in more details.</p>}
        {top.map((r, i) => (
          <AwardCard key={r.award_id} award={data.awards[r.award_id]} result={r} rank={i + 1} hideUnknownDeadline={noDeadline} />
        ))}
      </section>

      <section aria-label="Before you apply" className="space-y-3 rounded-2xl border border-line p-4 sm:p-5">
        <h2 className="font-semibold">Before you apply</h2>
        <MoeTierLine tier={data.moe_tier ?? null} />

        {hidden > 0 && (
          <p className="text-sm text-muted">
            {hidden} award{hidden === 1 ? " is" : "s are"} hidden because you skipped optional questions: {skippedQuestions}.{" "}
            <Link href="/check" className="text-brand hover:underline">Answer them</Link> to see if they fit.
          </p>
        )}

        {noDeadline && <WhenToApply university={profile.university} />}
      </section>

      {rest.length > 0 && <MoreAwards key={tab} rows={rest} awards={data.awards} label={tabLabel} hideUnknownDeadline={noDeadline} />}

      <p className="text-xs text-muted">
        Eligibility and ranking come from fixed rules applied to each award&apos;s official page: every likely match first,
        then points for fit, amount, bond and deadline (open &quot;Why this?&quot; on any award to see them). The AI only
        writes explanations. It can move an award to &quot;needs more info&quot; when it quotes a rule from the source, but
        never the other way. The provider makes the final decision.
      </p>
    </Shell>
    </>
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

// What each university publishes about its application window (from the award pages and FAS brochures).
const APPLY_WINDOWS: Partial<Record<string, string>> = {
  SIT: "SIT runs one financial aid window a year; the last one was 1 Jul to 31 Aug 2026. Most SIT awards don't publish their own deadline, so watch SIT's financial aid page for the next window.",
};

function WhenToApply({ university }: { university: string | null }) {
  const text =
    (university && APPLY_WINDOWS[university]) ??
    "Most of these awards don't publish a deadline. Check each official page, or ask your university's financial aid office when applications open.";
  return (
    <p className="rounded-xl border border-line bg-surface-2/60 p-3 text-sm">
      <span className="font-medium">When to apply: </span>
      {text}
    </p>
  );
}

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
        AI advisor is writing explanations for your top matches…
      </p>
    );
  if (state === "off")
    return note ? <p className="text-xs text-muted">AI advisor not used: {note}.</p> : null;
  const ai = data.ai;
  if (!ai?.used) return null;
  return (
    <div className="text-sm text-muted space-y-1" role="status">
      <p>
        ✦ Explanations by the AI advisor for your top {ai.shortlist_size} matches{ai.cached ? " (cached)" : ""}
        {ai.demoted ? `. ${ai.demoted} moved to “needs more info” because the source states a rule we hadn't checked.` : "."}
        {ai.guardrail === "checked" && " Explanations safety-checked by Jev."}
      </p>
      {ai.note && <p className="text-xs">Note: {ai.note}.</p>}
      {ai.disclaimer && <p className="text-xs text-info">⚠ {ai.disclaimer}</p>}
    </div>
  );
}

function Shell({ children, print = false }: { children: React.ReactNode; print?: boolean }) {
  // `print`: this page has a print-only plan (PrintPlan), so the screen version is hidden when printing.
  return <div className={`mx-auto max-w-3xl px-4 py-8 space-y-6 ${print ? "print:hidden" : ""}`}>{children}</div>;
}

const PAGE = 10;

/** The awards after the top 5: split by status, searchable, shown ten at a time. */
function MoreAwards({
  rows,
  awards,
  label,
  hideUnknownDeadline,
}: {
  rows: MatchResult[];
  awards: Record<string, AwardRecord>;
  label: string;
  hideUnknownDeadline: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"likely_meets" | "needs_info">(
    rows.some((r) => r.status === "likely_meets") ? "likely_meets" : "needs_info",
  );
  const [limit, setLimit] = useState(PAGE);
  const likely = rows.filter((r) => r.status === "likely_meets").length;
  const needs = rows.length - likely;
  const q = query.trim().toLowerCase();
  const matching = useMemo(
    () =>
      q
        ? rows.filter((r) => {
            const a = awards[r.award_id];
            return `${a.name} ${a.provider ?? ""} ${a.institution}`.toLowerCase().includes(q);
          })
        : rows,
    [rows, awards, q],
  );
  const counts = {
    likely_meets: matching.filter((r) => r.status === "likely_meets").length,
    needs_info: matching.filter((r) => r.status === "needs_info").length,
  };
  // A search with no hits under the chosen status shows the other status's hits instead.
  const other = status === "likely_meets" ? "needs_info" : "likely_meets";
  const activeStatus = counts[status] === 0 && counts[other] > 0 ? other : status;
  const filtered = matching.filter((r) => r.status === activeStatus);
  const visible = filtered.slice(0, limit);

  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-3">
        <div className="space-y-1">
          <h2 className="font-serif text-xl font-semibold">Other {label} you could apply for</h2>
          <p className="text-sm text-muted">
            Your top 5 are above. These {rows.length} also passed the checks: {likely} likely meet the criteria and{" "}
            {needs} need you to confirm something first. They&apos;re ranked the same way, so the best ones come first.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="more-awards"
          className="rounded-full border border-line px-4 py-2 text-sm font-medium hover:bg-surface-2"
        >
          {open ? "Hide the list" : `Show all ${rows.length}`}
        </button>
      </div>

      {open && (
        <div id="more-awards" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <div role="group" aria-label="Filter by status" className="flex gap-2">
              {(["likely_meets", "needs_info"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={activeStatus === s}
                  disabled={counts[s] === 0}
                  onClick={() => {
                    setStatus(s);
                    setLimit(PAGE);
                  }}
                  className={`rounded-full border px-3 py-1.5 text-sm whitespace-nowrap disabled:opacity-40 ${
                    activeStatus === s ? "border-ink bg-accent font-medium" : "border-line hover:bg-surface-2"
                  }`}
                >
                  {s === "likely_meets" ? "Likely meets" : "Needs more info"} ({counts[s]})
                </button>
              ))}
            </div>
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(PAGE);
              }}
              placeholder="Search these by name or provider"
              aria-label={`Search more ${label}`}
              className="field sm:ml-auto sm:max-w-xs"
            />
          </div>

          {visible.length === 0 && <p className="text-sm text-muted">No awards match &ldquo;{query}&rdquo;.</p>}
          {visible.map((r) => (
            <AwardCard key={r.award_id} award={awards[r.award_id]} result={r} hideUnknownDeadline={hideUnknownDeadline} />
          ))}

          {filtered.length > limit && (
            <button
              type="button"
              onClick={() => setLimit((n) => n + PAGE)}
              className="w-full rounded-full border border-line py-2.5 text-sm font-medium hover:bg-surface-2"
            >
              Show {Math.min(PAGE, filtered.length - limit)} more of {filtered.length - limit}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
