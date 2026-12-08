"use client";

// Advisor and Application Coach panels. Built from the award record and the rules engine's result;
// when the backend's Claude step ran, its judgements (Advisor) and application plan (Coach) are used.
import { useEffect, useState } from "react";
import { coachStore } from "@/lib/api";
import { evidenceView } from "@/lib/evidence";
import { deadlineState, documentsFor } from "@/lib/format";
import { plainReason } from "@/lib/plain";
import type { AwardRecord, CoachPlan, MatchResult } from "@/lib/types";

/** Names the agent behind a block of advice, with an AI badge only when Claude wrote the text. */
export function AgentLabel({ name, ai }: { name: string; ai: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
      <span aria-hidden>✦</span>
      {name}
      {ai && (
        <span
          className="rounded-full bg-accent px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-ink"
          title="Written by AI from the official page"
        >
          AI
        </span>
      )}
    </span>
  );
}

export const FIT_TEXT = { strong: "Strong match", good: "Good match", possible: "Fair match", weak: "Long shot" } as const;

/** "Why it fits": the Advisor's full note, what you meet, what to check, how you fit what the
 *  provider looks for, and the official wording. The card shows only one line of this. */
export function AdvisorPanel({
  award,
  result,
  checks = [],
}: {
  award: AwardRecord;
  result?: MatchResult;
  checks?: string[];
}) {
  const quote = ["eligibility", "amount"].map((k) => evidenceView(award.evidence_by_field?.[k])).find((e) => e?.kind === "quote");
  const passes = result?.reasons.filter((r) => r.startsWith("✓")).map(plainReason) ?? [];
  const gpa = result?.rank_factors?.some((f) => f.label === "Strong GPA for merit awards");
  if (gpa) passes.push("Strong GPA for a merit award (the provider still decides)");
  const ai = result?.ai;
  return (
    <section className="rounded-xl border border-line bg-surface-2/60 p-4 space-y-3 text-sm">
      {ai && (
        <div className="space-y-1">
          <AgentLabel name="Scholaria Advisor" ai />
          <p>
            <span className="font-medium">{FIT_TEXT[ai.fit]}:</span> {ai.reason}
          </p>
          {ai.watch_out && <p className="text-muted">Keep in mind: {ai.watch_out}</p>}
          {ai.demoted && (
            <p className="text-info">The official page lists a rule we couldn&apos;t check for you, so confirm it first.</p>
          )}
        </div>
      )}
      {passes.length > 0 && (
        <div>
          <p className="font-medium">What you meet</p>
          <ul className="list-disc pl-5 text-muted">
            {passes.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {checks.length > 0 && (
        <div>
          <p className="font-medium text-info">Check before applying</p>
          <ul className="list-disc pl-5 text-muted">
            {checks.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {ai && ai.soft_criteria.length > 0 && (
        <div>
          <p className="font-medium">What they look for</p>
          <ul className="space-y-1">
            {ai.soft_criteria.map((j) => (
              <li key={j.criterion} className="flex gap-2">
                <span aria-hidden>{j.verdict === "likely_meets" ? "✓" : j.verdict === "unlikely" ? "✗" : "?"}</span>
                <span>
                  <span className="font-medium">{j.criterion}</span>
                  <span className="text-muted"> · {j.reason}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {ai && ai.missed_rules.length > 0 && (
        <div>
          <p className="font-medium text-info">Also on the official page</p>
          {ai.missed_rules.map((m) => (
            <blockquote key={m.quote} className="border-l-2 border-accent pl-3 text-muted">
              {m.criterion}: “{m.quote}”
            </blockquote>
          ))}
        </div>
      )}
      {award.bond_years ? (
        <p className="text-info">⚠ This award has a {award.bond_years}-year bond. Read the terms before accepting.</p>
      ) : null}
      {quote && (
        <div>
          <p className="font-medium">From the official page</p>
          <blockquote className="border-l-2 border-accent pl-3 text-muted italic">
            “{quote.text}”{" "}
            <a href={award.source_url} target="_blank" rel="noreferrer" className="not-italic underline">
              Read more
            </a>
          </blockquote>
        </div>
      )}
    </section>
  );
}

function templatePlan(award: AwardRecord): CoachPlan {
  const documents = documentsFor(award).docs;
  const essay_tips =
    award.type === "scholarship"
      ? [
          "A specific moment you led or changed something, and what it taught you",
          `Why this course, and how ${award.provider ?? "the provider"}'s mission connects to your goals`,
        ]
      : [
          "Explain your household's situation plainly and honestly",
          "Say what the support frees you to do, such as fewer part-time hours or more time to study",
        ];
  const d = deadlineState(award);
  const next_step =
    d.state === "open"
      ? `${d.label}. Aim to submit a week early.`
      : d.state === "closed"
        ? `${d.label}. Watch the official page for the next window.`
        : "No deadline is published. Check the official page, or ask your university's financial aid office when applications open.";
  return { documents, essay_tips, next_step };
}

/** "How to apply". The Coach's AI plan when this award was one of the student's top picks
 *  (saved by the results page), otherwise a checklist built from the award record. */
export function CoachPanel({ award }: { award: AwardRecord }) {
  const [aiPlan, setAiPlan] = useState<CoachPlan | null>(null);
  useEffect(() => setAiPlan(coachStore.get(award.id)), [award.id]);
  const plan = aiPlan ?? templatePlan(award);
  const generalDocs = !aiPlan && !award.required_documents?.length;
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-4 text-sm">
      <div className="space-y-1">
        <AgentLabel name="Application Coach" ai={!!aiPlan} />
        <h2 className="font-serif text-xl font-semibold">How to apply</h2>
        {aiPlan && <p className="text-xs text-muted">Written for you from your answers and the official page.</p>}
      </div>
      <div>
        <h3 className="font-medium mb-1">Next step</h3>
        <p>{plan.next_step}</p>
      </div>
      <div>
        <h3 className="font-medium mb-1">Documents to prepare</h3>
        <ul className="space-y-1">
          {plan.documents.map((doc) => (
            <li key={doc} className="flex gap-2">
              <span aria-hidden className="text-muted">☐</span>
              {doc}
            </li>
          ))}
        </ul>
        {generalDocs && <p className="text-xs text-muted mt-1">The official page doesn&apos;t list documents, so this is the usual set.</p>}
      </div>
      {plan.essay_tips.length > 0 && (
        <div>
          <h3 className="font-medium mb-1">{award.type === "scholarship" ? "For your essay or interview" : "For your application"}</h3>
          <ul className="list-disc pl-5 space-y-1">
            {plan.essay_tips.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
