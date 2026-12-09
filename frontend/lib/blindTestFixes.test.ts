// Fixes from the 30-profile blind test (9 Dec 2026), on the frontend matcher. The backend has the same
// tests in backend/tests/test_blind_test_fixes.py, and test_parity checks both sides agree on real data.
import { describe, expect, it } from "vitest";
import { getAwards, getMoeTiers, getProgrammeClusters, getRankingRules } from "./awards";
import { closedForIntake, mockMatch, staleWindow, TODAY } from "./mockMatch";
import type { AwardRecord, MatchStatus, StudentProfile } from "./types";

const HECB = "any-higher-education-community-bursary";
const HEB = "any-higher-education-bursary";

const sc = (over: Partial<StudentProfile> = {}): StudentProfile => ({
  university: "NUS",
  programme: "Computer Science",
  study_year: 1,
  citizenship: "Singapore Citizen",
  enrolment_status: "full-time",
  monthly_household_income_sgd: 2400,
  household_size: 5,
  first_degree: true,
  housing_type: "HDB 3 room",
  race: "Chinese",
  ...over,
});
const run = (p: StudentProfile) => mockMatch(p, getAwards(), getProgrammeClusters(), getMoeTiers(), getRankingRules());
const statusOf = (res: ReturnType<typeof run>, id: string): MatchStatus =>
  res.results.find((r) => r.award_id === id)?.status ?? "does_not_meet";

describe("blind test fixes (9 Dec)", () => {
  it("HEB has a lower bound: HECB below it, HEB for part-time at every tier", () => {
    const low = run(sc()); // PCI 480
    expect(statusOf(low, HECB)).toBe("likely_meets");
    expect(statusOf(low, HEB)).toBe("does_not_meet");
    const mid = run(sc({ monthly_household_income_sgd: 7000, household_size: 4 })); // PCI 1,750
    expect(statusOf(mid, HEB)).toBe("likely_meets");
    expect(statusOf(mid, HECB)).toBe("does_not_meet");
    const pt = run(sc({ enrolment_status: "part-time", monthly_household_income_sgd: 3800, household_size: 4 }));
    expect(statusOf(pt, HEB)).toBe("likely_meets");
  });

  it("the government bursary is first in its tab, with its tier's amount", () => {
    const res = run(sc({ monthly_household_income_sgd: 2800, household_size: 4 }));
    const bursaries = res.results.filter((r) => res.awards[r.award_id].type !== "scholarship");
    expect(bursaries[0].award_id).toBe(HECB);
    expect(res.awards[HECB].amount?.value).toBe(6300);
    expect(run(sc({ monthly_household_income_sgd: 5200, household_size: 4 })).awards[HECB].amount?.value).toBe(5100);
  });

  it("flags the MOE tier as not applying to PRs", () => {
    const pr = run(sc({ citizenship: "Singapore Permanent Resident" }));
    expect(pr.moe_tier?.government_bursaries).toBe(false);
    expect(run(sc()).moe_tier?.government_bursaries).toBe(true);
  });

  it("no likely bursaries for a high-income student (no published income limit = needs info)", () => {
    const res = run(sc({ university: "SMU", programme: "Economics", study_year: 2, monthly_household_income_sgd: 18000, household_size: 3 }));
    const likely = res.results.filter((r) => r.status === "likely_meets" && res.awards[r.award_id].type === "bursary");
    expect(likely).toEqual([]);
  });

  it("SINDA compares nett PCI (80% of gross)", () => {
    const res = run(sc({ race: "Indian", study_year: 3, programme: "Nursing", monthly_household_income_sgd: 7000, household_size: 4 }));
    expect(statusOf(res, "any-sinda-siet-tertiary-bursary")).toBe("likely_meets");
  });

  it("SEOG: 4-room HDB or smaller, no private property", () => {
    const base = { university: "SUTD" as const, programme: "Engineering Systems and Design", study_year: 2, monthly_household_income_sgd: 12000, household_size: 4 };
    const seog = "sutd-sutd-education-opportunity-grant";
    expect(statusOf(run(sc({ ...base, housing_type: "Private property" })), seog)).toBe("does_not_meet");
    expect(statusOf(run(sc({ ...base, housing_type: "HDB 4 room" })), seog)).toBe("likely_meets");
  });

  it("closed windows: stale ones are out, closed Year-1 intakes go last", () => {
    const a = (over: Partial<AwardRecord>) => ({ ...getAwards()[0], ...over }) as AwardRecord;
    expect(staleWindow(a({ application_deadline: "2025-05-31" }), "2026-12-07")).toBe(true);
    expect(staleWindow(a({ application_deadline: "2026-06-30" }), "2026-12-07")).toBe(false);
    expect(closedForIntake(a({ application_deadline: "2026-05-22", study_year: [1] }), TODAY)).toBe(true);
    expect(statusOf(run(sc()), "any-ea-university-bursary")).toBe("does_not_meet");
    const res = run(sc());
    const ids = res.results.map((r) => r.award_id);
    const ues = ids.indexOf("any-university-engineering-scholarship");
    if (ues >= 0) expect(ids.slice(ues).every((i) => closedForIntake(res.awards[i], TODAY))).toBe(true);
  });
});

