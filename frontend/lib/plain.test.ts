import { describe, expect, it } from "vitest";
import { cardReasons, plainMissing, plainReason } from "./plain";
import { gpaBand } from "./ranking";
import type { StudentProfile } from "./types";
import { evidenceView } from "./evidence";
import { splitWarnings } from "./warnings";

describe("plain wording for students", () => {
  it("rewrites matcher lines without changing their meaning", () => {
    expect(plainMissing("Merit-based (deserving), assessed by the provider")).toBe("Chosen on merit, so the provider decides");
    expect(plainMissing("Programme rules aren't clear on the source page")).toBe(
      "The official page doesn't say clearly which programmes qualify",
    );
    expect(plainMissing("Per capita household income at most S$1,000 (we don't know yours)")).toBe(
      "Per capita household income at most S$1,000 (you didn't say)",
    );
    expect(plainMissing("AI check: female students only (the official page says “Open to female undergraduates”)")).toBe(
      "female students only (the official page says “Open to female undergraduates”)",
    );
    expect(plainMissing("Something new")).toBe("Something new");
    expect(plainReason("✓ Need-based: you're in MOE bursary Tier 3 (based on MOE tiers)")).toBe(
      "Your household income is within government bursary Tier 3",
    );
  });

  it("keeps the data team's notes off the award page", () => {
    const { forStudent, dataNotes } = splitWarnings([
      "merit_requirements from the award's own wording ('deserving'): SIT selects recipients (added 2026-12-08)",
      "income cap = the prevailing government bursary per-capita income limit (not a number on this page)",
      "academic_year 2024 looks out of date; do not assume the next cycle",
      "Recipient must have taken up the Tuition Grant Scheme during enrolment.",
      "programme exclusion: excludes Music",
      "Page has placeholder text.",
      "Do not equate all Applied Computing pathways.",
    ]);
    expect(forStudent).toEqual([
      "The official page may be from an earlier year, so check this year's dates and amounts.",
      "Recipient must have taken up the Tuition Grant Scheme during enrolment.",
      "Not open to Music students.",
    ]);
    expect(dataNotes).toHaveLength(6);
  });
});

describe("evidence on the award page", () => {
  it("shows quotes as quotes and the team's notes as plain lines", () => {
    expect(evidenceView("valued at $11,000 per year")).toEqual({ kind: "quote", text: "valued at $11,000 per year", source: null });
    expect(evidenceView("bond-free-scholarship/ocbc-sit-scholarship (URL)")).toBeNull();
    expect(evidenceView("No full-time/part-time rule on the award page or shared terms page")?.kind).toBe("note");
    expect(
      evidenceView("No citizenship rule on the award page. SIT norm: 109 of 120 [source: https://singaporetech.edu.sg/media/fas]")?.text,
    ).toContain("Most SIT donor-funded awards");
  });
});

describe("GPA stays private", () => {
  const passes = [
    "✓ Course cluster: Infocomm Technology; yours is Infocomm Technology",
    "✓ Need-based: you're in MOE bursary Tier 3 (based on MOE tiers)",
  ];
  it("names only a strong GPA, and never the band or number", () => {
    expect(cardReasons(passes, [{ label: "Strong GPA for merit awards" }])).toEqual([
      "Infocomm Technology cluster",
      "Tier 3 income",
      "strong GPA",
    ]);
    const aboveAverage = cardReasons(passes, [{ label: "Above-average GPA for merit awards" }]);
    expect(aboveAverage).toEqual(["Infocomm Technology cluster", "Tier 3 income"]);
    expect(aboveAverage.join(" ")).not.toMatch(/GPA/);
  });
  it("bands GPA / scale the same way as the backend", () => {
    const p = (gpa: number | null, gpa_scale: number | null = null) => ({ university: "SIT", gpa, gpa_scale }) as StudentProfile;
    expect(gpaBand(p(4.27))).toBe("outstanding");
    expect(gpaBand(p(3.76))).toBe("above_average");
    expect(gpaBand(p(3.2))).toBe("average");
    expect(gpaBand(p(3.4, 4))).toBe("outstanding");
    expect(gpaBand(p(null))).toBeNull();
  });
});
