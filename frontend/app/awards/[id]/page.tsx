import Link from "next/link";
import { notFound } from "next/navigation";
import { CoachPanel } from "@/components/AgentPanels";
import { StackingPanel } from "@/components/StackingPanel";
import { BondBadge, DeadlineBadge, TypeBadge } from "@/components/Badges";
import { getAward } from "@/lib/awards";
import { formatAmount, institutionLabel } from "@/lib/format";
import { describe } from "@/lib/mockMatch";
import type { AwardRecord, RuleNode } from "@/lib/types";
import { splitWarnings } from "@/lib/warnings";

function ruleText(n: RuleNode): string {
  if ("field" in n) return describe(n);
  const kids = (n.all ?? n.any ?? []).map(ruleText);
  return kids.length === 1 ? kids[0] : kids.join(n.all ? "; and " : "; or ");
}

const NOT_STATED = <span className="text-muted">Not stated</span>;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function list(v: string[] | number[] | null) {
  if (v == null) return NOT_STATED;
  if (v.length === 1 && v[0] === "ANY") return "Open to all";
  return v.join(", ");
}

/** Named programmes, else the course clusters the award is limited to. */
function programmes(a: AwardRecord) {
  if (a.programmes != null) return list(a.programmes);
  const cl = a.course_clusters?.filter(Boolean) ?? [];
  if (cl.length) return `Programmes in the ${cl.length > 1 ? `${cl.slice(0, -1).join(", ")} or ${cl.at(-1)}` : cl[0]} cluster${cl.length > 1 ? "s" : ""}`;
  return NOT_STATED;
}

function rows(a: AwardRecord): [string, string, React.ReactNode][] {
  const out: [string, string, React.ReactNode][] = [
    ["citizenship", "Citizenship", list(a.citizenship)],
    ["programmes", "Programmes", programmes(a)],
    ["study_year", "Year of study", list(a.study_year)],
    ["enrolment_status", "Study mode", a.enrolment_status === "ANY" ? "Full- or part-time" : a.enrolment_status ? cap(a.enrolment_status) : NOT_STATED],
    ["eligibility", "Income and other rules", a.eligibility ? cap(ruleText(a.eligibility)) : NOT_STATED],
  ];
  if (a.race) out.push(["race", "Community", a.race.join(", ")]);
  if (a.merit_requirements?.length) out.push(["merit_requirements", "Selection", a.merit_requirements.join(", ")]);
  out.push(
    ["amount", "Amount", <>{formatAmount(a)}{a.amount?.note && <span className="block text-xs text-muted">{a.amount.note}</span>}</>],
    ["duration_years", "Duration", a.duration_years != null ? `${a.duration_years} year${a.duration_years === 1 ? "" : "s"}` : NOT_STATED],
    ["bond_years", "Bond", a.bond_years == null ? NOT_STATED : a.bond_years === 0 ? "None" : `${a.bond_years} years`],
  );
  return out;
}

export default async function AwardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = getAward(id);
  if (!a) notFound();
  const { forStudent } = splitWarnings(a.warnings);
  const retrieved = a.source_retrieved_at
    ? new Date(a.source_retrieved_at).toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" })
    : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <Link href="/results" className="text-sm text-brand hover:underline">← Back to your matches</Link>

      <header className="space-y-3">
        <TypeBadge award={a} />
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
            {a.application_url ? "Apply on the official site ↗" : "View the official page ↗"}
          </a>
          {a.conditions_url && (
            <a href={a.conditions_url} target="_blank" rel="noreferrer" className="rounded-xl border border-line px-4 py-2.5 font-medium hover:bg-surface-2">
              Terms & conditions ↗
            </a>
          )}
        </div>
      </header>

      {forStudent.length > 0 && (
        <section className="rounded-xl border border-info/40 bg-info-bg p-4 text-sm">
          <h2 className="font-semibold text-info mb-1">Good to know</h2>
          <ul className="list-disc pl-5 space-y-0.5">
            {forStudent.map((w) => <li key={w}>{w}</li>)}
          </ul>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <section className="rounded-2xl border border-line bg-surface overflow-hidden">
          <h2 className="font-serif text-xl font-semibold p-4 border-b border-line">Who can apply</h2>
          <dl className="divide-y divide-line">
            {rows(a).map(([key, label, value]) => {
              return (
                <div key={key} className="p-4 grid gap-1 sm:grid-cols-[10rem_1fr]">
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="text-sm">
                    {value}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="p-4 border-t border-line text-xs text-muted">
            From the{" "}
            <a href={a.source_url} target="_blank" rel="noreferrer" className="underline">
              official page
            </a>
            {retrieved ? `, as of ${retrieved}` : ""}. The provider makes the final decision.
          </p>
        </section>

        <div className="space-y-6">
          <CoachPanel award={a} />
          <StackingPanel award={a} />
        </div>
      </div>
    </div>
  );
}
