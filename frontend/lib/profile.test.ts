import { describe, expect, it } from "vitest";
import { sanitiseProfile, toNumber } from "./profile";

const base = { university: "SIT", programme: "Software Engineering", study_year: 2, citizenship: "Singapore Citizen", monthly_household_income_sgd: 3600, household_size: 4 };

describe("sanitiseProfile", () => {
  it("never throws on junk and returns every field", () => {
    for (const junk of [null, undefined, 42, "x", [], true, { university: { $gt: "" } }]) {
      const p = sanitiseProfile(junk);
      expect(Object.keys(p)).toHaveLength(16);
      expect(Object.values(p).every((v) => v === null)).toBe(true);
    }
  });

  it("keeps good answers as they are", () => {
    expect(sanitiseProfile(base)).toMatchObject(base);
  });

  it("turns out-of-range numbers into 'you didn't say'", () => {
    expect(sanitiseProfile({ ...base, monthly_household_income_sgd: -1 }).monthly_household_income_sgd).toBeNull();
    expect(sanitiseProfile({ ...base, monthly_household_income_sgd: Infinity }).monthly_household_income_sgd).toBeNull();
    expect(sanitiseProfile({ ...base, monthly_household_income_sgd: 0 }).monthly_household_income_sgd).toBe(0);
    expect(sanitiseProfile({ ...base, household_size: 0 }).household_size).toBeNull();
    expect(sanitiseProfile({ ...base, household_size: 2.5 }).household_size).toBeNull();
    expect(sanitiseProfile({ ...base, study_year: 7 }).study_year).toBeNull();
  });

  it("reads plain numeric strings but not formatted ones", () => {
    expect(sanitiseProfile({ ...base, monthly_household_income_sgd: "3600" }).monthly_household_income_sgd).toBe(3600);
    expect(sanitiseProfile({ ...base, monthly_household_income_sgd: "3,600" }).monthly_household_income_sgd).toBeNull();
    expect(toNumber(true)).toBeNull();
    expect(toNumber(NaN)).toBeNull();
  });

  it("drops a GPA above its scale (SMU uses 4.0 unless another scale is picked)", () => {
    expect(sanitiseProfile({ ...base, university: "SMU", gpa: 4.5 }).gpa).toBeNull();
    expect(sanitiseProfile({ ...base, university: "NUS", gpa: 4.5 }).gpa).toBe(4.5);
    expect(sanitiseProfile({ ...base, university: "SMU", gpa: 4.5, gpa_scale: 5 }).gpa).toBe(4.5);
    expect(sanitiseProfile({ ...base, gpa: 3, gpa_scale: 0 }).gpa_scale).toBeNull();
  });

  it("only accepts known choices, trimmed text and booleans", () => {
    const p = sanitiseProfile({ ...base, university: "Harvard", citizenship: "Martian", gender: "other", first_degree: "yes", programme: "  CS  ", race: "  " });
    expect(p).toMatchObject({ university: null, citizenship: null, gender: null, first_degree: null, programme: "CS", race: null });
    expect(sanitiseProfile({ highlights: "x".repeat(5000) }).highlights).toHaveLength(1000);
  });
});
