// PREVIEW ONLY. These panels show where the Claude Advisor and Application Coach will appear.
// The text is built from the award record with simple templates; swap the body for the
// real agent response (validated award ids, structured output) once the backend serves it.
import type { AwardRecord, MatchResult } from "@/lib/types";
import { deadlineState, formatAmount } from "@/lib/format";

function PreviewTag() {
  return (
    <span className="rounded-full border border-line px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted">
      Preview · AI coming soon
    </span>
  );
}

function AiTag() {
  return (
    <span className="rounded-full border border-line px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted">
      AI · checked against the source
    </span>
  );
}

export function AdvisorPanel({ award, result }: { award: AwardRecord; result?: MatchResult }) {
  const quote = Object.entries(award.evidence_by_field).find(([k]) => k === "eligibility" || k === "amount");
  const passes = result?.reasons.filter((r) => r.startsWith("✓")).map((r) => r.slice(2)) ?? [];
  const ai = result?.ai;
  return (
    <section className="rounded-xl border border-line bg-surface-2/60 p-4 space-y-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-semibold">Advisor</h4>
        {ai ? <AiTag /> : <PreviewTag />}
      </div>
      {ai && ai.soft_criteria.length > 0 && (
        <div>
          <p className="font-medium">Criteria the provider judges</p>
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
          <p className="font-medium text-info">Extra rule found in the source</p>
          {ai.missed_rules.map((m) => (
            <blockquote key={m.quote} className="border-l-2 border-accent pl-3 text-muted">
              {m.criterion}: “{m.quote}”
            </blockquote>
          ))}
        </div>
      )}
      <p>
        <strong>{award.name}</strong>: {formatAmount(award)}
        {award.provider ? `, funded by ${award.provider}` : ""}.
      </p>
      {passes.length > 0 && (
        <div>
          <p className="font-medium">Why it fits you</p>
          <ul className="list-disc pl-5 text-muted">
            {passes.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      {result?.status === "needs_info" && result.missing[0] && (
        <p>
          <span className="font-medium">Before you apply, check:</span> {result.missing[0]}
        </p>
      )}
      {award.bond_years ? (
        <p className="text-info">⚠ This award has a {award.bond_years}-year bond. Read the terms before accepting.</p>
      ) : null}
      {quote && (
        <blockquote className="border-l-2 border-accent pl-3 text-muted italic">
          “{quote[1]}”{" "}
          <a href={award.source_url} target="_blank" rel="noreferrer" className="not-italic underline">
            source
          </a>
        </blockquote>
      )}
    </section>
  );
}

export function CoachPanel({ award }: { award: AwardRecord }) {
  const docs = award.required_documents?.length
    ? award.required_documents
    : [
        "NRIC or passport (you'll show it to the uni, not to Scholaria)",
        "Household income documents for every member (e.g. payslips, CPF statements)",
        "Latest academic results",
        ...(award.type === "scholarship" ? ["CCA, leadership and volunteering records", "Personal statement or essay"] : []),
      ];
  const d = deadlineState(award);
  const angles =
    award.type === "scholarship"
      ? [
          "A specific moment you led or changed something, and what it taught you",
          `Why this course, and how ${award.provider ?? "this provider"}'s mission connects to your goals`,
        ]
      : [
          "Explain your household's situation plainly; no need to dramatise",
          "Say what the bursary frees you to do (fewer part-time hours, focus on studies)",
        ];
  return (
    <section className="rounded-xl border border-line bg-surface p-4 space-y-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Application Coach</h3>
        <PreviewTag />
      </div>
      <div>
        <h4 className="font-medium mb-1">Documents to prepare</h4>
        <ul className="space-y-1">
          {docs.map((doc) => (
            <li key={doc} className="flex gap-2">
              <span aria-hidden className="text-muted">☐</span>
              {doc}
            </li>
          ))}
        </ul>
        {!award.required_documents?.length && (
          <p className="text-xs text-muted mt-1">General checklist: this award&apos;s page doesn&apos;t list documents.</p>
        )}
      </div>
      <div>
        <h4 className="font-medium mb-1">Timing</h4>
        <p>
          {d.state === "open"
            ? `${d.label}. Aim to submit a week early.`
            : d.state === "closed"
              ? `${d.label}. Watch the official page for the next window.`
              : "No deadline is published. Check the official page or ask the financial aid office."}
        </p>
      </div>
      <div>
        <h4 className="font-medium mb-1">Essay angles</h4>
        <ul className="list-disc pl-5 space-y-1">
          {angles.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
