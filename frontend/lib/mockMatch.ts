// The frontend's rules engine: the same rules as backend/scholaria/rules/evaluator.py (test_parity
// checks they agree award by award). Used when the backend isn't running or can't be reached.
// Callers pass a sanitised profile (lib/profile.ts) and normalised awards (lib/awardData.ts).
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
  type MoeTier,
  type MoeTiers,
  type Nationality,
  type ProgrammeClusters,
  type RankingRules,
  type RuleNode,
  type StudentProfile,
} from "./types";
import { mergeRules, rankFactors, yearlyAmount } from "./ranking";

type Tri = boolean | null;

export const CONFIDENCE_GATE = 0.6;
export const TODAY = "2026-12-07"; // fixed for the demo so deadline badges are reproducible

/** Some community bursaries (SINDA) cap income after employee CPF. We don't ask for it, so it is
 *  estimated as 80% of gross; same as nett_pci in backend/scholaria/rules/fields.py. */
export const NETT_FACTOR = 0.8;
export const nettPci = (pci: number | null): number | null => (pci == null ? null : Math.round(pci * NETT_FACTOR * 100) / 100);

export function computePci(p: Pick<StudentProfile, "monthly_household_income_sgd" | "household_size">): number | null {
  const income = p.monthly_household_income_sgd;
  const size = p.household_size;
  if (income == null || size == null || size <= 0 || income < 0) return null;
  return Math.round((income / size) * 100) / 100;
}

const money = (n: number) => `S$${n.toLocaleString("en-SG", { maximumFractionDigits: 0 })}`;

