// MOCK MATCHER: a stand-in for the FastAPI POST /match until the backend exists.
// It follows the same rules as the spec (docs/spec.md §7) so the UI behaves realistically,
// but the real rules engine, ranking formula and tests live in the backend.
//
// Three-valued logic: every check is true (meets), false (doesn't meet) or null (unknown).
// Any false -> does_not_meet. Otherwise any unknown -> needs_info. Only all-known-true -> likely_meets.
// Unknown is never shown as likely_meets.

import {
  ASEAN_NATIONALITIES,
  OTHER_ASIAN_NATIONALITIES,
  type AwardRecord,
  type Condition,
  type MatchResponse,
  type MatchResult,
  type MatchStatus,
  type Nationality,
  type RuleNode,
  type StudentProfile,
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

// ---------- citizenship / nationality ----------
// The data uses many labels ("Permanent Resident", "Malaysian", "International Student (ASEAN citizen)", ...).
// Each label is parsed into one rule; a label we can't read is "unknown", never a match.
type CitizenRule =
  | { kind: "any" }
  | { kind: "sc" }
  | { kind: "pr"; conditional: boolean } // conditional: e.g. "PR with at least one parent who is a Singapore Citizen"
  | { kind: "intl_any" }
  | { kind: "nationality"; countries: Nationality[]; fuzzy: boolean } // fuzzy: "... citizen or ethnicity"
  | { kind: "asean" }
  | { kind: "asia" }
  | { kind: "unknown" };

const DEMONYMS: [RegExp, Nationality][] = [
  [/malaysian?/, "Malaysia"],
  [/indonesian?/, "Indonesia"],
  [/sri lanka(n)?/, "Sri Lanka"],
  [/chinese|\bchina\b/, "China"],
  [/\bindian?\b/, "India"],
  [/bangladesh(i)?/, "Bangladesh"],
  [/brunei(an)?/, "Brunei"],
  [/cambodian?/, "Cambodia"],
  [/\blao(s|tian)?\b/, "Laos"],
  [/myanmar|burmese/, "Myanmar"],
  [/philippines|filipino/, "Philippines"],
  [/thai(land)?/, "Thailand"],
  [/vietnam(ese)?/, "Vietnam"],
  [/timor/, "Timor-Leste"],
];

export function parseCitizenship(label: string): CitizenRule {
  const l = label.toLowerCase().trim();
  if (l === "any") return { kind: "any" };
  if (l.includes("permanent resident") || l === "pr" || l === "singapore pr") return { kind: "pr", conditional: l.includes("(") };
  if (l === "singapore citizen" || l === "singaporean" || l === "citizen" || l === "singapore citizens") return { kind: "sc" };
  const foreign = /international|citizen|national|foreign/.test(l) || l === "malaysian" || l === "asean";
  if (!foreign) return { kind: "unknown" }; // e.g. "Indian" on its own is probably a race, not a nationality
  if (/asean/.test(l)) return { kind: "asean" };
  if (/\basian?\b/.test(l)) return { kind: "asia" };
  const countries = DEMONYMS.filter(([re]) => re.test(l)).map(([, c]) => c);
  if (countries.length) return { kind: "nationality", countries, fuzzy: l.includes("ethnicity") };
  if (l === "international student" || l === "international students" || l === "foreigner" || l === "international") {
    return { kind: "intl_any" };
  }
  return { kind: "unknown" };
}

const ASIAN: readonly string[] = [...ASEAN_NATIONALITIES, ...OTHER_ASIAN_NATIONALITIES, "Other Asian country"];

/** true = meets, false = doesn't, null = can't tell (e.g. nationality not given). */
function matchCitizenRule(r: CitizenRule, p: StudentProfile): Tri {
  const c = p.citizenship;
  const n = p.nationality ?? null;
  switch (r.kind) {
    case "any":
      return true;
    case "sc":
      return c === "Singapore Citizen";
    case "pr":
      return c === "Singapore Permanent Resident" ? (r.conditional ? null : true) : false;
    case "intl_any":
      return c === "International Student";
    case "unknown":
      return null;
  }
  if (c !== "International Student") return false;
  if (n == null) return null;
  if (r.kind === "asean") return (ASEAN_NATIONALITIES as readonly string[]).includes(n);
  if (r.kind === "asia") return ASIAN.includes(n);
  if (r.countries.includes(n)) return true;
  return r.fuzzy ? null : false;
}

/** OR over the award's labels, three-valued. */
export function matchCitizenship(labels: string[], p: StudentProfile): Tri {
  const tri = labels.map((l) => matchCitizenRule(parseCitizenship(l), p));
  if (tri.includes(true)) return true;
  return tri.includes(null) ? null : false;
}

// ---------- housing ----------
// The form has "HDB 1-2 room"; awards say "HDB 1-room", "HDB 2-room", ... Compare by room type.
function housingTypes(label: string): string[] | null {
  const l = label.toLowerCase();
  if (l.includes("private")) return ["private"];
  if (!l.includes("hdb")) return null;
  const out = [...l.matchAll(/(\d)/g)].map((m) => `hdb-${m[1]}`);
  if (l.includes("executive")) out.push("hdb-exec");
  return out.length ? out : null;
}

function matchHousing(allowed: string[], mine: string): Tri {
  if (allowed.some((a) => a.toUpperCase() === "ANY")) return true;
  const ok = new Set<string>();
  for (const a of allowed) {
    const t = housingTypes(a);
    if (!t) return null; // a label we can't read
    t.forEach((x) => ok.add(x));
  }
  const m = housingTypes(mine);
  if (!m) return null;
  const hits = m.filter((x) => ok.has(x)).length;
  return hits === m.length ? true : hits === 0 ? false : null; // "HDB 1-2 room" vs "HDB 1-room only" can't be told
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
    case "course_cluster":
      return p.course_cluster ?? null;
    case "gpa":
      return p.gpa ?? null;
    default:
      return null; // holds_award: not on the form -> unknown
  }
}

