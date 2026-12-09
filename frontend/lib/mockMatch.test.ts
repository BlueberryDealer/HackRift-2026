// Tests for the mock matcher's "unknown is never eligible" rules. Run: npm test
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { clustersForProgramme, computePci, mockMatch, needBased, normaliseCluster, parseCitizenship, studentTier } from "./mockMatch";
import type { AwardRecord, MatchStatus, MoeTiers, ProgrammeClusters, StudentProfile } from "./types";

const DATA_DIR = path.resolve(__dirname, "..", "..", "data");
const CLUSTERS = JSON.parse(readFileSync(path.join(DATA_DIR, "programme_clusters.json"), "utf-8")) as ProgrammeClusters;

function award(over: Partial<AwardRecord> = {}): AwardRecord {
  return {
    id: "test-award",
    name: "Test Award",
    institution: "SIT",
    institutions: null,
    provider: null,
    type: "grant",
    source_url: "https://example.edu.sg/award",
    source_retrieved_at: "2026-12-07",
    conditions_url: null,
    academic_year: null,
    application_open: null,
    application_deadline: null,
    application_url: null,
    amount: { value: 2000, currency: "SGD", basis: "per_year", note: null },
    duration_years: null,
    citizenship: ["Singapore Citizen"],
    programmes: ["ANY"],
    course_clusters: null,
    study_year: null,
    enrolment_status: null,
    race: null,
    eligibility: null,
    merit_requirements: null,
    bond_years: null,
    stacking: null,
    required_documents: null,
    review_status: "approved",
    warnings: [],
    evidence_by_field: {},
    confidence_by_field: {},
    ...over,
  };
}

const student = (over: Partial<StudentProfile> = {}): StudentProfile => ({
  university: "SIT",
  programme: "Software Engineering",
  study_year: 2,
  citizenship: "Singapore Citizen",
  enrolment_status: "full-time",
  monthly_household_income_sgd: 3600,
  household_size: 4,
  first_degree: true,
  housing_type: null,
  race: null,
  ...over,
});

/** Status of one award for one student: "hidden" if a skipped optional question left it out. */
function statusOf(a: AwardRecord, p: StudentProfile): MatchStatus | "hidden" {
  const res = mockMatch(p, [a], CLUSTERS);
  if (res.counts.hidden) return "hidden";
  return res.results[0]?.status ?? "does_not_meet";
}

describe("programmes", () => {
  it("programmes null is needs info, never likely meets", () => {
    expect(statusOf(award({ programmes: null }), student())).toBe("needs_info");
  });
  it("a named programme list still decides", () => {
    const a = award({ programmes: ["Software Engineering"] });
    expect(statusOf(a, student())).toBe("likely_meets");
    expect(statusOf(a, student({ programme: "Nursing" }))).toBe("does_not_meet");
    expect(statusOf(a, student({ programme: null }))).toBe("needs_info");
  });
});

