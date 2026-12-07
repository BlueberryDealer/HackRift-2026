import type { AwardRecord, MatchStatus } from "./types";
import { TODAY } from "./mockMatch";

export function formatAmount(a: AwardRecord): string {
  const amt = a.amount;
  if (!amt) return "Amount not stated";
  if (amt.value == null) {
    if (amt.basis === "tuition_based") return "Covers tuition fees";
    return amt.note ? "Varies" : "Amount not stated";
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
  return v + (amt.basis ? basis[amt.basis] : "");
}

export type DeadlineState = "open" | "closed" | "unknown";

export function deadlineState(a: AwardRecord): { state: DeadlineState; label: string; stale: boolean } {
  const stale = a.warnings.some((w) => /20(1\d|2[0-4])\b|stale|outdated|old /i.test(w));
  if (!a.application_deadline) return { state: "unknown", label: "Deadline not published", stale };
  const d = new Date(a.application_deadline + "T00:00:00");
  const label = d.toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" });
  return a.application_deadline >= TODAY
    ? { state: "open", label: `Closes ${label}`, stale }
    : { state: "closed", label: `Closed ${label}`, stale };
}

export const STATUS_TEXT: Record<MatchStatus, string> = {
  likely_meets: "Likely meets known criteria",
  needs_info: "Needs more info",
  does_not_meet: "Doesn't meet",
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
