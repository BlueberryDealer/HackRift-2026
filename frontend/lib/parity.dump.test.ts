// Writes what this matcher returns for a fixed grid of profiles on the CURRENT data/*.json, so the Python
// evaluator's test can check they agree award by award. backend/tests/test_parity.py runs this itself
// (PARITY=1, PARITY_OUT=<temp file>) every time, so the check follows whatever data you have locally.
// Besides the main grid it covers the edge cases: odd profiles (sanitiseProfile), malformed award
// records (normaliseAward) and the rule-based chat (chatReply). Only runs when PARITY=1.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { it } from "vitest";
import { normaliseAwards } from "./awardData";
import { chatReply } from "./chat";
import { mockMatch } from "./mockMatch";
import { sanitiseProfile } from "./profile";
import type { AwardRecord, MoeTiers, ProgrammeClusters, RankingRules, StudentProfile } from "./types";

const ROOT = path.resolve(__dirname, "..", "..");
const FILES = ["cross_uni_awards.json", "nus_awards.json", "ntu_awards.json", "smu_awards.json", "sutd_awards.json", "sit_awards.json", "suss_awards.json"];

const digest = (reasons: string[], missing: string[]) =>
  createHash("sha1").update(JSON.stringify([reasons, missing])).digest("hex").slice(0, 12);

it.runIf(process.env.PARITY === "1")("dump parity fixture", () => {
  const read = (...p: string[]) => JSON.parse(readFileSync(path.join(ROOT, ...p), "utf-8"));
  const byId = new Map<string, AwardRecord>();
  for (const f of FILES) for (const r of normaliseAwards(read("data", f)).awards) byId.set(r.id, r);
  const awards = [...byId.values()];
  const table = read("data", "programme_clusters.json") as ProgrammeClusters;
  const moe = read("data", "moe_bursary_tiers.json") as MoeTiers;
  const rules = read("data", "ranking_rules.json") as Partial<RankingRules>;
  const fx = (f: string) => read("backend", "tests", "fixtures", f);

  // Compact: id, status, score, and a hash of the reason/missing text (the full text is ~1.7 MB).
  const run = (raw: unknown, pool: AwardRecord[]) => {
    const r = mockMatch(sanitiseProfile(raw), pool, table, moe, rules);
    const results = r.results.map((x) => [x.award_id, x.status, x.score, digest(x.reasons, x.missing)]);
    return { pci_monthly_sgd: r.pci_monthly_sgd, moe_tier: r.moe_tier, counts: r.counts, results };
  };
  const profiles = fx("parity_profiles.json") as unknown[];
  const odd = fx("parity_odd_profiles.json") as unknown[];
  const oddAwards = normaliseAwards(fx("odd_awards.json"));
  const oddPool = [...new Map(oddAwards.awards.map((a) => [a.id, a])).values()]; // later copies win, like the loaders
  const chats = fx("parity_chat.json") as { message: string; profile: StudentProfile | null }[];
  const groups = (read("data", "programmes.json") as { universities: Record<string, { programmes: string[] }[]> }).universities;
  const programmes = Object.fromEntries(Object.entries(groups).map(([u, gs]) => [u, gs.flatMap((g) => g.programmes)]));
  const data = { awards, clusters: table, tiers: moe, rules, programmes };

  const out = {
    main: profiles.map((p) => run(p, awards)),
    odd_profiles: odd.map((p) => ({ profile: sanitiseProfile(p), match: run(p, awards) })),
    odd_awards: { normalised: oddAwards.awards, dropped: oddAwards.dropped, results: profiles.slice(0, 20).map((p) => run(p, oddPool)) },
    chat: chats.map(({ message, profile }) => {
      const r = chatReply(message, profile, data);
      return {
        reply: r.reply,
        university: r.profile?.university ?? null,
        programme: r.profile?.programme ?? null,
        schemes: r.schemes.map((x) => [x.id, x.status]),
        suggestions: r.suggestions,
        pci_monthly_sgd: r.pci_monthly_sgd,
      };
    }),
  };
  writeFileSync(process.env.PARITY_OUT ?? path.join(ROOT, "backend", "tests", "fixtures", "parity_expected.json"), JSON.stringify(out));
  // 916 awards x 166 profiles takes ~5 s on a CI runner, over Vitest's 5 s default.
}, 120_000);