describe("citizenship and nationality", () => {
  const intl = (nationality: StudentProfile["nationality"]) =>
    student({ citizenship: "International Student", nationality });

  it("a Malaysian-only award is not open to every international student", () => {
    const a = award({ citizenship: ["Malaysian"] });
    expect(statusOf(a, intl("Malaysia"))).toBe("likely_meets");
    expect(statusOf(a, intl("Indonesia"))).toBe("does_not_meet");
    expect(statusOf(a, student())).toBe("does_not_meet");
  });

  it("labels like 'International Student (Malaysian citizen)' are read as one nationality", () => {
    const a = award({ citizenship: ["International Student (Malaysian citizen)"] });
    expect(statusOf(a, intl("Malaysia"))).toBe("likely_meets");
    expect(statusOf(a, intl("Vietnam"))).toBe("does_not_meet");
  });

  it("ASEAN and Asian awards match by region", () => {
    const asean = award({ citizenship: ["International Student (ASEAN citizen)"] });
    expect(statusOf(asean, intl("Vietnam"))).toBe("likely_meets");
    expect(statusOf(asean, intl("China"))).toBe("does_not_meet");
    const asia = award({ citizenship: ["International Student (Asian country or region, excluding Singapore)"] });
    expect(statusOf(asia, intl("China"))).toBe("likely_meets");
    expect(statusOf(asia, intl("Outside Asia"))).toBe("does_not_meet");
    expect(statusOf(asia, student())).toBe("does_not_meet");
  });

  it("a bare 'International Student' award is open to any international student only", () => {
    const a = award({ citizenship: ["International Student"] });
    expect(statusOf(a, intl("Outside Asia"))).toBe("likely_meets");
    expect(statusOf(a, intl(null))).toBe("likely_meets");
    expect(statusOf(a, student())).toBe("does_not_meet");
  });

  it("'Permanent Resident' and 'Singaporean' are normalised", () => {
    const a = award({ citizenship: ["Singaporean", "Permanent Resident"] });
    expect(statusOf(a, student())).toBe("likely_meets");
    expect(statusOf(a, student({ citizenship: "Singapore Permanent Resident" }))).toBe("likely_meets");
    expect(statusOf(a, intl("Malaysia"))).toBe("does_not_meet");
  });

  it("a PR rule with an extra condition is needs info for PRs", () => {
    const a = award({ citizenship: ["Singapore Permanent Resident (with at least one parent who is a Singapore Citizen)"] });
    expect(statusOf(a, student({ citizenship: "Singapore Permanent Resident" }))).toBe("needs_info");
  });

  it("a label we can't read is never likely meets", () => {
    expect(parseCitizenship("Indian").kind).toBe("unknown");
    const a = award({ citizenship: ["Indian"] });
    for (const p of [student(), intl("India"), student({ citizenship: "Singapore Permanent Resident" })]) {
      expect(statusOf(a, p)).toBe("needs_info");
    }
  });

  it("citizenship not stated on the source is needs info", () => {
    expect(statusOf(award({ citizenship: null }), student())).toBe("needs_info");
  });
});

describe("gender", () => {
  const femaleOnly = award({ gender: ["female"] });
  it("a female-only award doesn't meet for a male student", () => {
    expect(statusOf(femaleOnly, student({ gender: "male" }))).toBe("does_not_meet");
  });
  it("is likely meets for a female student", () => {
    expect(statusOf(femaleOnly, student({ gender: "female" }))).toBe("likely_meets");
  });
  it("is hidden (left out, counted) when gender isn't given", () => {
    const res = mockMatch(student(), [femaleOnly]);
    expect(res.results).toEqual([]);
    expect(res.counts.hidden).toBe(1);
    expect(res.counts.hidden_by_field).toEqual({ gender: 1 });
  });
  it("awards without a gender rule ignore gender", () => {
    expect(statusOf(award(), student({ gender: "male" }))).toBe("likely_meets");
    expect(statusOf(award(), student())).toBe("likely_meets");
  });
});

/** Hidden = left out of results because the student skipped an optional question. */
function hiddenBy(a: AwardRecord, p: StudentProfile) {
  const res = mockMatch(p, [a], CLUSTERS);
  return res.counts.hidden ? Object.keys(res.counts.hidden_by_field) : [];
}

describe("skipped optional questions hide awards that depend on them", () => {
  it("each optional question", () => {
    const intl = student({ citizenship: "International Student", nationality: null });
    const cases: [AwardRecord, StudentProfile, string][] = [
      [award({ gender: ["female"] }), student(), "gender"],
      [award({ citizenship: ["Malaysian"] }), intl, "nationality"],
      [award({ race: ["Malay"] }), student(), "race"],
      [award({ eligibility: { field: "first_degree", op: "==", value: true } }), student({ first_degree: null }), "first_degree"],
      [award({ eligibility: { field: "housing_type", op: "in", value: ["HDB 3-room"] } }), student(), "housing_type"],
      [award({ course_clusters: ["Engineering"] }), student(), "course_cluster"],
      [award({ eligibility: { field: "gpa", op: ">=", value: 3.0 } }), student(), "gpa"],
    ];
    for (const [a, p, field] of cases) expect(hiddenBy(a, p), field).toEqual([field]);
  });

  it("an award already ruled out by an answer stays 'does not meet', not hidden", () => {
    const res = mockMatch(student(), [award({ institution: "NUS", gender: ["female"] })]);
    expect(res.counts).toMatchObject({ hidden: 0, does_not_meet: 1 });
  });

  it("a skipped answer in an 'any' rule that another branch already meets doesn't hide the award", () => {
    const a = award({
      eligibility: { any: [{ field: "pci_monthly_sgd", op: "<=", value: 1000 }, { field: "gpa", op: ">=", value: 3.5 }] },
    });
    expect(statusOf(a, student())).toBe("likely_meets"); // PCI 900 meets the first branch
  });

  it("gaps in the award data still give needs info, not hidden", () => {
    expect(hiddenBy(award({ programmes: null }), student())).toEqual([]);
    expect(statusOf(award({ programmes: null }), student())).toBe("needs_info");
    expect(statusOf(award({ citizenship: ["Indian"] }), student())).toBe("needs_info");
  });

  it("main questions left blank (e.g. income) still give needs info", () => {
    const a = award({ eligibility: { field: "pci_monthly_sgd", op: "<=", value: 1000 } });
    expect(statusOf(a, student({ monthly_household_income_sgd: null }))).toBe("needs_info");
  });
});

