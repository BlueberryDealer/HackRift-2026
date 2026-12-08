import { describe, expect, it } from "vitest";
import { isRuleNode, normaliseAward, normaliseAwards } from "./awardData";
import { mockMatch } from "./mockMatch";
import type { StudentProfile } from "./types";

const good = {
  id: "t-1", name: "Test Bursary", institution: "SIT", type: "bursary", source_url: "https://example.org",
  citizenship: ["Singapore Citizen"], programmes: ["ANY"], amount: { value: 1000, basis: "per_year" },
  eligibility: { all: [{ field: "pci_monthly_sgd", op: "<=", value: 1200 }] }, warnings: [], evidence_by_field: {}, confidence_by_field: {},
};
const student: StudentProfile = {
  university: "SIT", programme: "Software Engineering", study_year: 2, citizenship: "Singapore Citizen", enrolment_status: "full-time",
  monthly_household_income_sgd: 2000, household_size: 4, first_degree: true, housing_type: null, race: null,
};

describe("normaliseAward", () => {
  it("drops records without id, name, institution, type or official link", () => {
    for (const bad of [null, "x", { ...good, id: "" }, { ...good, name: null }, { ...good, institution: "MIT" }, { ...good, type: "loan" }, { ...good, source_url: undefined }])
      expect(normaliseAward(bad)).toBeNull();
    expect(normaliseAwards([good, 7, null]).dropped).toBe(2);
    expect(normaliseAwards("not a list")).toEqual({ awards: [], dropped: 0 });
  });

  it("repairs null or malformed fields into safe shapes", () => {
    const a = normaliseAward({ ...good, warnings: null, evidence_by_field: null, confidence_by_field: { x: "high" }, amount: { value: "1000", basis: "weekly" }, bond_years: -2, application_deadline: "31/01/2027" })!;
    expect(a.warnings).toEqual([]);
    expect(a.evidence_by_field).toEqual({});
    expect(a.confidence_by_field).toEqual({});
    expect(a.amount).toEqual({ value: null, currency: "SGD", basis: null, note: null });
    expect(a.bond_years).toBeNull();
    expect(a.application_deadline).toBeNull();
  });

  it("an unreadable rule tree makes the award a possible match, never likely eligible", () => {
    expect(isRuleNode(good.eligibility)).toBe(true);
    const a = normaliseAward({ ...good, eligibility: { field: "pci_monthly_sgd", op: "<=<", value: 1200 } })!;
    expect(a.confidence_by_field.eligibility).toBe(0);
    const ok = mockMatch(student, [normaliseAward(good)!]).results[0];
    const unsure = mockMatch(student, [a]).results[0];
    expect(ok.status).toBe("likely_meets");
    expect(unsure.status).toBe("needs_info");
  });

  it("null amounts and missing optional lists don't crash the matcher", () => {
    const a = normaliseAward({ ...good, amount: null, programmes: null, citizenship: "Singapore Citizen" })!;
    expect(a.citizenship).toEqual(["Singapore Citizen"]);
    expect(() => mockMatch(student, [a])).not.toThrow();
  });
});
