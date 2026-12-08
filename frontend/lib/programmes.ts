import type { ProgrammeGroup } from "./types";

/** Programmes whose name has every word typed ("comp sci", "software eng"). If no name does, the
 *  school or cluster name counts too, so "health" still finds SIT's Health and Social Sciences programmes. */
export function filterGroups(groups: ProgrammeGroup[], query: string): ProgrammeGroup[] {
  const words = query.toLowerCase().replace(/&/g, " and ").split(/\s+/).filter(Boolean);
  if (!words.length) return groups;
  const pick = (withGroup: boolean) =>
    groups
      .map((g) => ({
        group: g.group,
        programmes: g.programmes.filter((p) => {
          const hay = (withGroup ? `${p} ${g.group}` : p).toLowerCase().replace(/&/g, " and ");
          return words.every((w) => hay.includes(w));
        }),
      }))
      .filter((g) => g.programmes.length);
  const byName = pick(false);
  return byName.length ? byName : pick(true);
}