describe("optional GPA, course cluster and housing, when answered", () => {
  it("GPA rules decide once a GPA is given", () => {
    const a = award({ eligibility: { field: "gpa", op: ">=", value: 3.0 } });
    expect(statusOf(a, student({ gpa: 3.4 }))).toBe("likely_meets");
    expect(statusOf(a, student({ gpa: 2.5 }))).toBe("does_not_meet");
  });

  it("course cluster rules decide once a cluster is given", () => {
    const a = award({ course_clusters: ["Engineering"] });
    expect(statusOf(a, student({ course_cluster: "Engineering" }))).toBe("likely_meets");
    expect(statusOf(a, student({ course_cluster: "Infocomm Technology" }))).toBe("does_not_meet");
  });

  it("housing labels are compared by flat type", () => {
    const a = award({
      eligibility: { field: "housing_type", op: "in", value: ["HDB 1-room", "HDB 2-room", "HDB 3-room", "HDB 4-room"] },
    });
    expect(statusOf(a, student({ housing_type: "HDB 3 room" }))).toBe("likely_meets");
    expect(statusOf(a, student({ housing_type: "HDB 1-2 room" }))).toBe("likely_meets");
    expect(statusOf(a, student({ housing_type: "HDB 5 room / Executive" }))).toBe("does_not_meet");
    expect(statusOf(a, student({ housing_type: "Private property" }))).toBe("does_not_meet");
  });
});

