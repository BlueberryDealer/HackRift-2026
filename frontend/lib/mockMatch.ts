// MOCK MATCHER: a stand-in for the FastAPI POST /match until the backend exists.
// It follows the same rules as the spec (docs/spec.md §7) so the UI behaves realistically,
// but the real rules engine, ranking formula and tests live in the backend.
//
// Three-valued logic: every check is true (meets), false (doesn't meet) or null (unknown).
// Any false -> does_not_meet. Otherwise any unknown -> needs_info. Only all-known-true -> likely_meets.
// Unknown is never shown as likely_meets.

import type {
  AwardRecord,
  Condition,
  MatchResponse,
  MatchResult,
  MatchStatus,
  RuleNode,
  StudentProfile,
} from "./types";

type Tri = boolean | null;

const CONFIDENCE_GATE = 0.6;
export const TODAY = "2026-12-07"; // fixed for the demo so deadline badges are reproducible

export function computePci(p: Pick<StudentProfile, "monthly_household_income_sgd" | "household_size">): number | null {
  const income = p.monthly_household_income_sgd;
  const size = p.household_size;
  if (income == null || size == null || size <= 0 || income < 0) return null;
  return Math.round((income / size) * 100) / 100;
}

const money = (n: number) => `S$${n.toLocaleString("en-SG", { maximumFractionDigits: 0 })}`;

const FIELD_LABELS: Record<string, string> = {
  pci_monthly_sgd: "Per capita household income",
  ghi_monthly_sgd: "Gross household income",
  citizenship: "Citizenship",
  programme: "Programme",
  course_cluster: "Course cluster",
  study_year: "Year of study",
  enrolment_status: "Enrolment",
  race: "Race",
  first_degree: "First degree",
  holds_award: "Other awards you already hold",
  gpa: "GPA",
  housing_type: "Housing type",
};

function describe(c: Condition): string {
  const label = FIELD_LABELS[c.field] ?? c.field;
  const isMoney = c.field.endsWith("_sgd");
  const v = Array.isArray(c.value)
    ? c.value.join(" or ")
    : isMoney && typeof c.value === "number"
      ? money(c.value)
      : String(c.value);
  const ops: Record<string, string> = { "<": "below", "<=": "at most", ">": "above", ">=": "at least", "==": "is", in: "is" };
  if (typeof c.value === "boolean") return `${label}: ${c.value ? "required" : "not required"}`;
  return `${label} ${ops[c.op]} ${v}`;
}

/** Map the source's wording to the form's three citizenship options. */
function normaliseCitizenship(label: string): string {
  const l = label.toLowerCase();
  if (l === "any") return "ANY";
  if (l.includes("permanent resident") || l === "pr") return "Singapore Permanent Resident";
  if (l.includes("citizen")) return "Singapore Citizen";
  return "International Student"; // "Malaysian", "Foreigner", "International Student"
}

function profileValue(field: string, p: StudentProfile, pci: number | null): unknown {
  switch (field) {
    case "pci_monthly_sgd":
      return pci;
    case "ghi_monthly_sgd":
      return p.monthly_household_income_sgd;
    case "citizenship":
      return p.citizenship;
    case "programme":
      return p.programme;
    case "study_year":
      return p.study_year;
    case "enrolment_status":
      return p.enrolment_status;
    case "race":
      return p.race;
    case "first_degree":
      return p.first_degree;
    case "housing_type":
      return p.housing_type;
    default:
      return null; // holds_award, gpa, course_cluster: not on the form yet -> unknown
  }
}

interface Trace {
  reasons: string[];
  missing: string[];
}

function evalCondition(c: Condition, p: StudentProfile, pci: number | null, t: Trace): Tri {
  const actual = profileValue(c.field, p, pci);
  if (actual == null) {
    t.missing.push(`${describe(c)} (we don't know yours)`);
    return null;
  }
  let ok: boolean;
  if (c.op === "in") {
    const list = (Array.isArray(c.value) ? c.value : [c.value]).map(String);
    const want = c.field === "citizenship" ? list.map(normaliseCitizenship) : list;
    ok = want.includes("ANY") || want.map((x) => x.toLowerCase()).includes(String(actual).toLowerCase());
  } else if (typeof c.value === "number" && typeof actual === "number") {
    ok =
      c.op === "<" ? actual < c.value
      : c.op === "<=" ? actual <= c.value
      : c.op === ">" ? actual > c.value
      : c.op === ">=" ? actual >= c.value
      : actual === c.value;
  } else {
    ok = String(actual).toLowerCase() === String(c.value).toLowerCase();
  }
  t.reasons.push(`${ok ? "✓" : "✗"} ${describe(c)}`);
  return ok;
}

function evalNode(n: RuleNode, p: StudentProfile, pci: number | null, t: Trace): Tri {
  if ("field" in n) return evalCondition(n as Condition, p, pci, t);
  const g = n;
  const kids = (g.all ?? g.any ?? []).map((k) => evalNode(k, p, pci, t));
  if (g.all) {
    if (kids.includes(false)) return false;
    return kids.includes(null) ? null : true;
  }
  if (kids.includes(true)) return true;
  return kids.includes(null) ? null : false;
}

const lowConfidence = (a: AwardRecord, field: string) =>
  a.confidence_by_field[field] != null && a.confidence_by_field[field] < CONFIDENCE_GATE;

