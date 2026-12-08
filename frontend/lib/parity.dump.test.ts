// Writes what this matcher returns for a fixed grid of profiles on the CURRENT data/*.json, so the Python
// evaluator's test can check they agree award by award. backend/tests/test_parity.py runs this itself
// (PARITY=1, PARITY_OUT=<temp file>) every time, so the check follows whatever data you have locally.
// Only runs when PARITY=1.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { it } from "vitest";
import { mockMatch } from "./mockMatch";
import type { AwardRecord, MoeTiers, ProgrammeClusters, RankingRules, StudentProfile } from "./types";

const ROOT = path.resolve(__dirname, "..", "..");
const FILES = ["cross_uni_awards.json", "nus_awards.json", "ntu_awards.json", "smu_awards.json", "sutd_awards.json", "sit_awards.json", "suss_awards.json"];

const digest = (reasons: string[], missing: string[]) =>
  createHash("sha1").update(JSON.stringify([reasons, missing])).digest("hex").slice(0, 12);

it.runIf(process.env.PARITY === "1")("dump parity fixture", () => {
  const byId = new Map<string, AwardRecord>();
  for (const f of FILES) for (const r of JSON.parse(readFileSync(path.join(ROOT, "data", f), "utf-8")) as AwardRecord[]) byId.set(r.id, r);
  const awards = [...byId.values()];
  const table = JSON.parse(readFileSync(path.join(ROOT, "data", "programme_clusters.json"), "utf-8")) as ProgrammeClusters;
  const moe = JSON.parse(readFileSync(path.join(ROOT, "data", "moe_bursary_tiers.json"), "utf-8")) as MoeTiers;
  const rules = JSON.parse(readFileSync(path.join(ROOT, "data", "ranking_rules.json"), "utf-8")) as Partial<RankingRules>;
  const fx = path.join(ROOT, "backend", "tests", "fixtures");
  const profiles = JSON.parse(readFileSync(path.join(fx, "parity_profiles.json"), "utf-8")) as StudentProfile[];
  const out = profiles.map((p) => {
    const r = mockMatch(p, awards, table, moe, rules);
    // Compact: id, status, score, and a hash of the reason/missing text (the full text is ~1.7 MB).
    const results = r.results.map((x) => [x.award_id, x.status, x.score, digest(x.reasons, x.missing)]);
    return { pci_monthly_sgd: r.pci_monthly_sgd, moe_tier: r.moe_tier, counts: r.counts, results };
  });
  writeFileSync(process.env.PARITY_OUT ?? path.join(fx, "parity_expected.json"), JSON.stringify(out));
});
