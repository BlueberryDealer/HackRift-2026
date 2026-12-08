import { describe, expect, it } from "vitest";
import { biggestAward, documentsFor, formatAmount } from "./format";
import type { AwardRecord, MatchResult } from "./types";

const award = (id: string, value: number | null, basis: string | null, extra: Partial<AwardRecord> = {}) =>
  ({ id, name: id, type: "bursary", amount: value == null && !basis ? null : { value, currency: "SGD", basis, note: null }, required_documents: null, ...extra }) as unknown as AwardRecord;
const row = (award_id: string, status: MatchResult["status"]): MatchResult => ({ award_id, status, score: 0, reasons: [], missing: [] });

describe("biggestAward", () => {
  const awards = {
    a: award("a", 3000, "per_year"),
    b: award("b", 500, "per_month"), // 6,000 a year: biggest
    c: award("c", 20000, "per_year"), // needs info: never counted
    d: award("d", null, null),
  };

  it("counts likely awards and picks the biggest yearly amount among them", () => {
    const r = biggestAward([row("a", "likely_meets"), row("b", "likely_meets"), row("c", "needs_info"), row("d", "likely_meets")], awards);
    expect(r.likely).toBe(3);
    expect(r.biggest?.id).toBe("b");
    expect(formatAmount(r.biggest!)).toBe("S$500 / month");
  });

  it("has no biggest when no likely award publishes an amount", () => {
    expect(biggestAward([row("d", "likely_meets"), row("c", "needs_info")], awards)).toEqual({ likely: 1, biggest: null });
  });
});

describe("documentsFor", () => {
  it("uses the award's own list when it has one", () => {
    expect(documentsFor(award("x", null, null, { required_documents: ["Form A"] }))).toEqual({ docs: ["Form A"], general: false });
  });
  it("adds essay items to the general list only for scholarships", () => {
    const b = documentsFor(award("x", null, null));
    const s = documentsFor(award("y", null, null, { type: "scholarship" }));
    expect(b.general).toBe(true);
    expect(s.docs.length).toBe(b.docs.length + 2);
  });
});

describe("formatAmount without a fixed value", () => {
  const noted = (note: string, institution = "SIT") =>
    ({ institution, amount: { value: null, currency: "SGD", basis: null, note } }) as unknown as AwardRecord;
  it("says who sets an unpublished amount instead of 'Varies'", () => {
    expect(formatAmount(noted("SIT does not publish bursary amounts"))).toBe("Set by SIT, based on need");
    expect(formatAmount(noted("Tier 1 S$6,300; Tier 2 S$5,250", "ANY"))).toBe("Depends on your income tier");
    expect(formatAmount(noted("need-assessed; from S$1,500", "NUS"))).toBe("Depends on financial need");
  });
});

describe("format edge cases", () => {
  it("handles unknown amount bases and bad dates", async () => {
    const { formatAmount, formatDate } = await import("./format");
    const a = { institution: "SIT", amount: { value: 500, currency: "SGD", basis: "weekly", note: null } } as unknown as Parameters<typeof formatAmount>[0];
    expect(formatAmount(a)).toBe("S$500");
    expect(formatDate("not a date")).toBeNull();
    expect(formatDate(null)).toBeNull();
    expect(formatDate("2027-03-19")).toMatch(/2027/);
  });
});

