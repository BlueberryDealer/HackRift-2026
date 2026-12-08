import type { AwardRecord, MatchResult, MatchStatus } from "./types";
import { TODAY } from "./mockMatch";
import { yearlyAmount } from "./ranking";

export function formatAmount(a: AwardRecord): string {
  const amt = a.amount;
  if (!amt) return "Amount not stated";
  if (amt.value == null) {
    if (amt.basis === "tuition_based") return "Covers tuition fees";
    if (!amt.note) return "Amount not stated";
    if (/does not publish/i.test(amt.note)) return a.institution === "ANY" ? "Set by the provider" : `Set by ${a.institution}, based on need`;
    return /\btier\b/i.test(amt.note) ? "Depends on your income tier" : "Depends on financial need";
  }
  const v = `S$${amt.value.toLocaleString("en-SG", { maximumFractionDigits: 0 })}`;
  const basis: Record<string, string> = {
    per_year: " / year",
    per_month: " / month",
    per_semester: " / semester",
    one_off: " one-off",
    tuition_based: " + tuition",
    other: "",
  };
  return v + (amt.basis ? (basis[amt.basis] ?? "") : "");
}

export type DeadlineState = "open" | "closed" | "unknown";

export function deadlineState(a: AwardRecord): { state: DeadlineState; label: string; stale: boolean } {
  const stale = (a.warnings ?? []).some((w) => /20(1\d|2[0-4])\b|stale|outdated|old /i.test(w));
  const label = a.application_deadline ? formatDate(a.application_deadline) : null;
  if (!a.application_deadline || !label) return { state: "unknown", label: "Deadline not published", stale };
  return a.application_deadline >= TODAY
    ? { state: "open", label: `Closes ${label}`, stale }
    : { state: "closed", label: `Closed ${label}`, stale };
}

/** "19 Mar 2027" for a YYYY-MM-DD date (or an ISO timestamp), or null if it isn't a real date. */
export function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" });
}

export const STATUS_TEXT: Record<MatchStatus, string> = {
  likely_meets: "Likely eligible",
  needs_info: "Possible match",
  does_not_meet: "Not eligible",
};

export function institutionLabel(a: AwardRecord): string {
  if (a.institution !== "ANY") return a.institution;
  return a.institutions ? a.institutions.join(", ") : "All autonomous universities";
}

export const FIELD_NAMES: Record<string, string> = {
  name: "Name",
  provider: "Provider",
  amount: "Amount",
  citizenship: "Citizenship",
  programmes: "Programmes",
  study_year: "Year of study",
  enrolment_status: "Enrolment",
  eligibility: "Income and other rules",
  bond_years: "Bond",
  application_deadline: "Deadline",
  application_open: "Opens",
  duration_years: "Duration",
  race: "Community",
  merit_requirements: "Merit criteria",
  stacking: "Combining with other awards",
  required_documents: "Documents",
};

/** The award's own document list, or a general one when its page doesn't list any. */
export function documentsFor(award: AwardRecord): { docs: string[]; general: boolean } {
  if (award.required_documents?.length) return { docs: award.required_documents, general: false };
  return {
    general: true,
    docs: [
      "NRIC or passport (you show it to the university, never to Scholaria)",
      "Household income documents for everyone in your household (e.g. payslips, CPF statements)",
      "Latest academic results",
      ...(award.type === "scholarship" ? ["CCA, leadership and volunteering records", "Personal statement or essay"] : []),
    ],
  };
}

/**
 * The likely-meets awards in a list, and the one that publishes the biggest amount (by yearly value).
 * Amounts are never added up: few records say whether awards can be combined.
 */
export function biggestAward(
  rows: MatchResult[],
  awards: Record<string, AwardRecord>,
): { likely: number; biggest: AwardRecord | null } {
  const likely = rows.filter((r) => r.status === "likely_meets");
  let biggest: AwardRecord | null = null;
  let best = -1;
  for (const r of likely) {
    const a = awards[r.award_id];
    const v = a ? yearlyAmount(a) : null;
    if (v != null && v > best) {
      best = v;
      biggest = a;
    }
  }
  return { likely: likely.length, biggest };
}