interface Trace {
  reasons: string[];
  missing: string[];
  skipped: OptionalField[]; // optional questions the student left blank that this award depends on
}

/** Optional form questions. If the student skips one, awards that depend on it are left out (hidden),
 *  not shown as needs info. Gaps in the award data itself still give needs info. */
export const OPTIONAL_FIELDS = ["gender", "nationality", "race", "first_degree", "housing_type", "course_cluster", "gpa"] as const;
export type OptionalField = (typeof OPTIONAL_FIELDS)[number];
const isOptional = (f: string): f is OptionalField => (OPTIONAL_FIELDS as readonly string[]).includes(f);

function evalCondition(c: Condition, p: StudentProfile, pci: number | null, t: Trace): Tri {
  const actual = profileValue(c.field, p, pci);
  if (actual == null) {
    if (isOptional(c.field)) t.skipped.push(c.field);
    else t.missing.push(`${describe(c)} (we don't know yours)`);
    return null;
  }
  let ok: boolean;
  if (c.op === "in" && (c.field === "citizenship" || c.field === "housing_type")) {
    const list = (Array.isArray(c.value) ? c.value : [c.value]).map(String);
    const tri = c.field === "citizenship" ? matchCitizenship(list, p) : matchHousing(list, String(actual));
    if (tri == null) {
      if (c.field === "citizenship" && nationalitySkipped(list, p)) t.skipped.push("nationality");
      else t.missing.push(`${describe(c)} (can't tell from your answers)`);
      return null;
    }
    ok = tri;
  } else if (c.op === "in") {
    const list = (Array.isArray(c.value) ? c.value : [c.value]).map(String);
    ok = list.includes("ANY") || list.map((x) => x.toLowerCase()).includes(String(actual).toLowerCase());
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
  const mark = t.skipped.length;
  const kids = (g.all ?? g.any ?? []).map((k) => evalNode(k, p, pci, t));
  if (g.all) {
    if (kids.includes(false)) return false;
    return kids.includes(null) ? null : true;
  }
  if (kids.includes(true)) {
    t.skipped.length = mark; // another branch already qualifies: the skipped answer didn't matter
    return true;
  }
  return kids.includes(null) ? null : false;
}

const lowConfidence = (a: AwardRecord, field: string) =>
  a.confidence_by_field[field] != null && a.confidence_by_field[field] < CONFIDENCE_GATE;

function checkList(
  label: string,
  recordValues: string[] | null,
  mine: string | null,
  t: Trace,
  opts: {
    nullIsUnknown: boolean;
    normalise?: (s: string) => string;
    unsure?: boolean;
    short?: boolean;
    optional?: OptionalField; // set for optional questions: blank -> award hidden
  },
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
    if (opts.optional) {
      t.skipped.push(opts.optional);
      return null;
    }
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

/** An international student who skipped nationality, on an award whose labels we can all read:
 *  the only thing we can't tell is their nationality, which they chose not to give. */
const nationalitySkipped = (labels: string[], p: StudentProfile) =>
  p.citizenship === "International Student" && !p.nationality && labels.every((l) => parseCitizenship(l).kind !== "unknown");

interface Evaluation {
  result: MatchResult;
  hiddenBy: OptionalField[]; // non-empty = left out because the student skipped these optional questions
}

function evaluate(a: AwardRecord, p: StudentProfile, pci: number | null): Evaluation {
  const t: Trace = { reasons: [], missing: [], skipped: [] };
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

  // 2. Citizenship and nationality: critical, so "not stated" means needs info.
  const cit = a.citizenship;
  if (cit == null || lowConfidence(a, "citizenship")) {
    t.missing.push("Citizenship rules aren't clear on the source page");
    checks.push(null);
  } else if (p.citizenship == null) {
    t.missing.push(`Citizenship: open to ${cit.join(", ")} (you didn't say)`);
    checks.push(null);
  } else {
    const ok = matchCitizenship(cit, p);
    if (ok == null) {
      if (nationalitySkipped(cit, p)) t.skipped.push("nationality");
      else t.missing.push(`Citizenship: open to ${cit.join(", ")} (can't tell if that includes you)`);
    } else t.reasons.push(`${ok ? "✓" : "✗"} Citizenship: ${cit.join(", ")}`);
    checks.push(ok);
  }

  // 2b. Gender: only some awards restrict it (e.g. female-only).
  if (a.gender?.length) {
    const who = a.gender.join(" or ");
    if (p.gender == null) {
      t.skipped.push("gender");
      checks.push(null);
    } else {
      const ok = a.gender.includes(p.gender);
      t.reasons.push(`${ok ? "✓" : "✗"} Only for ${who} students`);
      checks.push(ok);
    }
  }

  // 3. Programme: not stated on the source = unknown (needs info), never "meets".
  //    Year, enrolment and course cluster: only checked when the source states them.
  checks.push(
    checkList("Programme", a.programmes, p.programme, t, {
      nullIsUnknown: true,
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
  if (a.course_clusters?.length) {
    checks.push(
      checkList("Course cluster", a.course_clusters, p.course_cluster ?? null, t, {
        nullIsUnknown: false,
        optional: "course_cluster",
        unsure: lowConfidence(a, "course_clusters"),
      }),
    );
  }
  if (a.enrolment_status && a.enrolment_status !== "ANY") {
    checks.push(checkList("Enrolment", [a.enrolment_status], p.enrolment_status, t, { nullIsUnknown: false }));
  }

  // 4. Race: only community bursaries restrict it.
  if (a.race && a.race.length) {
    checks.push(checkList("Community bursary for", a.race, p.race, t, { nullIsUnknown: false, optional: "race" }));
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
  // Skipped an optional question this award depends on (and nothing already rules it out): leave it out.
  const hiddenBy = status === "needs_info" ? [...new Set(t.skipped)] : [];
  return {
    result: { award_id: a.id, status, score: score(a, status), reasons: t.reasons, missing: t.missing },
    hiddenBy,
  };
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

const TIER: Record<MatchStatus, number> = { likely_meets: 0, needs_info: 1, does_not_meet: 2 };

/** Every likely_meets before every needs_info (whatever the bond or amount), then by score. */
export function rank(results: MatchResult[]): MatchResult[] {
  return [...results].sort((x, y) => TIER[x.status] - TIER[y.status] || y.score - x.score);
}

export function mockMatch(profile: StudentProfile, awards: AwardRecord[]): MatchResponse {
  const pci = computePci(profile);
  const evals = awards.map((a) => evaluate(a, profile, pci));
  const hidden = evals.filter((e) => e.hiddenBy.length);
  const shown = evals.filter((e) => !e.hiddenBy.length).map((e) => e.result);
  const count = (s: MatchStatus) => shown.filter((r) => r.status === s).length;
  const hidden_by_field: Partial<Record<OptionalField, number>> = {};
  for (const e of hidden) for (const f of e.hiddenBy) hidden_by_field[f] = (hidden_by_field[f] ?? 0) + 1;
  const results = rank(shown.filter((r) => r.status !== "does_not_meet"));
  const byId = new Map(awards.map((a) => [a.id, a]));
  return {
    pci_monthly_sgd: pci,
    results,
    counts: {
      checked: evals.length,
      likely_meets: count("likely_meets"),
      needs_info: count("needs_info"),
      does_not_meet: count("does_not_meet"),
      hidden: hidden.length,
      hidden_by_field,
    },
    awards: Object.fromEntries(results.map((r) => [r.award_id, byId.get(r.award_id)!])),
    engine: "mock",
  };
}
