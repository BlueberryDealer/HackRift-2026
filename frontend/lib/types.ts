// TypeScript mirror of AwardRecord in scripts/award_schema.py (docs/spec.md §5).
// Keep in sync with the Python schema: the backend and database use the same shape.
//
// Conventions: null = unknown (never "no restriction"); ["ANY"] = the source
// explicitly says anyone qualifies.

export const UNIVERSITIES = ["NUS", "NTU", "SMU", "SUTD", "SIT", "SUSS"] as const;
export type University = (typeof UNIVERSITIES)[number];
export type Institution = University | "ANY";

export type AwardType = "scholarship" | "bursary" | "grant";

/** The results page shows two tabs, each with its own top 5. Grants sit with bursaries.
 *  Mirrored in backend/scholaria/ai/reranker.py (tab_of), which shortlists each tab for the AI. */
export const RESULT_TABS = [
  { key: "bursaries_grants", label: "Bursaries & grants" },
  { key: "scholarships", label: "Scholarships" },
] as const;
export type ResultTab = (typeof RESULT_TABS)[number]["key"];
export const tabOf = (type: AwardType): ResultTab => (type === "scholarship" ? "scholarships" : "bursaries_grants");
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
  gender?: Gender[] | null; // only set when the source restricts by gender; null/missing = not restricted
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

/** Asked only of international students: some awards are for one nationality or region. */
export const ASEAN_NATIONALITIES = [
  "Brunei", "Cambodia", "Indonesia", "Laos", "Malaysia", "Myanmar", "Philippines", "Thailand", "Timor-Leste", "Vietnam",
] as const;
export const OTHER_ASIAN_NATIONALITIES = ["Bangladesh", "China", "India", "Sri Lanka"] as const;
export const NATIONALITIES = [
  ...ASEAN_NATIONALITIES,
  ...OTHER_ASIAN_NATIONALITIES,
  "Other Asian country",
  "Outside Asia",
] as const;
export type Nationality = (typeof NATIONALITIES)[number];

export const GENDERS = ["female", "male"] as const;
export type Gender = (typeof GENDERS)[number];

export const RACES = ["Chinese", "Malay", "Indian", "Eurasian", "Other"] as const;
export const HOUSING_TYPES = ["HDB 1-2 room", "HDB 3 room", "HDB 4 room", "HDB 5 room / Executive", "Private property"] as const;

/** Every field is optional: a missing answer makes rules that need it "needs info", never "eligible". */
export interface StudentProfile {
  university: University | null;
  programme: string | null; // exact name from the uni's programme list, or null if not listed
  study_year: number | null;
  citizenship: Citizenship | null;
  nationality?: Nationality | null; // international students only
  enrolment_status: "full-time" | "part-time" | null;
  monthly_household_income_sgd: number | null;
  household_size: number | null;
  first_degree: boolean | null;
  housing_type: string | null;
  race: string | null; // optional; only used for community bursaries
  gender?: Gender | null; // optional; only used for gender-restricted awards
  course_cluster?: string | null; // optional; only some (SIT) awards name clusters
  gpa?: number | null; // optional; on the student's own uni's scale (SMU rules use 4.0)
  gpa_scale?: number | null; // 4 or 5; null = the university's usual scale (SMU 4, others 5). Ranking only
  highlights?: string | null; // optional free text (CCAs, leadership, volunteering). Only the AI step reads it; never affects eligibility
}

// ---------- the contract the FastAPI POST /match should return ----------
export type MatchStatus = "likely_meets" | "needs_info" | "does_not_meet";

/** One line of the ranking explanation (lib/ranking.ts, backend/scholaria/rules/ranking.py). */
export interface RankFactor {
  label: string;
  points: number;
}

/** data/ranking_rules.json: the points used to rank awards. */
export interface RankingRules {
  status_base: { likely_meets: number; needs_info: number };
  amount: { points_per_1000_a_year: number; max_points: number; covers_tuition: number };
  targeting: { programme: number; course_cluster: number; year_of_study: number; own_university: number; income_test_passed: number };
  bond_per_year: number;
  deadline: { open: number; closed: number };
  merit_competitive: number;
  merit_gpa: { strong_min: number; strong: number; good_min: number; good: number };
  to_confirm: { per_item: number; max_penalty: number };
  not_reviewed: number;
  government_bursary: { points: number; ids: string[] };
  baseline_subsidy: { points: number; ids: string[] };
  special_case: { pathway_only: number; emergency_fund: number; overseas_programme: number };
}

