"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AwardCard } from "@/components/AwardCard";
import { api, profileStore } from "@/lib/api";
import type { MatchResponse, StudentProfile } from "@/lib/types";

export default function ResultsPage() {
  const [profile, setProfile] = useState<StudentProfile | null | undefined>(undefined);
  const [data, setData] = useState<MatchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const p = profileStore.load();
    setProfile(p);
    if (p) api.match(p).then(setData).catch((e: Error) => setError(e.message));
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
  const top = data.results.slice(0, 5);
  const moreNeedsInfo = data.results.slice(5);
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

      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-semibold">Your top {top.length}</h2>
        {top.length === 0 && <p className="text-muted">No awards matched. Try filling in more details.</p>}
        {top.map((r, i) => (
          <AwardCard key={r.award_id} award={data.awards[r.award_id]} result={r} rank={i + 1} />
        ))}
      </section>

      {moreNeedsInfo.length > 0 && (
        <details className="space-y-4">
          <summary className="cursor-pointer font-semibold">More awards that might fit ({moreNeedsInfo.length})</summary>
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

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">{children}</div>;
}
