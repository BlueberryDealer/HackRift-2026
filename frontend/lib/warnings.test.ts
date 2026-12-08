import { describe, expect, it } from "vitest";
import { splitWarnings } from "./warnings";

describe("splitWarnings", () => {
  it("keeps the data team's notes out of the student's list", () => {
    const { forStudent, dataNotes } = splitWarnings([
      "Recipient must have taken up the Tuition Grant Scheme during enrolment.",
      "re-checked against the live SUTD page on 2026-12-08 (spot-check follow-up)",
      "merit_requirements from the award's own wording ('deserving'): SIT selects recipients",
      "hand-extracted via a summarising web fetch on 2026-12-07",
      "academic_year 2025 looks out of date; do not assume the next cycle",
    ]);
    expect(forStudent).toEqual([
      "Recipient must have taken up the Tuition Grant Scheme during enrolment.",
      "The page describes an earlier academic year, so details may change for the next cycle.",
    ]);
    expect(dataNotes).toHaveLength(4);
  });
});
