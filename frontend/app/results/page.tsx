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

  const eligible = data.results.filter((r) => r.status !== "does_not_meet");
  const top = eligible.slice(0, 5);
  const moreNeedsInfo = eligible.slice(5);
  const notMet = data.results.filter((r) => r.status === "does_not_meet");
  const likely = data.results.filter((r) => r.status === "likely_meets").length;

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
        <span><strong className="text-ok">{likely}</strong> likely meet</span>
        <span><strong className="text-info">{eligible.length - likely}</strong> need more info</span>
        <span><strong className="text-no">{notMet.length}</strong> don&apos;t meet</span>
        <span className="text-muted">of {data.results.length} awards checked</span>
      </div>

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

      {notMet.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold text-muted">Awards you don&apos;t meet ({notMet.length})</summary>
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-surface text-sm">
            {notMet.map((r) => (
              <li key={r.award_id} className="p-3 flex flex-col sm:flex-row sm:justify-between gap-1">
                <Link href={`/awards/${r.award_id}`} className="font-medium hover:underline">
                  {data.awards[r.award_id].name}
                </Link>
                <span className="text-no">
                  {r.reasons.filter((x) => x.startsWith("✗")).map((x) => x.slice(2)).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {data.engine === "mock" && (
        <p className="text-xs text-muted">Results from the draft matcher on sample data. Ranking: fit first, then yearly amount, bond and deadline.</p>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">{children}</div>;
}
