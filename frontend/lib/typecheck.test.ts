import { execFileSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Catches merge leftovers such as a call to a helper whose import was dropped
// (e.g. "biggestAward is not defined" on /results). Vitest does not type-check,
// and pages are not imported by unit tests, so run tsc over the whole app.
describe("typecheck", () => {
  it("tsc --noEmit passes for the whole frontend", () => {
    const root = path.resolve(__dirname, "..");
    const tsc = path.join(root, "node_modules", "typescript", "bin", "tsc");
    let out = "";
    try {
      execFileSync(process.execPath, [tsc, "--noEmit", "-p", root], { cwd: root, encoding: "utf-8" });
    } catch (e) {
      out = String((e as { stdout?: string }).stdout ?? e);
    }
    expect(out).toBe("");
  }, 180_000);
});