function checkList(
  label: string,
  recordValues: string[] | null,
  mine: string | null,
  t: Trace,
  opts: { nullIsUnknown: boolean; normalise?: (s: string) => string; unsure?: boolean; short?: boolean },
): Tri {
  const shown = (vals: string[]) =>
    opts.short && vals.length > 2 ? `${vals.length} named ${label.toLowerCase()}s` : vals.join(", ");
  if (recordValues == null || opts.unsure) {
    if (opts.nullIsUnknown) {
      t.missing.push(`${label} rules aren't clear on the source page`);
      return null;
    }
    return true; // not stated: not used against you, shown as a caveat on the detail page
  }
  const norm = opts.normalise ?? ((s: string) => s);
  const values = recordValues.map(norm);
  if (values.includes("ANY")) return true;
  if (mine == null) {
    t.missing.push(
      opts.short
        ? `${label}: only some are eligible (you didn't pick yours)`
        : `${label}: open to ${shown(recordValues)} (you didn't say)`,
    );
    return null;
  }
  const ok = values.map((v) => v.toLowerCase()).includes(mine.toLowerCase());
  if (opts.short) t.reasons.push(ok ? `✓ ${label}: yours is eligible` : `✗ ${label}: yours isn't one of the ${shown(recordValues)}`);
  else t.reasons.push(`${ok ? "✓" : "✗"} ${label}: ${shown(recordValues)}`);
  return ok;
}

function evaluate(a: AwardRecord, p: StudentProfile, pci: number | null): MatchResult {
  const t: Trace = { reasons: [], missing: [] };
  const checks: Tri[] = [];

  // 1. University
  if (a.institution === "ANY") {
    if (a.institutions && p.university) checks.push(a.institutions.includes(p.university));
    else if (a.institutions && !p.university) {
      t.missing.push("Which university you're at");
      checks.push(null);
    } else checks.push(true);
  } else if (!p.university) {
    t.missing.push("Which university you're at");
    checks.push(null);
  } else {
    const ok = a.institution === p.university;
    if (!ok) t.reasons.push(`✗ Only for ${a.institution} students`);
    checks.push(ok);
  }

  // 2. Citizenship: critical, so "not stated" means needs info.
  const cit = a.citizenship;
  if (cit && cit.some((c) => ["malaysian"].includes(c.toLowerCase())) && p.citizenship === "International Student") {
    t.missing.push(`Nationality: open to ${cit.join(", ")}`);
    checks.push(null);
  } else {
    checks.push(
      checkList("Citizenship", cit, p.citizenship, t, {
        nullIsUnknown: true,
        normalise: normaliseCitizenship,
        unsure: lowConfidence(a, "citizenship"),
      }),
    );
  }

  // 3. Programme, year, enrolment: only checked when the source states them.
  checks.push(
    checkList("Programme", a.programmes, p.programme, t, {
      nullIsUnknown: false,
      unsure: lowConfidence(a, "programmes"),
      short: true,
    }),
  );
  if (a.study_year) {
    if (p.study_year == null) {
      t.missing.push(`Year of study: open to year ${a.study_year.join(", ")}`);
      checks.push(null);
    } else {
      const ok = a.study_year.includes(p.study_year);
      t.reasons.push(`${ok ? "✓" : "✗"} Year of study: ${a.study_year.join(", ")}`);
      checks.push(ok);
    }
  }
  if (a.enrolment_status && a.enrolment_status !== "ANY") {
    checks.push(checkList("Enrolment", [a.enrolment_status], p.enrolment_status, t, { nullIsUnknown: false }));
  }

  // 4. Race: only community bursaries restrict it.
  if (a.race && a.race.length) {
    checks.push(checkList("Community bursary for", a.race, p.race, t, { nullIsUnknown: false }));
  }

  // 5. Rule tree (income, first degree, housing, ...)
  if (a.eligibility) {
    if (lowConfidence(a, "eligibility")) {
      t.missing.push("Income or other rules on the source page are unclear");
      checks.push(null);
    } else checks.push(evalNode(a.eligibility, p, pci, t));
  }

  // 6. Subjective merit: always decided by the provider.
  if (a.merit_requirements?.length) {
    t.missing.push(`Merit-based (${a.merit_requirements.join(", ")}), assessed by the provider`);
    checks.push(null);
  }

  const status: MatchStatus = checks.includes(false) ? "does_not_meet" : checks.includes(null) ? "needs_info" : "likely_meets";
  return { award_id: a.id, status, score: score(a, status), reasons: t.reasons, missing: t.missing };
}

/** Transparent ranking: fit first, then yearly value, bond, and whether the window is still open. */
function score(a: AwardRecord, status: MatchStatus): number {
  let s = status === "likely_meets" ? 100 : status === "needs_info" ? 50 : 0;
  const amt = a.amount;
  if (amt?.value != null) {
    const yearly =
      amt.basis === "per_month" ? amt.value * 12 : amt.basis === "per_semester" ? amt.value * 2 : amt.value;
    s += Math.min(25, yearly / 1000);
  } else if (amt?.basis === "tuition_based") s += 20;
  if (a.bond_years) s -= 5 * a.bond_years;
  if (a.application_deadline) s += a.application_deadline >= TODAY ? 5 : -15;
  return Math.round(s * 10) / 10;
}

export function mockMatch(profile: StudentProfile, awards: AwardRecord[]): MatchResponse {
  const pci = computePci(profile);
  const results = awards.map((a) => evaluate(a, profile, pci)).sort((x, y) => y.score - x.score);
  return {
    pci_monthly_sgd: pci,
    results,
    awards: Object.fromEntries(awards.map((a) => [a.id, a])),
    engine: "mock",
  };
}