export interface MatchResult {
  award_id: string;
  status: MatchStatus;
  score: number;
  reasons: string[]; // why it meets / doesn't meet
  missing: string[]; // what we'd need to know to decide
  rank_factors?: RankFactor[]; // what moved it up or down in the ranking (rules, not AI)
  ai?: AIReview | null; // set by the backend's Claude step for shortlisted awards
}

/** Claude's view of one shortlisted award, after the backend validated it (backend/scholaria/models.py). */
export interface AIReview {
  fit: "strong" | "good" | "possible" | "weak";
  reason: string;
  soft_criteria: { criterion: string; verdict: "likely_meets" | "unlikely" | "unknown"; reason: string }[];
  missed_rules: { criterion: string; quote: string; verdict: "not_met" | "unclear" }[];
  watch_out: string | null;
  coach?: CoachPlan | null; // the Application Coach's plan, from the same Claude call
  demoted: boolean; // was likely meets; a rule quoted from the source moved it to needs info
}

/** The Application Coach's plan for one award (backend/scholaria/models.py CoachPlan). */
export interface CoachPlan {
  documents: string[];
  essay_tips: string[];
  next_step: string;
}

export interface AIInfo {
  used: boolean;
  model?: string | null;
  cached?: boolean;
  shortlist_size?: number;
  demoted?: number;
  dropped_ids?: number;
  note?: string | null;
  /** Jev guardrail: checked = the student's notes and Claude's text passed Jev; otherwise show `disclaimer`. */
  guardrail?: "checked" | "off" | "unconfigured" | "unavailable";
  disclaimer?: string | null;
}

export interface MatchResponse {
  pci_monthly_sgd: number | null;
  moe_tier?: MoeTier | null;
  /** Only awards that aren't does_not_meet: every likely_meets first, then needs_info. Top 5 = first 5. */
  results: MatchResult[];
  counts: {
    checked: number;
    likely_meets: number;
    needs_info: number;
    does_not_meet: number;
    /** Left out because the student skipped an optional question the award depends on. */
    hidden: number;
    /** How many awards each skipped question hid (an award can count under several). */
    hidden_by_field: Partial<Record<"gender" | "nationality" | "race" | "first_degree" | "housing_type" | "course_cluster" | "gpa", number>>;
  };
  awards: Record<string, AwardRecord>; // only the records referenced in results
  engine: "mock" | "backend";
  ai?: AIInfo | null; // null/missing = the AI step didn't run (mock matcher, or ai=0)
}

/** data/moe_bursary_tiers.json (shared with the backend). */
export interface MoeTiers {
  academic_year: string;
  source_url: string;
  tiers: { tier: number; pci_max: number; ghi_max: number }[];
  need_score_by_tier: Record<string, number>;
  need_based_text: { match: string; soft: string };
  /** HECB/HEB amount a year by study mode and tier (Singapore Citizens only). */
  government_bursaries?: { awards: Record<string, Partial<Record<"full-time" | "part-time", Record<string, number>>>> };
}

/** The student's MOE government bursary tier. null in MatchResponse = can't tell (no income given). */
export interface MoeTier {
  tier: number | null; // 1-4; null = above every tier
  basis: "pci" | "ghi" | null;
  eligible: boolean;
  pci_monthly_sgd: number | null;
  ghi_monthly_sgd: number | null;
  academic_year: string | null;
  source_url: string | null;
  /** true = Singapore Citizen (HECB/HEB apply), false = PR/international, null = citizenship not given. */
  government_bursaries?: boolean | null;
}

/** data/programme_clusters.json (shared with the backend). */
export interface ProgrammeClusters {
  cluster_aliases: Record<string, string>; // lower-case key -> canonical cluster name
  universities: Record<string, { keywords: string[]; clusters: string[] }[]>; // first rule whose keyword is in the programme name wins
  programme_aliases?: Record<string, Record<string, string[]>>; // uni -> lower-case award programme name -> names in data/programmes.json
}

export interface ProgrammeGroup {
  group: string; // school or faculty (SIT: cluster)
  programmes: string[];
}

export interface FormOptions {
  programmes: Record<University, string[]>; // every name in programme_groups, in the same order
  programme_groups: Record<University, ProgrammeGroup[]>; // data/programmes.json
  course_clusters: string[];
}


// ---------- rule-based chatbot ----------

export interface ChatScheme {
  id: string;
  name: string;
  status: MatchStatus;
  reasons: string[];
  missing: string[];
  required_documents: string[];
  source_url: string | null;
  application_url: string | null;
  institution: string | null;
  institutions: string[];
}

export interface ChatResponse {
  reply: string;
  schemes: ChatScheme[];
  pci_monthly_sgd: number | null;
  suggestions: string[];
  profile?: StudentProfile | null;
}
