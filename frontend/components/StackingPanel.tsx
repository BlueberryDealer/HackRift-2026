"use client";

// Stacking Advisor on the award page: this award's own rule on combining, in plain words, and how it
// sits with the student's other top picks (saved by the results page). Rules only, no AI.
import Link from "next/link";
import { useEffect, useState } from "react";
import { picksStore } from "@/lib/api";
import { pairVerdict, stackingRule, type PairVerdict, type StackPick } from "@/lib/stacking";
import type { AwardRecord } from "@/lib/types";
import { AgentLabel } from "./AgentPanels";

const GROUPS: { key: Exclude<PairVerdict, "unknown">; title: string; tone: string }[] = [
  { key: "clash", title: "Can't hold together", tone: "text-no" },
  { key: "check", title: "Check before holding together", tone: "text-info" },
  { key: "ok", title: "Can be combined", tone: "text-ok" },
];

export function StackingPanel({ award }: { award: AwardRecord }) {
  const [picks, setPicks] = useState<StackPick[]>([]);
  useEffect(() => setPicks(picksStore.load().filter((p) => p.id !== award.id)), [award.id]);
  const rule = stackingRule(award.stacking);
  const me: StackPick = { id: award.id, name: award.name, type: award.type, stacking: award.stacking };
  const verdicts = picks.map((p) => ({ p, v: pairVerdict(me, p) }));
  const unknown = verdicts.filter((x) => x.v === "unknown").length;

  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-3 text-sm">
      <div className="space-y-1">
        <AgentLabel name="Stacking Advisor" ai={false} />
        <h2 className="font-serif text-xl font-semibold">With other awards</h2>
      </div>
      <p className={rule.kind === "unknown" ? "text-muted" : ""}>{rule.text}</p>

      {picks.length > 0 && (
        <div className="space-y-2">
          <p className="font-medium">Your other top picks</p>
          {GROUPS.map(({ key, title, tone }) => {
            const rows = verdicts.filter((x) => x.v === key);
            if (!rows.length) return null;
            return (
              <div key={key}>
                <p className={`text-xs font-medium ${tone}`}>{title}</p>
                <ul className="list-disc pl-5 text-muted">
                  {rows.map(({ p }) => (
                    <li key={p.id}>
                      <Link href={`/awards/${encodeURIComponent(p.id)}`} className="hover:underline">
                        {p.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {unknown > 0 && (
            <p className="text-xs text-muted">
              {unknown === picks.length ? "None of your other top picks say" : `${unknown} other pick${unknown === 1 ? " doesn't" : "s don't"} say`}{" "}
              whether they can be combined.
            </p>
          )}
        </div>
      )}

      <p className="text-xs text-muted">
        Universities usually ask you to declare other awards, and may reduce one so your total aid doesn&apos;t go over
        your costs. Confirm with the financial aid office before you accept a second award.
      </p>
    </section>
  );
}
