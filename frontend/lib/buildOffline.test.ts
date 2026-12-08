import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// `next/font/google` downloads fonts from Google during `next build`. When Google answers
// badly the build fails before any test runs (CI "Playwright (backend)", 8 Dec). Fonts are
// self-hosted in app/fonts via next/font/local; this keeps the build free of network calls.
const root = path.resolve(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(tsx?|jsx?|mjs)$/.test(name) ? [full] : [];
  });
}

describe("build needs no network", () => {
  it("no file imports next/font/google", () => {
    const files = ["app", "components", "lib"].flatMap((d) => sourceFiles(path.join(root, d)));
    const offenders = files
      .filter((f) => !f.endsWith("buildOffline.test.ts"))
      .filter((f) => readFileSync(f, "utf-8").includes("next/font/google"))
      .map((f) => path.relative(root, f));
    expect(offenders).toEqual([]);
  });
});
