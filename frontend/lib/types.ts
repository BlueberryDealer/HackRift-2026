// TypeScript mirror of AwardRecord in scripts/award_schema.py (docs/spec.md §5).
// Keep in sync with the Python schema: the backend and database use the same shape.
//
// Conventions: null = unknown (never "no restriction"); ["ANY"] = the source
// explicitly says anyone qualifies.

export const UNIVERSITIES = ["NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS"] as const;
export type University = (typeof UNIVERSITIES)[number];
export type Institution = University | "ANY";

export type AwardType = "scholarship" | "bursary" | "grant";
export type Basis = "per_year" | "one_off" | "per_semester" | "per_month" | "tuition_based" | "other";
export type Op = "<" | "<=" | ">" | ">=" | "==" | "in";

export interface Condition {
  field: string;
  op: Op;
  value: number | string | boolean | string[] | number[];
}
export interface Group {
  all?: RuleNode[] | null;
  any?: RuleNode[] | null;
}
export type RuleNode = Condition | Group;

export interface Amount {
  value: number | null;
  currency: "SGD";
  basis: Basis | null;
  note: string | null;
}

export interface AwardRecord {
  id: string;
  name: string;
  institution: Institution;
  institutions: University[] | null;
  provider: string | null;
  type: AwardType;
  source_url: string;
  source_retrieved_at: string;
  conditions_url: string | null;
  academic_year: string | null;
  application_open: string | null;
  application_deadline: string | null;
  application_url: string | null;
  amount: Amount | null;
  duration_years: number | null;
  citizenship: string[] | null;
  programmes: string[] | null;
  course_clusters: string[] | null;
  study_year: number[] | null;
  enrolment_status: "full-time" | "part-time" | "ANY" | null;
  race: string[] | null;
  eligibility: RuleNode | null;
  merit_requirements: string[] | null;
  bond_years: number | null;
  stacking: { allowed_with_other_awards: boolean | null; note: string | null } | null;
  required_documents: string[] | null;
  review_status: "needs_review" | "approved";
  warnings: string[];
  evidence_by_field: Record<string, string>;
  confidence_by_field: Record<string, number>;
}

// ---------- the one-page form ----------
export const CITIZENSHIPS = ["Singapore Citizen", "Singapore Permanent Resident", "International Student"] as const;
export type Citizenship = (typeof CITIZENSHIPS)[number];

export const RACES = ["Chinese", "Malay", "Indian", "Eurasian", "Other"] as const;
export const HOUSING_TYPES = ["HDB 1-2 room", "HDB 3 room", "HDB 4 room", "HDB 5 room / Executive", "Private property"] as const;

/** Every field is optional: a missing answer makes rules that need it "needs info", never "eligible". */
export interface StudentProfile {
  university: University | null;
  programme: string | null; // exact name from the uni's programme list, or null if not listed
  study_year: number | null;
  citizenship: Citizenship | null;
  enrolment_status: "full-time" | "part-time" | null;
  monthly_household_income_sgd: number | null;
  household_size: number | null;
  first_degree: boolean | null;
  housing_type: string | null;
  race: string | null; // optional; only used for community bursaries
}

// ---------- the contract the FastAPI POST /match should return ----------
export type MatchStatus = "likely_meets" | "needs_info" | "does_not_meet";

export interface MatchResult {
  award_id: string;
  status: MatchStatus;
  score: number;
  reasons: string[]; // why it meets / doesn't meet
  missing: string[]; // what we'd need to know to decide
}

export interface MatchResponse {
  pci_monthly_sgd: number | null;
  results: MatchResult[]; // sorted best first; top 5 = first 5 that aren't does_not_meet
  awards: Record<string, AwardRecord>; // records referenced in results (the backend may return these or the frontend fetches them)
  engine: "mock" | "backend";
}

export interface FormOptions {
  programmes: Record<University, string[]>;
}
