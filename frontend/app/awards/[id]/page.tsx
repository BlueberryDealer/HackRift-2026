import Link from "next/link";
import { notFound } from "next/navigation";
import { CoachPanel } from "@/components/AgentPanels";
import { BondBadge, DeadlineBadge, ReviewBadge, TypeBadge } from "@/components/Badges";
import { getAward } from "@/lib/awards";
import { FIELD_NAMES, formatAmount, institutionLabel } from "@/lib/format";
import type { AwardRecord, RuleNode } from "@/lib/types";
import { splitWarnings } from "@/lib/warnings";

// Reads the JSON data directly for now. When the backend exists, swap getAward for a fetch
// to GET /awards/{id}.

function ruleText(n: RuleNode): string {
  if ("field" in n) {
    const v = Array.isArray(n.value) ? n.value.join(" / ") : String(n.value);
    const field = n.field.replace(/_monthly_sgd$/, " (monthly, S$)").replace(/_/g, " ");
    return `${field} ${n.op === "in" ? "is" : n.op} ${v}`;
  }
  const kids = (n.all ?? n.any ?? []).map(ruleText);
  return kids.length === 1 ? kids[0] : `(${kids.join(n.all ? " AND " : " OR ")})`;
}

function list(v: string[] | number[] | null, unknown = "Not stated") {
  if (v == null) return <span className="text-muted">{unknown}</span>;
  if (v.length === 1 && v[0] === "ANY") return "Open to all";
  return v.join(", ");
}

function rows(a: AwardRecord): [string, string, React.ReactNode][] {
  return [
    ["amount", "Amount", <>{formatAmount(a)}{a.amount?.note && <span className="block text-xs text-muted">{a.amount.note}</span>}</>],
    ["duration_years", "Duration", a.duration_years != null ? `${a.duration_years} year${a.duration_years === 1 ? "" : "s"}` : <span className="text-muted">Not stated</span>],
    ["citizenship", "Citizenship", list(a.citizenship)],
    ["programmes", "Programmes", list(a.programmes)],
    ["study_year", "Year of study", list(a.study_year)],
    ["enrolment_status", "Enrolment", a.enrolment_status === "ANY" ? "Full- or part-time" : (a.enrolment_status ?? <span className="text-muted">Not stated</span>)],
    ["eligibility", "Income and other rules", a.eligibility ? ruleText(a.eligibility) : <span className="text-muted">None stated</span>],
    ...(a.race ? ([["race", "Community", a.race.join(", ")]] as [string, string, React.ReactNode][]) : []),
    ["merit_requirements", "Merit criteria", a.merit_requirements?.join(", ") ?? <span className="text-muted">None stated</span>],
    ["bond_years", "Bond", a.bond_years == null ? <span className="text-muted">Not stated</span> : a.bond_years === 0 ? "None" : `${a.bond_years} years`],
    ["stacking", "Combining with other awards", a.stacking ? (a.stacking.allowed_with_other_awards == null ? "Unclear" : a.stacking.allowed_with_other_awards ? "Allowed" : "Not allowed") + (a.stacking.note ? ` (${a.stacking.note})` : "") : <span className="text-muted">Not stated</span>],
  ];
}

export default async function AwardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = getAward(id);
  if (!a) notFound();
  const warn = splitWarnings(a.warnings);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <Link href="/results" className="text-sm text-brand hover:underline">← Back to results</Link>

      <header className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <TypeBadge award={a} />
          <ReviewBadge award={a} />
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl tracking-[-0.03em]">{a.name}</h1>
        <p className="text-muted">
          {institutionLabel(a)}
          {a.provider ? ` · Funded by ${a.provider}` : ""}
        </p>
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-2xl font-semibold mr-2">{formatAmount(a)}</span>
          <DeadlineBadge award={a} />
          <BondBadge award={a} />
        </div>
        <div className="flex flex-wrap gap-3 pt-1">
          <a href={a.application_url ?? a.source_url} target="_blank" rel="noreferrer" className="rounded-full bg-brand text-brand-ink px-5 py-2.5 font-medium transition hover:-translate-y-px active:translate-y-0">
            {a.application_url ? "Apply on official site ↗" : "View official page ↗"}
          </a>
          {a.conditions_url && (
            <a href={a.conditions_url} target="_blank" rel="noreferrer" className="rounded-xl border border-line px-4 py-2.5 font-medium hover:bg-surface-2">
              Terms & conditions ↗
            </a>
          )}
        </div>
      </header>

      {warn.forStudent.length > 0 && (
        <section className="rounded-xl border border-info/40 bg-info-bg p-4 text-sm">
          <h2 className="font-semibold text-info mb-1">Check before you rely on this</h2>
          <ul className="list-disc pl-5 space-y-0.5">
            {warn.forStudent.map((w) => <li key={w}>{w}</li>)}
          </ul>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <section className="rounded-2xl border border-line bg-surface overflow-hidden">
          <h2 className="font-serif text-xl font-semibold p-4 border-b border-line">Criteria, with evidence</h2>
          <dl className="divide-y divide-line">
            {rows(a).map(([key, label, value]) => {
              const quote = a.evidence_by_field[key];
              const conf = a.confidence_by_field[key];
              return (
                <div key={key} className="p-4 grid gap-1 sm:grid-cols-[10rem_1fr]">
                  <dt className="text-sm text-muted">{label ?? FIELD_NAMES[key]}</dt>
                  <dd className="text-sm space-y-1.5">
                    <div>{value}</div>
                    {quote && (
                      <blockquote className="border-l-2 border-accent pl-3 text-xs text-muted italic">“{quote}”</blockquote>
                    )}
                    {conf != null && (
                      <div className="flex items-center gap-2 text-xs text-muted" title="How confident the extraction was for this field">
                        <span className="h-1.5 w-20 rounded-full bg-surface-2 overflow-hidden">
                          <span className={`block h-full ${conf >= 0.6 ? "bg-ok" : "bg-info"}`} style={{ width: `${Math.round(conf * 100)}%` }} />
                        </span>
                        {Math.round(conf * 100)}% confidence{conf < 0.6 && " · treated as unknown"}
                      </div>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="p-4 border-t border-line text-xs text-muted">
            Source: <a href={a.source_url} target="_blank" rel="noreferrer" className="underline break-all">{a.source_url}</a>, retrieved {a.source_retrieved_at}.
          </p>
          {warn.dataNotes.length > 0 && (
            <details className="px-4 pb-4 text-xs text-muted">
              <summary className="cursor-pointer">How we read this page ({warn.dataNotes.length} notes from our data check)</summary>
              <ul className="list-disc pl-5 mt-2 space-y-0.5">
                {warn.dataNotes.map((w) => <li key={w}>{w}</li>)}
              </ul>
            </details>
          )}
        </section>

        <CoachPanel award={a} />
      </div>
    </div>
  );
}
