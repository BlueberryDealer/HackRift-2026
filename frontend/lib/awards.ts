import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { normaliseAwards } from "./awardData";
import { normaliseCluster } from "./mockMatch";
import { UNIVERSITIES, type AwardRecord, type FormOptions, type MoeTiers, type ProgrammeClusters, type ProgrammeGroup, type RankingRules, type University } from "./types";

// Server-side data access: reads the JSON files in /data, with the same files, order and repairs as
// backend/scholaria/data.py (AwardRepository). Every record goes through normaliseAward
// (lib/awardData.ts). A missing or unreadable file is logged and skipped, so one bad file can't take
// the site down. sit_sample.json is skipped on purpose: sit_awards.json holds newer copies of the same ids.
const DATA_DIR = path.resolve(process.cwd(), "..", "data");
export const AWARD_FILES = [
  "cross_uni_awards.json",
  "nus_awards.json",
  "ntu_awards.json",
  "smu_awards.json",
  "sutd_awards.json",
  "sit_awards.json",
  "suss_awards.json",
];

/** The parsed file, or null (logged) when it's missing or not valid JSON. */
function readJson(name: string): unknown {
  try {
    return JSON.parse(readFileSync(path.join(DATA_DIR, name), "utf-8"));
  } catch (e) {
    console.error(`data file ${name} unreadable: ${(e as Error).message}`);
    return null;
  }
}

/** A lookup table (an object), or null when it's missing or malformed. */
function readTable<T>(name: string): T | null {
  const t = readJson(name);
  return t && typeof t === "object" && !Array.isArray(t) ? (t as T) : null;
}

let cache: AwardRecord[] | null = null;
let byIdCache: Map<string, AwardRecord> | null = null;

export function getAwards(): AwardRecord[] {
  if (cache) return cache;
  const byId = new Map<string, AwardRecord>();
  for (const f of AWARD_FILES) {
    const { awards, dropped } = normaliseAwards(readJson(f));
    if (dropped) console.warn(`${f}: dropped ${dropped} record(s) without a usable id, name, institution, type or source_url`);
    for (const r of awards) byId.set(r.id, r);
  }
  cache = [...byId.values()];
  byIdCache = byId;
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
export function getProgrammeClusters(): ProgrammeClusters | null {
  clusterCache ??= readTable<ProgrammeClusters>("programme_clusters.json");
  return clusterCache;
}

let moeCache: MoeTiers | null = null;

/** MOE AY2026 government bursary tiers (data/moe_bursary_tiers.json, shared with the backend). */
export function getMoeTiers(): MoeTiers | null {
  moeCache ??= readTable<MoeTiers>("moe_bursary_tiers.json");
  return moeCache;
}

let rulesCache: Partial<RankingRules> | null = null;

/** The points used to rank awards (data/ranking_rules.json, shared with the backend). Read on every call in
 *  development, so you can change a number and re-run a search without restarting. */
export function getRankingRules(): Partial<RankingRules> | null {
  if (rulesCache && process.env.NODE_ENV === "production") return rulesCache;
  rulesCache = readTable<Partial<RankingRules>>("ranking_rules.json");
  return rulesCache;
}

export function getAward(id: string): AwardRecord | undefined {
  getAwards();
  return byIdCache?.get(id) ?? byIdCache?.get(safeDecode(id));
}

/** Route params can arrive still percent-encoded; a malformed escape is left as it is. */
function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

let programmeCache: Record<University, ProgrammeGroup[]> | null = null;

/** data/programmes.json: each university's programmes, grouped by school (MOE GES 2024 + official sites). */
export function getProgrammeGroups(): Record<University, ProgrammeGroup[]> {
  programmeCache ??=
    readTable<{ universities?: Record<University, ProgrammeGroup[]> }>("programmes.json")?.universities ??
    ({} as Record<University, ProgrammeGroup[]>);
  return programmeCache;
}

export function getFormOptions(): FormOptions {
  const clusters = new Set<string>();
  for (const a of getAwards())
    for (const c of a.course_clusters ?? []) if (c !== "ANY") clusters.add(normaliseCluster(c, getProgrammeClusters()));
  const groups = getProgrammeGroups();
  return {
    programmes: Object.fromEntries(
      UNIVERSITIES.map((u) => [u, (groups[u] ?? []).flatMap((g) => g.programmes)]),
    ) as Record<University, string[]>,
    programme_groups: Object.fromEntries(UNIVERSITIES.map((u) => [u, groups[u] ?? []])) as Record<
      University,
      ProgrammeGroup[]
    >,
    course_clusters: [...clusters].sort((x, y) => x.localeCompare(y)),
  };
}
