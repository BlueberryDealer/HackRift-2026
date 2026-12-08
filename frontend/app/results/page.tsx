"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AwardCard } from "@/components/AwardCard";
import { api, coachStore, picksStore, profileStore } from "@/lib/api";
import { PrintPlan } from "@/components/PrintPlan";
import { StackingNote } from "@/components/StackingNote";
import { yearlyAmount } from "@/lib/ranking";
import { RESULT_TABS, tabOf, type AwardRecord, type CoachPlan, type MatchResponse, type MatchResult, type ResultTab, type StudentProfile } from "@/lib/types";

type AiState = "loading" | "done" | "off";

export default function ResultsPage() {
  const [profile, setProfile] = useState<StudentProfile | null | undefined>(undefined);
  const [data, setData] = useState<MatchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiState, setAiState] = useState<AiState>("loading");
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
        // The Coach's plans for the top picks, for the award pages.
        const plans: Record<string, CoachPlan> = {};
        for (const r of d.ai?.used ? d.results : []) if (r.ai?.coach) plans[r.award_id] = r.ai.coach;
        if (Object.keys(plans).length) coachStore.save(plans);
        else coachStore.clear();
      })
      .catch(() => !cancelled && setAiState("off"));
    return () => {
      cancelled = true;
    };
  }, []);

  // Remember the top picks of both tabs for the Stacking Advisor on each award page.
  useEffect(() => {
    if (!data) return;
    const picks = RESULT_TABS.flatMap((t) =>
      data.results.filter((r) => tabOf(data.awards[r.award_id].type) === t.key).slice(0, 5),
    ).map((r) => data.awards[r.award_id]);
    picksStore.save(picks.map(({ id, name, type, stacking }) => ({ id, name, type, stacking })));
  }, [data]);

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
  if (!data || !profile) return <Shell><p className="text-muted">Finding awards that match your answers…</p></Shell>;

  // /match returns only awards that aren't "does not meet", every likely-meets ranked first.
  // Each tab keeps that order (and the AI's order within a status) for its own award types.
  const byTab = Object.fromEntries(
    RESULT_TABS.map((t) => [t.key, data.results.filter((r) => tabOf(data.awards[r.award_id].type) === t.key)]),
  ) as Record<ResultTab, MatchResult[]>;
  const shown = byTab[tab];
  const top = shown.slice(0, 5);
  const rest = shown.slice(5);
  const tabLabel = RESULT_TABS.find((t) => t.key === tab)!.label.toLowerCase();
  const { hidden, hidden_by_field } = data.counts;
  const skippedQuestions = Object.entries(hidden_by_field ?? {})
    .sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0))
    .map(([f]) => SKIPPED_LABELS[f] ?? f);
  const skippedText =
    skippedQuestions.length > 1
      ? `${skippedQuestions.slice(0, -1).join(", ")} and ${skippedQuestions.at(-1)}`
      : (skippedQuestions[0] ?? "a few optional questions");
  const likelyAll = data.results.filter((r) => r.status === "likely_meets");
  // The most any single likely award pays a year. Not a total: most awards can't be held together.
  const bestYearly = Math.max(0, ...likelyAll.map((r) => yearlyAmount(data.awards[r.award_id]) ?? 0));
  const when = applyWindow(profile.university);

  const { likely: likelyHere, biggest } = biggestAward(shown, data.awards);

  return (
    <>
    <PrintPlan data={data} profile={profile} />
    <Shell print>
      <SummaryStrip
        profile={profile}
        data={data}
        likely={likelyAll.length}
        possible={data.results.length - likelyAll.length}
        bestYearly={bestYearly}
        when={when}
      />

      {hidden > 0 && (
        <p className="text-sm text-muted">
          {hidden} more award{hidden === 1 ? " depends" : "s depend"} on questions you skipped ({skippedText}).{" "}
          <Link href="/check" className="text-brand hover:underline">Answer them</Link> to see if you qualify.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0 space-y-5">
          <div role="tablist" aria-label="Award type" className="flex w-full sm:w-fit rounded-full bg-surface-2 p-1">
            {RESULT_TABS.map((t) => {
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
                  className={`flex-1 sm:flex-none rounded-full px-4 py-2 text-sm whitespace-nowrap transition ${
                    on ? "bg-surface font-semibold shadow-sm" : "text-muted hover:text-ink"
                  }`}
                >
                  {t.label}
                  <span className={`ml-1.5 font-mono text-xs ${on ? "text-ink" : "text-muted"}`}>{byTab[t.key].length}</span>
                </button>
              );
            })}
          </div>

          <section id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="space-y-4">
            {top.length > 0 && (
              <div className="space-y-1">
                <h2 className="font-serif text-2xl font-semibold">
                  Your top {top.length} {tabLabel}
                </h2>
                <AiStatus state={aiState} />
              </div>
            )}
            {top.length === 0 && (
              <p className="text-muted">
                No {tabLabel} match your answers yet.{" "}
                <Link href="/check" className="text-brand hover:underline">Add more details</Link> to check more awards.
              </p>
            )}
            {top.map((r, i) => (
              <AwardCard key={r.award_id} award={data.awards[r.award_id]} result={r} rank={i + 1} hideUnknownDeadline />
            ))}
          </section>

          {rest.length > 0 && <MoreAwards key={tab} rows={rest} awards={data.awards} label={tabLabel} />}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20">
          <StackingNote awards={top.map((r) => data.awards[r.award_id])} />
          <section className="hidden lg:block rounded-2xl border border-line bg-surface p-5 space-y-2 text-sm">
            <h2 className="font-serif text-lg font-semibold">When to apply</h2>
            <p className="text-muted">{when.detail}</p>
          </section>
        </aside>
      </div>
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

type ApplyWindow = { short: string; detail: string };

// What each university publishes about its application window (from the award pages and FAS brochures).
const APPLY_WINDOWS: Partial<Record<string, ApplyWindow>> = {
  SIT: {
    short: "SIT opens one financial aid window a year (last: 1 Jul to 31 Aug 2026).",
    detail:
      "SIT runs one financial aid window a year; the last one was 1 Jul to 31 Aug 2026. Most SIT awards don't publish their own deadline, so watch SIT's financial aid page for the next window.",
  },
};

function applyWindow(university: string | null): ApplyWindow {
  return (
    (university && APPLY_WINDOWS[university]) || {
      short: "Most awards don't publish a deadline, so check each official page.",
      detail:
        "Most of these awards don't publish a deadline. Check each official page, or ask your university's financial aid office when applications open.",
    }
  );
}

const sgd = (n: number) => `S$${n.toLocaleString("en-SG", { maximumFractionDigits: 0 })}`;

/** One box above the results: who you are, your MOE tier, three numbers, and when to apply. */
function SummaryStrip({
  profile,
  data,
  likely,
  possible,
  bestYearly,
  when,
}: {
  profile: StudentProfile;
  data: MatchResponse;
  likely: number;
  possible: number;
  bestYearly: number;
  when: ApplyWindow;
}) {
  const tier = data.moe_tier ?? null;
  const tierText = tier ? (tier.eligible ? `MOE bursary Tier ${tier.tier}` : "Above MOE bursary tiers") : null;
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="font-semibold">
            {[profile.university, profile.study_year && `Year ${profile.study_year}`].filter(Boolean).join(" · ")}
            {tierText && (
              <>
                {" · "}
                {tier?.source_url ? (
                  <a
                    href={tier.source_url}
                    target="_blank"
                    rel="noreferrer"
                    title={`Government bursary bands, ${tier.academic_year ?? "AY2026"}`}
                    className="whitespace-nowrap underline decoration-dotted underline-offset-4"
                  >
                    {tierText}
                  </a>
                ) : (
                  tierText
                )}
              </>
            )}
          </p>
          <p className="text-sm text-muted">
            {[
              profile.programme,
              profile.citizenship,
              data.pci_monthly_sgd != null ? `${sgd(data.pci_monthly_sgd)} per person a month` : "Income not given",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2 text-sm sm:flex-row sm:items-center sm:gap-4">
          <Link href="/check" className="font-medium text-brand hover:underline">
            Edit profile
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-full border border-line px-3 py-1.5 font-medium whitespace-nowrap hover:bg-surface-2"
          >
            Save as PDF
          </button>
        </div>
      </div>
      <dl className={`grid gap-2 sm:gap-3 ${bestYearly > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
        <Stat value={String(likely)} label="Likely eligible" />
        <Stat value={String(possible)} label="Possible matches" />
        {bestYearly > 0 && <Stat value={sgd(bestYearly)} label="Highest award, per year" />}
      </dl>
      <p className="text-sm lg:hidden">
        <span className="font-medium">When to apply: </span>
        <span className="text-muted">{when.short}</span>
      </p>
    </section>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col rounded-xl bg-surface-2/60 px-3 py-2.5">
      <dt className="order-2 text-xs text-muted leading-snug">{label}</dt>
      <dd className="order-1 font-serif text-lg sm:text-2xl font-semibold leading-tight">{value}</dd>
    </div>
  );
}

function AiStatus({ state }: { state: AiState }) {
  if (state === "loading")
    return (
      <p className="text-sm text-muted flex items-center gap-2" role="status">
        <span aria-hidden className="inline-block size-2 rounded-full bg-accent animate-pulse" />
        Personalising your top picks…
      </p>
    );
  if (state === "off") return null;
  return (
    <p className="text-xs text-muted" role="status">
      Notes marked AI are written from each award&apos;s official page and can be wrong, so check the official page before
      you apply.
    </p>
  );
}

function Shell({ children, print = false }: { children: React.ReactNode; print?: boolean }) {
  // `print`: this page has a print-only plan (PrintPlan), so the screen version is hidden when printing.
  return <div className={`mx-auto max-w-6xl px-4 py-8 space-y-6 ${print ? "print:hidden" : ""}`}>{children}</div>;
}

const PAGE = 10;

/** The awards after the top 5: split by status, searchable, shown ten at a time. */
function MoreAwards({
  rows,
  awards,
  label,
}: {
  rows: MatchResult[];
  awards: Record<string, AwardRecord>;
  label: string;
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
            {likely > 0 && `${likely} more you're likely eligible for`}
            {likely > 0 && needs > 0 && ", and "}
            {needs > 0 && `${needs} ${likely > 0 ? "" : "more "}possible match${needs === 1 ? "" : "es"}`}, best matches first.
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
                  {s === "likely_meets" ? "Likely eligible" : "Possible match"} ({counts[s]})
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
              placeholder="Search by name or provider"
              aria-label={`Search more ${label}`}
              className="field sm:ml-auto sm:max-w-xs"
            />
          </div>

          {visible.length === 0 && <p className="text-sm text-muted">No awards match &ldquo;{query}&rdquo;.</p>}
          {visible.map((r) => (
            <AwardCard key={r.award_id} award={awards[r.award_id]} result={r} hideUnknownDeadline />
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
