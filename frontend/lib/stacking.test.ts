import { describe, expect, it } from "vitest";
import { pairVerdict, stackingRule, type StackPick } from "./stacking";

const pick = (id: string, name: string, stacking: StackPick["stacking"]): StackPick => ({ id, name, type: "bursary", stacking });

describe("Stacking Advisor rules", () => {
  it("puts common rules in plain words", () => {
    const r = stackingRule({
      allowed_with_other_awards: null,
      note: "SIT donated-award terms: cannot also hold a scholarship/sponsorship that covers more than tuition in the same academic year; other combinations are approved case by case",
    });
    expect(r.kind).toBe("limit");
    expect(r.text).toMatch(/^You can't also hold a scholarship or sponsorship/);
    expect(stackingRule(null).kind).toBe("unknown");
    expect(stackingRule({ allowed_with_other_awards: true, note: "may accept another bursary concurrently" })).toEqual({
      text: "May accept another bursary concurrently.",
      kind: "ok",
    });
  });

  it("never says two awards combine unless both pages allow it", () => {
    const ok1 = pick("a", "A Bursary", { allowed_with_other_awards: true, note: null });
    const ok2 = pick("b", "B Bursary", { allowed_with_other_awards: true, note: null });
    const silent = pick("c", "C Bursary", null);
    const limited = pick("d", "D Bursary", { allowed_with_other_awards: false, note: "no other scholarships or grants without university approval" });
    expect(pairVerdict(ok1, ok2)).toBe("ok");
    expect(pairVerdict(ok1, silent)).toBe("unknown");
    expect(pairVerdict(ok1, limited)).toBe("check");
  });

  it("spots a page that names the other award", () => {
    const hecb = pick("hecb", "Higher Education Community Bursary", { allowed_with_other_awards: false, note: "Cannot be held with the Higher Education Bursary." });
    const heb = pick("heb", "Higher Education Bursary", { allowed_with_other_awards: false, note: "Cannot be held with HECB." });
    expect(pairVerdict(hecb, heb)).toBe("clash");
    expect(pairVerdict(heb, hecb)).toBe("clash");
  });
});
