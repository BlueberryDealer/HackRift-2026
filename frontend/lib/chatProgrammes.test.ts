// The chat's programme check: short or partial names find the full name in data/programmes.json.
// Same cases as backend/tests/test_chat_programmes.py.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveProgramme } from "./chat";

const groups = JSON.parse(readFileSync(path.join(__dirname, "..", "..", "data", "programmes.json"), "utf-8"))
  .universities as Record<string, { programmes: string[] }[]>;
const P = Object.fromEntries(Object.entries(groups).map(([u, gs]) => [u, gs.flatMap((g) => g.programmes)]));
const ICT_SE = "Information and Communications Technology (Software Engineering)";

describe("resolveProgramme", () => {
  it("finds the bracketed programme from a short name", () => {
    expect(resolveProgramme("SIT", "Software Engineering", P)).toEqual({ kind: "one", names: [ICT_SE] });
    expect(resolveProgramme("SIT", "software engineering!", P)).toEqual({ kind: "one", names: [ICT_SE] });
    expect(resolveProgramme("SIT", "fintech", P)).toEqual({ kind: "one", names: ["Applied Computing (Fintech)"] });
  });
  it("prefers an exact name, whatever the case", () => {
    expect(resolveProgramme("SMU", "software engineering", P)).toEqual({ kind: "one", names: ["Software Engineering"] });
    expect(resolveProgramme("NUS", "COMPUTER SCIENCE", P)).toEqual({ kind: "one", names: ["Computer Science"] });
    expect(resolveProgramme("NTU", "Accountancy & Business", P)).toEqual({ kind: "one", names: ["Accountancy and Business"] });
  });
  it("returns every match when there are several", () => {
    expect(resolveProgramme("SIT", "Applied Computing", P)).toEqual({
      kind: "many",
      names: ["Applied Computing (CSM pathway for working adults)", "Applied Computing (Fintech)"],
    });
  });
  it("finds nothing for unknown names", () => {
    expect(resolveProgramme("SIT", "Basket weaving", P)).toEqual({ kind: "none", names: [] });
    expect(resolveProgramme("SIT", "Software", {})).toEqual({ kind: "none", names: [] });
  });
});