const FIELD_LABELS: Record<string, string> = {
  pci_monthly_sgd: "Per capita household income",
  nett_pci_monthly_sgd: "Nett per capita household income",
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

export function describe(c: Condition): string {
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
    case "nett_pci_monthly_sgd":
      return nettPci(pci);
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

const lowConfidence = (a: AwardRecord, field: string) => {
  const c = a.confidence_by_field?.[field];
  return c != null && c < CONFIDENCE_GATE;
};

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
  const ok = values.map((v) => v.toLowerCase()).includes(norm(mine).toLowerCase());
  if (opts.short) t.reasons.push(ok ? `✓ ${label}: yours is eligible` : `✗ ${label}: yours isn't one of the ${shown(recordValues)}`);
  else t.reasons.push(`${ok ? "✓" : "✗"} ${label}: ${shown(recordValues)}`);
  return ok;
}

// ---------- course clusters ----------
// SIT groups programmes into clusters. Labels differ between pages and the form ("ICT", "Infocomm
// Technology", "Information and Communications Technology"), so both sides are mapped to one name.
// The aliases and the programme -> cluster lookup live in data/programme_clusters.json, shared with the backend.
const clusterKey = (label: string) =>
  label.toLowerCase().replace(/&/g, " and ").replace(/,/g, " ").replace(/\bcluster\b/g, " ").replace(/\s+/g, " ").trim();

export function normaliseCluster(label: string, table?: ProgrammeClusters | null): string {
  if (label.trim().toUpperCase() === "ANY") return "ANY";
  return table?.cluster_aliases[clusterKey(label)] ?? label.trim();
}

const sameCluster = (x: string, y: string) => clusterKey(x) === clusterKey(y);

/** The cluster(s) of a programme, or null if we can't tell (see data/programme_clusters.json "match"). */
export function clustersForProgramme(
  university: string | null,
  programme: string | null,
  table: ProgrammeClusters | null | undefined,
): string[] | null {
  const rules = university && table?.universities[university];
  if (!rules || !programme) return null;
  const l = programme.toLowerCase();
  if (l.startsWith("master")) return null;
  return rules.find((r) => r.keywords.some((k) => l.includes(k)))?.clusters ?? null;
}

/** An award's programme names in the form's spelling (data/programmes.json), for the student's university:
 *  "Bachelor of Engineering with Honours in Civil Engineering" -> "Civil Engineering", "Allied Health" -> its
 *  programmes. Names without an alias stay as they are. Same as expand_programmes in the backend. */
export function expandProgrammes(
  programmes: string[] | null,
  university: string | null,
  table: ProgrammeClusters | null | undefined,
): string[] | null {
  if (programmes == null) return null;
  const aliases = (university && table?.programme_aliases?.[university]) || {};
  const out: string[] = [];
  for (const v of programmes) for (const c of aliases[v.toLowerCase()] ?? [v]) if (!out.includes(c)) out.push(c);
  return out;
}

/** The student's cluster: the one they picked, else worked out from their programme, else null (skipped). */
function studentClusters(p: StudentProfile, table: ProgrammeClusters | null | undefined) {
  if (p.course_cluster) return { clusters: [normaliseCluster(p.course_cluster, table)], derived: false };
  const derived = clustersForProgramme(p.university, p.programme, table);
  return derived ? { clusters: derived, derived: true } : null;
}

/** Open to any programme in its clusters: programmes not named, clusters named, and the page doesn't
 *  say "selected" programmes (those stay needs info even for a student in the right cluster). */
export function clusterOnly(a: AwardRecord): boolean {
  if (a.programmes != null || !a.course_clusters?.length) return false;
  return !(a.warnings ?? []).some((w) => /\bselected\b/i.test(w) && /programme/i.test(w));
}

/** An international student who skipped nationality, on an award whose labels we can all read:
 *  the only thing we can't tell is their nationality, which they chose not to give. */
const nationalitySkipped = (labels: string[], p: StudentProfile) =>
  p.citizenship === "International Student" && !p.nationality && labels.every((l) => parseCitizenship(l).kind !== "unknown");

export interface Evaluation {
  result: MatchResult;
  hiddenBy: OptionalField[]; // non-empty = left out because the student skipped these optional questions
}

// ---------- MOE government bursary tiers (data/moe_bursary_tiers.json) ----------
/** The student's tier: GHI or PCI within a tier's range, best tier wins. null = can't tell. */
export function studentTier(p: StudentProfile, pci: number | null, moe?: MoeTiers | null): MoeTier | null {
  if (!moe) return null;
  const ghi = p.monthly_household_income_sgd != null && p.monthly_household_income_sgd >= 0 ? p.monthly_household_income_sgd : null;
  const first = (v: number | null, key: "pci_max" | "ghi_max") =>
    v == null ? null : (moe.tiers.find((t) => v <= t[key])?.tier ?? null);
  const byPci = first(pci, "pci_max");
  const byGhi = first(ghi, "ghi_max");
  const known = ([[byPci, "pci"], [byGhi, "ghi"]] as const).filter(([t]) => t != null) as [number, "pci" | "ghi"][];
  let tier: number | null = null;
  let basis: "pci" | "ghi" | null = null;
  if (known.length) [tier, basis] = known.reduce((x, y) => (y[0] < x[0] ? y : x)); // PCI wins a tie
  else if (pci == null) return null;
  return {
    tier,
    basis,
    eligible: tier != null,
    pci_monthly_sgd: pci,
    ghi_monthly_sgd: ghi,
    academic_year: moe.academic_year ?? null,
    source_url: moe.source_url ?? null,
    // HECB/HEB are for Singapore Citizens only: the page doesn't show a PR or international student a
    // "MOE bursary tier" (the band is still used for need-based donor awards).
    government_bursaries: p.citizenship == null ? null : p.citizenship === "Singapore Citizen",
  };
}

const INCOME_FIELDS = ["pci_monthly_sgd", "nett_pci_monthly_sgd", "ghi_monthly_sgd"];

function hasIncomeRule(n: RuleNode | null | undefined): boolean {
  if (!n) return false;
  if ("field" in n) return INCOME_FIELDS.includes(n.field);
  return (n.all ?? n.any ?? []).some(hasIncomeRule);
}

/** Need-based with no stated income number (see need_based_text in the JSON). */
export function needBased(a: AwardRecord, moe?: MoeTiers | null): boolean {
  if (!moe || hasIncomeRule(a.eligibility)) return false;
  const match = new RegExp(moe.need_based_text.match, "i");
  const soft = new RegExp(moe.need_based_text.soft, "i");
  return [...(a.warnings ?? []), ...(a.merit_requirements ?? [])].some((t) => match.test(t) && !soft.test(t));
}

/** A bursary whose page gives no income limit: we can't say "likely" (needs info instead). */
export const unpublishedIncomeLimit = (a: AwardRecord): boolean => a.type === "bursary" && !hasIncomeRule(a.eligibility);

/** A government bursary with the dollar amount for the student's tier and study mode filled in (a copy);
 *  any other award unchanged. Same as with_tier_amount in backend/scholaria/rules/moe.py. */
export function withTierAmount(a: AwardRecord, p: StudentProfile, tier: MoeTier | null, moe?: MoeTiers | null): AwardRecord {
  const byMode = moe?.government_bursaries?.awards?.[a.id];
  if (!byMode || !tier?.tier || tier.government_bursaries !== true) return a;
  const mode = p.enrolment_status ?? "full-time";
  const value = byMode[mode]?.[String(tier.tier)];
  if (value == null) return a;
  const note = `${moe?.academic_year ?? "AY2026"} amount for MOE bursary Tier ${tier.tier} (${mode})`;
  return { ...a, amount: { ...(a.amount ?? {}), value, currency: "SGD", basis: "per_year", note } } as AwardRecord;
}

// ---------- application windows ----------
const STALE_AFTER_DAYS = 365; // a window that closed over a year ago, with no newer one published, is over

/** The last published window closed more than a year ago (e.g. "EA University Bursary 2025"). */
export function staleWindow(a: AwardRecord, today: string): boolean {
  const dl = a.application_deadline;
  if (!dl) return false;
  const cutoff = new Date(`${today}T00:00:00Z`);
  cutoff.setUTCDate(cutoff.getUTCDate() - STALE_AFTER_DAYS);
  return dl < cutoff.toISOString().slice(0, 10);
}

/** A Year-1-only award (applied for at admission) whose window has closed: ranked last. */
export const closedForIntake = (a: AwardRecord, today: string): boolean =>
  !!a.application_deadline && a.application_deadline < today && a.study_year?.length === 1 && a.study_year[0] === 1;

// ---------- special cases a profile can't settle (same patterns as backend/scholaria/rules/evaluator.py) ----------
const PATHWAY_RX = /work-study (degree|pathway)/i;
const EMERGENCY_RX = /emergenc|unforeseen|sudden (financial|hardship|difficult)|relief (fund|grant)|\bcrisis\b|hardship grant/i;
const OVERSEAS_NAME_RX = /\b(exchange|overseas|immersion|internship|global mobility|study mission|study trip)\b/i;
export const OVERSEAS_MISSING = "For an overseas programme (exchange, internship or immersion): apply once you have a place on one";
export const PATHWAY_MISSING = "Only for the Work-Study Degree pathway: check that your programme is on it";
export const EMERGENCY_MISSING =
  "Emergency fund for a sudden financial crisis (such as a parent losing their job): apply if that happens";
const awardTexts = (a: AwardRecord) => [a.name ?? "", ...(a.warnings ?? []), ...Object.values(a.evidence_by_field ?? {})];
export const pathwayOnly = (a: AwardRecord) => awardTexts(a).some((t) => PATHWAY_RX.test(t));
export const emergencyFund = (a: AwardRecord) => awardTexts(a).some((t) => EMERGENCY_RX.test(t));
/** Funds an exchange, overseas internship or immersion trip: only useful once the student has a place. */
export const overseasProgramme = (a: AwardRecord) =>
  OVERSEAS_NAME_RX.test(a.name ?? "") || (a.warnings ?? []).some((w) => w.toLowerCase().includes("for an overseas programme"));

const needBonus = (tier: MoeTier | null, moe?: MoeTiers | null) =>
  tier?.tier && moe ? (moe.need_score_by_tier[String(tier.tier)] ?? 0) : 0;

export function evaluate(
  a: AwardRecord,
  p: StudentProfile,
  pci: number | null,
  table?: ProgrammeClusters | null,
  moe?: MoeTiers | null,
  tier: MoeTier | null = null,
  rules: RankingRules = mergeRules(null),
): Evaluation {
  const t: Trace = { reasons: [], missing: [], skipped: [] };
  const checks: Tri[] = [];

  // 0. A window that closed over a year ago with no newer one published: the award is over.
  if (staleWindow(a, TODAY)) {
    t.reasons.push(`✗ Applications closed on ${a.application_deadline} and no newer round is published`);
    checks.push(false);
  }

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
  } else if (cit.some((c) => c.toUpperCase() === "ANY")) {
    // Open to everyone: passes whether or not the student said.
    t.reasons.push("✓ Open to any citizenship");
    checks.push(true);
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
  //    Exception: the award is open to any programme in named course clusters ("any Engineering
  //    programme"): then the course-cluster check below decides instead.
  //    Year, enrolment and course cluster: only checked when the source states them.
  if (!clusterOnly(a)) {
    checks.push(
      checkList("Programme", expandProgrammes(a.programmes, p.university, table), p.programme, t, {
        nullIsUnknown: true,
        unsure: lowConfidence(a, "programmes"),
        short: true,
      }),
    );
  }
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
  if (a.course_clusters?.length && !lowConfidence(a, "course_clusters")) {
    const allowed = a.course_clusters.map((c) => normaliseCluster(c, table));
    if (!allowed.includes("ANY")) {
      const mine = studentClusters(p, table);
      if (!mine) {
        t.skipped.push("course_cluster"); // no cluster picked and none can be worked out from the programme
        checks.push(null);
      } else {
        const hits = mine.clusters.filter((c) => allowed.some((x) => sameCluster(x, c))).length;
        const ok: Tri = hits === mine.clusters.length ? true : hits === 0 ? false : null;
        const yours = `${mine.clusters.join(" / ")}${mine.derived ? " (from your programme)" : ""}`;
        if (ok == null) t.missing.push(`Course cluster: for ${allowed.join(", ")}; your programme is listed under ${yours}`);
        else t.reasons.push(`${ok ? "✓" : "✗"} Course cluster: for ${allowed.join(", ")}; yours is ${yours}`);
        checks.push(ok);
      }
    }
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

  // 5b. Income limit not published. A need-based award uses the MOE bursary tiers as a guide, and any
  //     bursary without an income rule stays needs info: we can't call it likely without the limit.
  const isNeed = needBased(a, moe);
  if (isNeed) {
    if (tier == null) t.missing.push("Need-based: household income and size (to place you in an MOE bursary tier)");
    else if (!tier.eligible)
      t.missing.push(
        "Need-based: your household income is above the MOE bursary tiers, so you're unlikely to qualify (based on MOE tiers)",
      );
    else
      t.missing.push(
        `Need-based, income limit not published: you're in MOE bursary Tier ${tier.tier}, so you may qualify (based on MOE tiers)`,
      );
    checks.push(null);
  } else if (unpublishedIncomeLimit(a)) {
    t.missing.push("Income limit not published on the official page");
    checks.push(null);
  }

  // 5c. Restrictions the form can't check: a study pathway (Work-Study Degree), or an emergency fund
  //     meant for a sudden crisis. Never "likely" for an ordinary profile; ranked low (ranking.ts).
  if (pathwayOnly(a)) {
    t.missing.push(PATHWAY_MISSING);
    checks.push(null);
  }
  if (emergencyFund(a)) {
    t.missing.push(EMERGENCY_MISSING);
    checks.push(null);
  }
  if (overseasProgramme(a)) {
    t.missing.push(OVERSEAS_MISSING);
    checks.push(null);
  }

  // 6. Subjective merit: always decided by the provider.
  if (a.merit_requirements?.length) {
    t.missing.push(`Merit-based (${a.merit_requirements.join(", ")}), assessed by the provider`);
    checks.push(null);
  }

  const status: MatchStatus = checks.includes(false) ? "does_not_meet" : checks.includes(null) ? "needs_info" : "likely_meets";
  // Skipped an optional question this award depends on (and nothing already rules it out): leave it out.
  const hiddenBy = status === "needs_info" ? [...new Set(t.skipped)] : [];
  const [pts, factors] = rankFactors(a, p, status, t.reasons, t.missing, isNeed ? needBonus(tier, moe) : 0, tier, rules, TODAY);
  return {
    result: {
      award_id: a.id,
      status,
      score: status !== "does_not_meet" ? pts : 0,
      reasons: t.reasons,
      missing: t.missing,
      rank_factors: status !== "does_not_meet" ? factors : [],
    },
    hiddenBy,
  };
}

const TIER: Record<MatchStatus, number> = { likely_meets: 0, needs_info: 1, does_not_meet: 2 };
const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);

/** Every likely_meets before every needs_info, then points (data/ranking_rules.json), then yearly amount, then name.
 *  Go after everything else: Year-1-only awards whose window has closed (the student can't apply now) and
 *  `lastIds` (baseline subsidies such as MOE Tuition Grant, which almost every student already gets). */
export function rank(results: MatchResult[], awards: Map<string, AwardRecord>, lastIds: string[] = []): MatchResult[] {
  const last = (a: AwardRecord) => Number(closedForIntake(a, TODAY) || lastIds.includes(a.id));
  return [...results].sort((x, y) => {
    const a = awards.get(x.award_id)!;
    const b = awards.get(y.award_id)!;
    return (
      last(a) - last(b) ||
      TIER[x.status] - TIER[y.status] ||
      y.score - x.score ||
      (yearlyAmount(b) ?? 0) - (yearlyAmount(a) ?? 0) ||
      cmp(a.name, b.name) ||
      cmp(x.award_id, y.award_id)
    );
  });
}

/** `programmeClusters` = data/programme_clusters.json; without it the cluster can't be worked out from the programme.
 *  `moeTiers` = data/moe_bursary_tiers.json; without it need-based awards aren't checked against income. */
export function mockMatch(
  profile: StudentProfile,
  awards: AwardRecord[],
  programmeClusters?: ProgrammeClusters | null,
  moeTiers?: MoeTiers | null,
  rankingRules?: Partial<RankingRules> | null,
): MatchResponse {
  const pci = computePci(profile);
  const tier = studentTier(profile, pci, moeTiers);
  const rules = mergeRules(rankingRules);
  awards = awards.map((a) => withTierAmount(a, profile, tier, moeTiers)); // HECB/HEB: the tier's amount
  const evals = awards.map((a) => evaluate(a, profile, pci, programmeClusters, moeTiers, tier, rules));
  const hidden = evals.filter((e) => e.hiddenBy.length);
  const shown = evals.filter((e) => !e.hiddenBy.length).map((e) => e.result);
  const count = (s: MatchStatus) => shown.filter((r) => r.status === s).length;
  const hidden_by_field: Partial<Record<OptionalField, number>> = {};
  for (const e of hidden) for (const f of e.hiddenBy) hidden_by_field[f] = (hidden_by_field[f] ?? 0) + 1;
  const byId = new Map(awards.map((a) => [a.id, a]));
  const results = rank(shown.filter((r) => r.status !== "does_not_meet"), byId, rules.baseline_subsidy.ids);
  return {
    pci_monthly_sgd: pci,
    moe_tier: tier,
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
