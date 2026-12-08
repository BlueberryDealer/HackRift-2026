// Award record normalising: every record is checked and repaired once, when the data is loaded.
// Mirror of backend/scholaria/normalise.py (normalise_award); test_parity checks both give the same
// records for backend/tests/fixtures/odd_awards.json. Pure (no file access), so tests and the parity
// dump can use it directly.
//
// - A record without a usable id, name, institution, type or official link is dropped.
// - A field with the wrong shape becomes unknown (null), never "no restriction", so bad data can only
//   make an award a possible match, never likely eligible.
// - A rule tree we can't read becomes an empty group marked low-confidence ("rules are unclear").
// - warnings, evidence_by_field and confidence_by_field are always present (empty when missing).
import { UNIVERSITIES, type AwardRecord, type Basis, type RuleNode } from "./types";

const INSTITUTIONS: readonly string[] = [...UNIVERSITIES, "ANY"];
const TYPES: readonly string[] = ["scholarship", "bursary", "grant"];
const BASES: readonly string[] = ["per_year", "one_off", "per_semester", "per_month", "tuition_based", "other"];
const ENROLMENT: readonly string[] = ["full-time", "part-time", "ANY"];
const OPS: readonly string[] = ["<", "<=", ">", ">=", "==", "in"];
const GENDERS: readonly string[] = ["female", "male"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A rule tree that can't be read: an empty group, gated by confidence 0. */
export const UNREADABLE_RULES: RuleNode = { all: [] };

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const nonneg = (v: unknown): number | null => {
  const n = num(v);
  return n != null && n >= 0 ? n : null;
};
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const date = (v: unknown): string | null => (typeof v === "string" && DATE.test(v) ? v : null);

/** A list of strings (other items dropped). A single string becomes a one-item list. */
function strList(v: unknown): string[] | null {
  if (typeof v === "string") return v.trim() ? [v] : null;
  if (!Array.isArray(v)) return null;
  return v.filter((x): x is string => typeof x === "string" && !!x.trim());
}

/** True if `n` is a rule tree the matcher can read. */
export function isRuleNode(n: unknown): n is RuleNode {
  if (!isObj(n)) return false;
  if ("field" in n) {
    if (typeof n.field !== "string" || !OPS.includes(n.op as string) || !("value" in n)) return false;
    const v = n.value;
    if (Array.isArray(v)) return v.every((x) => typeof x === "string" || num(x) != null);
    return typeof v === "string" || typeof v === "boolean" || num(v) != null;
  }
  const kids = n.all != null ? n.all : n.any;
  return Array.isArray(kids) && kids.every(isRuleNode);
}

function amount(v: unknown): AwardRecord["amount"] {
  if (!isObj(v)) return null;
  const value = num(v.value);
  return {
    value: value != null && value > 0 ? value : null,
    currency: "SGD",
    basis: BASES.includes(v.basis as string) ? (v.basis as Basis) : null,
    note: str(v.note),
  };
}

function stacking(v: unknown): AwardRecord["stacking"] {
  if (!isObj(v)) return null;
  const allowed = v.allowed_with_other_awards;
  return { allowed_with_other_awards: typeof allowed === "boolean" ? allowed : null, note: str(v.note) };
}

/** The record with every field in a shape the matcher and UI can use, or null to drop it. */
export function normaliseAward(raw: unknown): AwardRecord | null {
  if (!isObj(raw)) return null;
  const id = str(raw.id);
  const name = str(raw.name);
  const source = str(raw.source_url);
  if (!id || !name || !source || !INSTITUTIONS.includes(raw.institution as string) || !TYPES.includes(raw.type as string))
    return null;

  const confidence: Record<string, number> = {};
  if (isObj(raw.confidence_by_field))
    for (const [k, v] of Object.entries(raw.confidence_by_field)) if (num(v) != null) confidence[k] = v as number;
  const evidence: Record<string, string> = {};
  if (isObj(raw.evidence_by_field))
    for (const [k, v] of Object.entries(raw.evidence_by_field)) if (typeof v === "string") evidence[k] = v;

  let rules = raw.eligibility as RuleNode | null | undefined;
  if (rules != null && !isRuleNode(rules)) {
    rules = { ...UNREADABLE_RULES };
    confidence.eligibility = 0;
  }

  const studyYear = Array.isArray(raw.study_year)
    ? raw.study_year.filter((y): y is number => num(y) != null && Number.isInteger(y))
    : null;
  const institutions = strList(raw.institutions);
  const gender = (strList(raw.gender) ?? []).filter((g) => GENDERS.includes(g));

  const out = {
    ...raw,
    id,
    name: name.trim(),
    institution: raw.institution,
    institutions: institutions != null ? institutions.filter((u) => (UNIVERSITIES as readonly string[]).includes(u)) : null,
    provider: str(raw.provider),
    type: raw.type,
    source_url: source,
    source_retrieved_at: typeof raw.source_retrieved_at === "string" ? raw.source_retrieved_at : "",
    conditions_url: str(raw.conditions_url),
    academic_year: str(raw.academic_year),
    application_open: date(raw.application_open),
    application_deadline: date(raw.application_deadline),
    application_url: str(raw.application_url),
    amount: amount(raw.amount),
    duration_years: nonneg(raw.duration_years),
    citizenship: strList(raw.citizenship),
    programmes: strList(raw.programmes),
    course_clusters: strList(raw.course_clusters),
    study_year: studyYear,
    enrolment_status: ENROLMENT.includes(raw.enrolment_status as string) ? raw.enrolment_status : null,
    race: strList(raw.race),
    eligibility: rules ?? null,
    merit_requirements: strList(raw.merit_requirements),
    bond_years: nonneg(raw.bond_years),
    stacking: stacking(raw.stacking),
    required_documents: strList(raw.required_documents),
    review_status: raw.review_status === "approved" || raw.review_status === "needs_review" ? raw.review_status : "needs_review",
    warnings: strList(raw.warnings) ?? [],
    evidence_by_field: evidence,
    confidence_by_field: confidence,
  } as AwardRecord;
  if ("gender" in raw || gender.length) out.gender = gender.length ? (gender as AwardRecord["gender"]) : null;
  return out;
}

/** Load-time pass over a whole file: repaired records, plus how many were dropped. */
export function normaliseAwards(records: unknown): { awards: AwardRecord[]; dropped: number } {
  if (!Array.isArray(records)) return { awards: [], dropped: 0 };
  const awards: AwardRecord[] = [];
  let dropped = 0;
  for (const r of records) {
    const a = normaliseAward(r);
    if (a) awards.push(a);
    else dropped++;
  }
  return { awards, dropped };
}
