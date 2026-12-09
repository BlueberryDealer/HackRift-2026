// Rule-based ranking (backend/scholaria/rules/ranking.py is the Python port: same maths, same labels). No LLM.
// Each award that isn't ruled out gets points from data/ranking_rules.json. Every point comes with a
// label ("Only for your programme", "2-year bond"), so the result explains its own rank.
import type { AwardRecord, MatchStatus, MoeTier, RankFactor, RankingRules, StudentProfile } from "./types";

export const DEFAULT_RULES: RankingRules = {
  status_base: { likely_meets: 100, needs_info: 50 },
  amount: { points_per_1000_a_year: 1, max_points: 25, covers_tuition: 20 },
  targeting: { programme: 12, course_cluster: 8, year_of_study: 4, own_university: 4, income_test_passed: 8 },
  bond_per_year: -5,
  deadline: { open: 5, closed: -15 },
  merit_competitive: -5,
  merit_gpa: { strong_min: 0.85, strong: 8, good_min: 0.75, good: 4 },
  to_confirm: { per_item: -3, max_penalty: -15 },
  not_reviewed: -2,
  // The government bursary (HECB/HEB) is the biggest need-based award most students qualify for:
  // pinned near the top. MOE Tuition Grant is a baseline subsidy almost every student already has.
  government_bursary: { points: 30, ids: ["any-higher-education-community-bursary", "any-higher-education-bursary"] },
  baseline_subsidy: { points: -30, ids: ["any-moe-tuition-grant"] },
  // Restrictions the form can't check (mockMatch.ts 5c): ranked well below ordinary fits.
  special_case: { pathway_only: -20, emergency_fund: -40, overseas_programme: -20 },
};

/** DEFAULT_RULES with any keys from the JSON file on top (one level deep). */
export function mergeRules(override?: Partial<Record<keyof RankingRules, unknown>> | null): RankingRules {
  const rules = structuredClone(DEFAULT_RULES) as unknown as Record<string, unknown>;
  for (const [k, v] of Object.entries(override ?? {})) {
    if (!(k in rules)) continue;
    const cur = rules[k];
    rules[k] = v && typeof v === "object" && cur && typeof cur === "object" ? { ...cur, ...v } : v;
  }
  return rules as unknown as RankingRules;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

export function yearlyAmount(a: AwardRecord): number | null {
  const amt = a.amount;
  if (amt?.value == null) return null;
  return amt.basis === "per_month" ? amt.value * 12 : amt.basis === "per_semester" ? amt.value * 2 : amt.value;
}

/** The scale the student's GPA is on: what they picked, else their university's usual one. */
export const gpaScale = (p: StudentProfile): number => p.gpa_scale ?? (p.university === "SMU" ? 4 : 5);

/** Internal GPA band (GPA / scale): outstanding >= strong_min, above average >= good_min, else average.
 *  Never shown to students; only "outstanding" is ever named, as "strong GPA". */
export type GpaBand = "outstanding" | "above_average" | "average";
export function gpaBand(p: StudentProfile, rules: RankingRules = DEFAULT_RULES): GpaBand | null {
  if (p.gpa == null) return null;
  const g = p.gpa / gpaScale(p);
  return g >= rules.merit_gpa.strong_min ? "outstanding" : g >= rules.merit_gpa.good_min ? "above_average" : "average";
}

const money = (n: number) => `S$${Math.round(n).toLocaleString("en-SG")}`;
const passed = (reasons: string[], prefix: string) => reasons.some((r) => r.startsWith(`✓ ${prefix}`));

/** [score, factors]. The score is status_base plus every factor's points. */
export function rankFactors(
  a: AwardRecord,
  p: StudentProfile,
  status: MatchStatus,
  reasons: string[],
  missing: string[],
  needPoints: number,
  tier: MoeTier | null,
  rules: RankingRules,
  today: string,
): [number, RankFactor[]] {
  const f: RankFactor[] = [];
  const add = (label: string, points: number) => f.push({ label, points: round1(points) });

  // Value
  const am = rules.amount;
  const yearly = yearlyAmount(a);
  if (yearly != null) {
    const basis = a.amount?.basis;
    const what =
      basis === "per_year" || basis === "per_month" || basis === "per_semester"
        ? `Pays about ${money(yearly)} a year`
        : basis === "one_off"
          ? `Pays ${money(yearly)} once`
          : `Pays about ${money(yearly)}`;
    add(what, Math.min(am.max_points, (yearly / 1000) * am.points_per_1000_a_year));
  } else if (a.amount?.basis === "tuition_based") add("Covers tuition fees", am.covers_tuition);
  else add("Amount not published", 0);

  // Made for students like you (only when the check passed, so never on a guess)
  const tg = rules.targeting;
  if (passed(reasons, "Programme")) add("Only for your programme", tg.programme);
  if (passed(reasons, "Course cluster")) add("For your course cluster", tg.course_cluster);
  if (passed(reasons, "Year of study")) add("For your year of study", tg.year_of_study);
  if (a.institution !== "ANY" && a.institution === p.university)
    add(`Only for ${p.university} students, so fewer applicants`, tg.own_university);
  if (reasons.some((r) => r.startsWith("✓ ") && r.includes("income at most")))
    add("Income-tested, and you're under the limit", tg.income_test_passed);
  if (needPoints && tier?.tier) add(`Need-based, and you're in MOE bursary Tier ${tier.tier}`, needPoints);
  if (rules.government_bursary.ids.includes(a.id)) add("Government bursary for your income tier", rules.government_bursary.points);
  if (rules.baseline_subsidy.ids.includes(a.id)) add("Baseline subsidy most students already get", rules.baseline_subsidy.points);
  if (missing.some((m) => m.startsWith("Only for the Work-Study Degree pathway")))
    add("Only for one study pathway", rules.special_case.pathway_only);
  if (missing.some((m) => m.startsWith("Emergency fund for a sudden financial crisis")))
    add("Emergency fund, for a sudden crisis", rules.special_case.emergency_fund);
  if (missing.some((m) => m.startsWith("For an overseas programme"))) add("Only for an overseas programme", rules.special_case.overseas_programme);

  // Costs and timing
  if (a.bond_years) add(`${a.bond_years}-year bond`, rules.bond_per_year * a.bond_years);
  const dl = a.application_deadline;
  if (dl) {
    if (dl >= today) add(`Applications open until ${dl}`, rules.deadline.open);
    else add("Last published window has closed", rules.deadline.closed);
  }

  // Uncertainty
  if (a.merit_requirements?.length) {
    add("Selected on merit, so competitive", rules.merit_competitive);
    // A strong GPA makes a merit award more worth the effort. Ranking only, never eligibility.
    if (p.gpa != null) {
      const g = p.gpa / gpaScale(p);
      const mg = rules.merit_gpa;
      if (g >= mg.strong_min) add("Strong GPA for merit awards", mg.strong);
      else if (g >= mg.good_min) add("Above-average GPA for merit awards", mg.good);
    }
  }
  if (status === "needs_info" && missing.length) {
    const n = missing.length;
    add(`${n} thing${n !== 1 ? "s" : ""} to confirm`, Math.max(rules.to_confirm.max_penalty, rules.to_confirm.per_item * n));
  }
  if (a.review_status === "needs_review") add("Not yet checked by our team", rules.not_reviewed);

  let s = rules.status_base[status as "likely_meets" | "needs_info"] ?? 0;
  for (const x of f) s += x.points; // one by one, same order as the Python side, so the floats agree
  return [round1(s), f];
}
