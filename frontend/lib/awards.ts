import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { normaliseCluster } from "./mockMatch";
import { UNIVERSITIES, type AwardRecord, type FormOptions, type MoeTiers, type ProgrammeClusters, type RankingRules, type University } from "./types";

// Draft only: reads the JSON files in /data directly. The database Mowli is building
// follows the same shape, so this file is the only thing to replace later.
// sit_sample.json is skipped on purpose: sit_awards.json holds newer copies of the same ids.
const DATA_DIR = path.resolve(process.cwd(), "..", "data");
const FILES = [
  "cross_uni_awards.json",
  "nus_awards.json",
  "ntu_awards.json",
  "smu_awards.json",
  "sutd_awards.json",
  "sit_awards.json",
  "suss_awards.json",
];

let cache: AwardRecord[] | null = null;

export function getAwards(): AwardRecord[] {
  if (cache) return cache;
  const byId = new Map<string, AwardRecord>();
  for (const f of FILES) {
    const records = JSON.parse(readFileSync(path.join(DATA_DIR, f), "utf-8")) as AwardRecord[];
    for (const r of records) byId.set(r.id, r);
  }
  cache = [...byId.values()];
  return cache;
}

/** Counts for the landing page, so it never shows a hard-coded total. */
export function getStats() {
  const awards = getAwards();
  const by_institution: Record<string, number> = {};
  for (const a of awards) by_institution[a.institution] = (by_institution[a.institution] ?? 0) + 1;
  return { total: awards.length, by_institution };
}

let clusterCache: ProgrammeClusters | null = null;

/** Programme -> course cluster lookup, shared with the backend. */
export function getProgrammeClusters(): ProgrammeClusters {
  clusterCache ??= JSON.parse(readFileSync(path.join(DATA_DIR, "programme_clusters.json"), "utf-8")) as ProgrammeClusters;
  return clusterCache;
}

let moeCache: MoeTiers | null = null;

/** MOE AY2026 government bursary tiers (data/moe_bursary_tiers.json, shared with the backend). */
export function getMoeTiers(): MoeTiers {
  moeCache ??= JSON.parse(readFileSync(path.join(DATA_DIR, "moe_bursary_tiers.json"), "utf-8")) as MoeTiers;
  return moeCache;
}

let rulesCache: Partial<RankingRules> | null = null;

/** The points used to rank awards (data/ranking_rules.json, shared with the backend). Read on every call in
 *  development, so you can change a number and re-run a search without restarting. */
export function getRankingRules(): Partial<RankingRules> | null {
  if (rulesCache && process.env.NODE_ENV === "production") return rulesCache;
  try {
    rulesCache = JSON.parse(readFileSync(path.join(DATA_DIR, "ranking_rules.json"), "utf-8")) as Partial<RankingRules>;
  } catch {
    rulesCache = null;
  }
  return rulesCache;
}

export function getAward(id: string): AwardRecord | undefined {
  return getAwards().find((a) => a.id === id);
}

export function getFormOptions(): FormOptions {
  const programmes = Object.fromEntries(UNIVERSITIES.map((u) => [u, new Set<string>()])) as Record<
    University,
    Set<string>
  >;
  const clusters = new Set<string>();
  for (const a of getAwards()) {
    for (const c of a.course_clusters ?? []) if (c !== "ANY") clusters.add(normaliseCluster(c, getProgrammeClusters()));
    if (a.institution === "ANY") continue;
    for (const p of a.programmes ?? []) if (p !== "ANY") programmes[a.institution].add(p);
  }
  return {
    programmes: Object.fromEntries(
      UNIVERSITIES.map((u) => [u, [...programmes[u]].sort((x, y) => x.localeCompare(y))]),
    ) as Record<University, string[]>,
    course_clusters: [...clusters].sort((x, y) => x.localeCompare(y)),
  };
}
