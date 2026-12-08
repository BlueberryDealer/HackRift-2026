// Stacking Advisor on the results page: a compact check of the current tab's top 5 against each other,
// from each award's published rule (AwardRecord.stacking). Rules only, no AI. The detail is on each
// award page (StackingPanel).
import Link from "next/link";
import { pairVerdict, stackingRule, type PairVerdict } from "@/lib/stacking";
import type { AwardRecord } from "@/lib/types";
import { AgentLabel } from "./AgentPanels";

const RANK: Record<PairVerdict, number> = { clash: 3, check: 2, ok: 1, unknown: 0 };
const LABEL: Record<PairVerdict, { text: string; cls: string }> = {
  clash: { text: "Can't combine", cls: "bg-no-bg text-no" },
  check: { text: "Check first", cls: "bg-info-bg text-info" },
  ok: { text: "Can combine", cls: "bg-ok-bg text-ok" },
  unknown: { text: "Not stated", cls: "bg-surface-2 text-muted" },
};

/** How a pick sits with the other picks: its most limiting pairing. */
function verdictFor(a: AwardRecord, others: AwardRecord[]): PairVerdict {
  return others.map((b) => pairVerdict(a, b)).reduce<PairVerdict>((w, v) => (RANK[v] > RANK[w] ? v : w), "unknown");
}

export function StackingNote({ awards }: { awards: AwardRecord[] }) {
  const picks = [...new Map(awards.filter(Boolean).map((a) => [a.id, a])).values()];
  if (picks.length < 2) return null;

  // The rule most of these picks share, said once.
  const counts = new Map<string, number>();
  for (const a of picks) {
    const r = stackingRule(a.stacking);
    if (r.kind !== "unknown") counts.set(r.text, (counts.get(r.text) ?? 0) + 1);
  }
  const [shared, n] = [...counts.entries()].sort((x, y) => y[1] - x[1])[0] ?? [null, 0];

  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-3 text-sm">
      <div className="space-y-1">
        <AgentLabel name="Stacking Advisor" ai={false} />
        <h2 className="font-serif text-lg font-semibold">Applying for more than one?</h2>
      </div>
      {shared && n >= 2 && (
        <p className="text-muted">
          {n === picks.length ? "All" : n} of these: {shared}
        </p>
      )}
      <ul className="divide-y divide-line">
        {picks.map((a) => {
          const v = verdictFor(a, picks.filter((b) => b.id !== a.id));
          return (
            <li key={a.id} className="flex items-center justify-between gap-3 py-2">
              <Link href={`/awards/${encodeURIComponent(a.id)}`} className="min-w-0 truncate hover:underline">
                {a.name}
              </Link>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${LABEL[v].cls}`}>{LABEL[v].text}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted">Open an award for its full rule. Check with your financial aid office before accepting a second award.</p>
    </section>
  );
}
