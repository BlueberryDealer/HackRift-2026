// data/programmes.json (form list) + programme_aliases. Same cases as backend/tests/test_programmes.py.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { filterGroups } from "./programmes";
import { expandProgrammes, mockMatch } from "./mockMatch";
import type { AwardRecord, ProgrammeClusters, ProgrammeGroup, StudentProfile } from "./types";

const DATA_DIR = path.resolve(__dirname, "..", "..", "data");
const CLUSTERS = JSON.parse(readFileSync(path.join(DATA_DIR, "programme_clusters.json"), "utf-8")) as ProgrammeClusters;
const FORM = JSON.parse(readFileSync(path.join(DATA_DIR, "programmes.json"), "utf-8")).universities as Record<
  string,
  ProgrammeGroup[]
>;

const award = (over: Partial<AwardRecord>): AwardRecord =>
  ({
    id: "t", name: "T", institution: "SIT", institutions: null, provider: null, type: "bursary",
    source_url: "https://example.edu.sg", source_retrieved_at: "2026-12-08", conditions_url: null, academic_year: null,
    application_open: null, application_deadline: null, application_url: null,
    amount: { value: 2000, currency: "SGD", basis: "per_year", note: null }, duration_years: null,
    citizenship: ["Singapore Citizen"], programmes: ["ANY"], course_clusters: null, study_year: null,
    enrolment_status: null, race: null, eligibility: null, merit_requirements: null, bond_years: null, stacking: null,
    required_documents: null, review_status: "approved", warnings: [], evidence_by_field: {}, confidence_by_field: {},
    ...over,
  }) as AwardRecord;

const student = (over: Partial<StudentProfile>): StudentProfile =>
  ({
    university: "SIT", programme: "Civil Engineering", study_year: 2, citizenship: "Singapore Citizen",
    enrolment_status: "full-time", monthly_household_income_sgd: 3600, household_size: 4, first_degree: true,
    housing_type: null, race: null, ...over,
  }) as StudentProfile;

const status = (a: AwardRecord, p: StudentProfile) =>
  mockMatch(p, [a], CLUSTERS).results[0]?.status ?? "does_not_meet";

describe("programme aliases", () => {
  it("maps award spellings onto the form's names", () => {
    const a = award({ programmes: ["Bachelor of Engineering with Honours in Civil Engineering (4-year)"] });
    expect(status(a, student({}))).toBe("likely_meets");
    expect(status(a, student({ programme: "Mechanical Engineering" }))).toBe("does_not_meet");
  });

  it("expands group names, per the student's university for cross-uni awards", () => {
    expect(status(award({ programmes: ["Allied Health"] }), student({ programme: "Physiotherapy" }))).toBe("likely_meets");
    const x = award({ institution: "ANY", programmes: ["Engineering"] });
    expect(status(x, student({ university: "NUS", programme: "Civil Engineering" }))).toBe("likely_meets");
    expect(status(x, student({ university: "NUS", programme: "Law" }))).toBe("does_not_meet");
  });

  it("leaves unknown names alone", () => {
    expect(expandProgrammes(["Some Old Name"], "SIT", CLUSTERS)).toEqual(["Some Old Name"]);
    expect(expandProgrammes(null, "SIT", CLUSTERS)).toBeNull();
  });

  it("every alias points at a name in the form", () => {
    for (const [u, table] of Object.entries(CLUSTERS.programme_aliases ?? {})) {
      const names = FORM[u].flatMap((g) => g.programmes);
      for (const targets of Object.values(table)) for (const t of targets) expect(names, `${u}: ${t}`).toContain(t);
    }
  });
});

describe("programme picker search", () => {
  const sit = FORM.SIT;
  it("matches every word, in the name or the school", () => {
    const hits = filterGroups(sit, "software eng").flatMap((g) => g.programmes);
    expect(hits).toEqual(["Information and Communications Technology (Software Engineering)"]);
    const health = filterGroups(sit, "health").map((g) => g.group);
    expect(health).toEqual(["Health and Social Sciences"]);
    expect(filterGroups(FORM.NUS, "eng").flatMap((g) => g.programmes)).not.toContain("Architecture");
    expect(filterGroups(sit, "")).toBe(sit);
    expect(filterGroups(sit, "zzz")).toEqual([]);
  });
});