describe("course cluster awards with no named programmes", () => {
  // e.g. "any full-time Engineering undergraduate degree programme": programmes null, clusters set
  const engineering = award({ programmes: null, course_clusters: ["Engineering"] });
  const ictOrHss = award({ programmes: null, course_clusters: ["Infocomm Technology", "Health and Social Sciences"] });

  it("a student in the cluster can be likely meets", () => {
    expect(statusOf(engineering, student({ course_cluster: "Engineering" }))).toBe("likely_meets");
    expect(statusOf(ictOrHss, student({ course_cluster: "Health and Social Sciences" }))).toBe("likely_meets");
  });
  it("a student in another cluster doesn't meet", () => {
    expect(statusOf(engineering, student({ course_cluster: "Infocomm Technology" }))).toBe("does_not_meet");
  });
  it("is hidden when the student skipped course cluster", () => {
    expect(statusOf(engineering, student())).toBe("hidden");
  });
  it("'selected' programmes in a cluster stay needs info for a student in that cluster", () => {
    const selected = award({
      programmes: null,
      course_clusters: ["Engineering"],
      warnings: ["page says 'selected' programmes but does not name them; programmes left null"],
    });
    expect(statusOf(selected, student({ course_cluster: "Engineering" }))).toBe("needs_info");
    expect(statusOf(selected, student({ course_cluster: "Infocomm Technology" }))).toBe("does_not_meet");
  });
  it("cluster labels are normalised on both sides", () => {
    expect(normaliseCluster("ICT", CLUSTERS)).toBe("Infocomm Technology");
    expect(normaliseCluster("Information and Communications Technology cluster", CLUSTERS)).toBe("Infocomm Technology");
    expect(normaliseCluster("Health & Social Sciences", CLUSTERS)).toBe("Health and Social Sciences");
    const a = award({ programmes: null, course_clusters: ["ICT"] });
    expect(statusOf(a, student({ course_cluster: "Infocomm Technology" }))).toBe("likely_meets");
    expect(statusOf(a, student({ course_cluster: "Engineering" }))).toBe("does_not_meet");
  });
  it("works out the cluster from the SIT programme when the student didn't pick one", () => {
    const p = student({ programme: "Bachelor of Engineering with Honours in Civil Engineering", course_cluster: null });
    expect(statusOf(engineering, p)).toBe("likely_meets");
    const nurse = student({ programme: "Bachelor of Science with Honours in Nursing", course_cluster: null });
    expect(statusOf(engineering, nurse)).toBe("does_not_meet");
    expect(statusOf(ictOrHss, nurse)).toBe("likely_meets");
  });
  it("a picked cluster wins over the programme", () => {
    const p = student({ programme: "Civil Engineering", course_cluster: "Infocomm Technology" });
    expect(statusOf(engineering, p)).toBe("does_not_meet");
  });
  it("a programme in two clusters (Computer Engineering) is needs info for a one-cluster award", () => {
    const p = student({ programme: "Bachelor of Engineering with Honours in Computer Engineering", course_cluster: null });
    expect(statusOf(engineering, p)).toBe("needs_info");
    const both = award({ programmes: null, course_clusters: ["Engineering", "Infocomm Technology"] });
    expect(statusOf(both, p)).toBe("likely_meets");
  });
  it("only hides when neither a cluster nor a known SIT programme is given", () => {
    expect(statusOf(engineering, student({ programme: null }))).toBe("hidden");
    expect(statusOf(engineering, student({ programme: "Digital Art and Animation" }))).toBe("hidden");
  });
  it("maps SIT programme names, including older spellings", () => {
    const cases: [string, string[] | null][] = [
      ["Bachelor of Science with Honours in Applied Computing", ["Infocomm Technology"]],
      ["Information and Communication Technology (Information Security)", ["Infocomm Technology"]],
      ["Bachelor of Engineering with Honours in Chemical Engineering", ["Food, Chemical and Biotechnology"]],
      ["Bachelor of Science with Honours in Dietetics and Nutrition", ["Health and Social Sciences"]],
      ["Bachelor of Business in Hospitality and Tourism Management with Honours", ["Business, Communication and Design"]],
      ["Bachelor of Engineering with Honours in Sustainable Built Environment", ["Engineering"]],
      ["Master of Science in Nursing", null],
    ];
    for (const [prog, want] of cases) expect(clustersForProgramme("SIT", prog, CLUSTERS), prog).toEqual(want);
    expect(clustersForProgramme("NUS", "Civil Engineering", CLUSTERS)).toBeNull();
  });
  it("programmes null with no clusters is still needs info", () => {
    expect(statusOf(award({ programmes: null }), student({ course_cluster: "Engineering" }))).toBe("needs_info");
  });
});

describe("ranking and response", () => {
  it("every likely meets ranks above every needs info, whatever the bond or amount", () => {
    const bonded = award({
      id: "bonded",
      bond_years: 6,
      application_deadline: "2026-01-01",
      amount: { value: 500, currency: "SGD", basis: "one_off", note: null },
    });
    const rich = award({
      id: "rich-but-unknown",
      programmes: null,
      amount: { value: 50000, currency: "SGD", basis: "per_year", note: null },
    });
    const res = mockMatch(student(), [rich, bonded]);
    expect(res.results.map((r) => r.award_id)).toEqual(["bonded", "rich-but-unknown"]);
  });

  it("/match returns only matched results, with counts for the rest", () => {
    const awards = [
      award({ id: "a" }),
      award({ id: "b", programmes: null }),
      award({ id: "c", institution: "NUS" }),
    ];
    const res = mockMatch(student(), awards);
    expect(res.results.map((r) => r.status)).not.toContain("does_not_meet");
    expect(res.counts).toMatchObject({ checked: 3, likely_meets: 1, needs_info: 1, does_not_meet: 1, hidden: 0 });
    expect(Object.keys(res.awards).sort()).toEqual(["a", "b"]);
  });
});

describe("real data", () => {
  const dir = DATA_DIR;
  const files = ["cross_uni", "nus", "ntu", "smu", "sutd", "sit", "suss"].map((u) => `${u}_awards.json`);
  const byId = new Map<string, AwardRecord>();
  for (const f of files) {
    for (const r of JSON.parse(readFileSync(path.join(dir, f), "utf-8")) as AwardRecord[]) byId.set(r.id, r);
  }
  const all = [...byId.values()];

  it("a male SIT student never gets a female-only award (Kewalram Chanrai)", () => {
    const res = mockMatch(student({ gender: "male" }), all);
    expect(res.results.map((r) => r.award_id)).not.toContain("sit-kewalram-chanrai-group-scholarship");
    for (const r of res.results) expect(res.awards[r.award_id].gender ?? [], r.award_id).not.toContain("female");
  });

  it("no likely match has an unknown programme or citizenship", () => {
    const res = mockMatch(student(), all);
    for (const r of res.results.filter((x) => x.status === "likely_meets")) {
      const a = res.awards[r.award_id];
      expect(a.programmes, a.id).not.toBeNull();
      expect(a.citizenship, a.id).not.toBeNull();
    }
    expect(res.counts.checked).toBe(all.length);
  });
});

