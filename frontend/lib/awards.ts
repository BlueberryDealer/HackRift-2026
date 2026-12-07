import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { UNIVERSITIES, type AwardRecord, type FormOptions, type University } from "./types";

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

export function getAward(id: string): AwardRecord | undefined {
  return getAwards().find((a) => a.id === id);
}

export function getFormOptions(): FormOptions {
  const programmes = Object.fromEntries(UNIVERSITIES.map((u) => [u, new Set<string>()])) as Record<
    University,
    Set<string>
  >;
  for (const a of getAwards()) {
    if (a.institution === "ANY") continue;
    for (const p of a.programmes ?? []) if (p !== "ANY") programmes[a.institution].add(p);
  }
  return {
    programmes: Object.fromEntries(
      UNIVERSITIES.map((u) => [u, [...programmes[u]].sort((x, y) => x.localeCompare(y))]),
    ) as Record<University, string[]>,
  };
}