describe("MOE government bursary tiers (data/moe_bursary_tiers.json)", () => {
  const MOE = JSON.parse(readFileSync(path.join(DATA_DIR, "moe_bursary_tiers.json"), "utf-8")) as MoeTiers;
  const need = award({ warnings: ["need-based ('financially disadvantaged') but no income cap is stated on the page"] });
  const tierOf = (income: number | null, size: number) => {
    const p = student({ monthly_household_income_sgd: income, household_size: size });
    const t = studentTier(p, computePci(p), MOE);
    return t && [t.tier, t.basis];
  };
  const run = (a: AwardRecord, p: StudentProfile) => mockMatch(p, [a], CLUSTERS, MOE).results[0];

  it("places the student by PCI or GHI, best tier wins", () => {
    expect(tierOf(4000, 4)).toEqual([1, "pci"]);
    expect(tierOf(4004, 4)).toEqual([2, "pci"]);
    expect(tierOf(6300, 4)).toEqual([3, "pci"]);
    expect(tierOf(3900, 1)).toEqual([1, "ghi"]);
    expect(tierOf(13000, 4)).toEqual([null, null]);
    expect(tierOf(null, 4)).toBeNull();
  });
  it("need-based awards with no stated cap use the tiers", () => {
    expect(needBased(need, MOE)).toBe(true);
    expect(needBased(award({ warnings: ["financial need is a preference, not a requirement"] }), MOE)).toBe(false);
    // No published income limit: never "likely" (9 Dec blind test), but the tier says whether it's worth a look.
    const r = run(need, student({ monthly_household_income_sgd: 6300 }));
    expect(r.status).toBe("needs_info");
    expect(r.missing).toContain("Need-based, income limit not published: you're in MOE bursary Tier 3, so you may qualify (based on MOE tiers)");
    expect(run(need, student({ monthly_household_income_sgd: 20000 })).status).toBe("needs_info");
    expect(run(need, student({ monthly_household_income_sgd: null })).status).toBe("needs_info");
  });
  it("an explicit cap keeps deciding", () => {
    const capped = award({ warnings: need.warnings, eligibility: { field: "pci_monthly_sgd", op: "<=", value: 500 } });
    expect(needBased(capped, MOE)).toBe(false);
    expect(run(capped, student())).toBeUndefined(); // PCI 900 > 500: does not meet
  });
  it("lower tier ranks higher among need-based awards", () => {
    const t1 = run(need, student({ monthly_household_income_sgd: 2000 })).score;
    const t3 = run(need, student({ monthly_household_income_sgd: 6300 })).score;
    expect(t1).toBeGreaterThan(t3);
  });
});

describe("GPA lifts merit awards in the ranking, never their status", () => {
  const merit = award({ institution: "ANY", merit_requirements: ["talented"] });
  const gpaFactors = (p: StudentProfile) => {
    const r = mockMatch(p, [merit], CLUSTERS).results[0];
    return { status: r.status, score: r.score, labels: (r.rank_factors ?? []).filter((f) => f.label.includes("GPA")).map((f) => f.label) };
  };
  it.each([
    [4.27, null, "SIT", "Strong GPA for merit awards"],
    [3.4, null, "SMU", "Strong GPA for merit awards"],
    [3.9, 5, "NUS", "Above-average GPA for merit awards"],
    [3.0, 5, "SIT", null],
    [3.4, 4, "SIT", "Strong GPA for merit awards"],
  ] as const)("gpa %s on scale %s at %s", (gpa, scale, uni, label) => {
    const withGpa = gpaFactors(student({ university: uni, gpa, gpa_scale: scale }));
    const without = gpaFactors(student({ university: uni }));
    expect(withGpa.status).toBe("needs_info");
    expect(without.status).toBe("needs_info");
    expect(withGpa.labels).toEqual(label ? [label] : []);
    expect(withGpa.score > without.score).toBe(!!label);
  });
});
