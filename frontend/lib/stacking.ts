// The Stacking Advisor's rules: each award's published "can it be held with other awards" rule
// (AwardRecord.stacking) in plain words, and a conservative check of two awards against each other.
// Rules only, no AI. It never says two awards combine unless both pages allow it.
import type { AwardRecord } from "./types";

type Stacking = AwardRecord["stacking"];
export type StackKind = "ok" | "limit" | "unknown";

// Plain versions of the most common published rules (they cover most of the 360+ records that have one).
const PLAIN: [RegExp, string][] = [
  [
    /^(SIT donated-award terms|shared terms):/i,
    "You can't also hold a scholarship or sponsorship that covers more than tuition in the same academic year. Other awards are approved case by case.",
  ],
  [
    /^may be held with a government bursary( \(HECB\/HEB\))?( if eligible)?; no other awards? of a similar nature without (SMU's prior )?written approval/i,
    "You can hold it with a government bursary (HECB or HEB). Any other similar award needs written approval first.",
  ],
  [/^may be held with a government bursary \(HECB\/HEB\) if eligible$/i, "You can hold it with a government bursary (HECB or HEB)."],
  [/^no other award of a similar nature without SMU's prior written approval/i, "You can't hold another similar award without SMU's written approval."],
  [
    /^no other scholarship, bursary, grant or award at the same time without NUS approval/i,
    "You can't hold another scholarship, bursary or grant at the same time without NUS's approval.",
  ],
];

function sentence(s: string): string {
  const t = s.trim().replace(/\//g, " or ");
  const cap = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(cap) ? cap : `${cap}.`;
}

/** The award's own rule in plain words, and whether it limits combining. */
export function stackingRule(st: Stacking): { text: string; kind: StackKind } {
  if (!st || (st.allowed_with_other_awards == null && !st.note))
    return { text: "The official page doesn't say whether you can hold this with other awards.", kind: "unknown" };
  const note = st.note?.trim() ?? "";
  const plain = PLAIN.find(([re]) => re.test(note))?.[1];
  const text = plain ?? (note ? sentence(note) : st.allowed_with_other_awards ? "Can be held with other awards." : "Can't be held with other awards.");
  if (st.allowed_with_other_awards === true) return { text, kind: "ok" };
  if (st.allowed_with_other_awards === false) return { text, kind: "limit" };
  return { text, kind: /\b(no other|cannot|can't|not (eligible|permitted)|without .*approval|case by case)\b/i.test(note) ? "limit" : "ok" };
}

export type StackPick = Pick<AwardRecord, "id" | "name" | "type" | "stacking">;

export type PairVerdict = "clash" | "check" | "ok" | "unknown";

const names = (a: StackPick) => [a.name, a.id].join(" ").toLowerCase();

/** Can `a` and `b` be held together, going only by what their pages say? */
export function pairVerdict(a: StackPick, b: StackPick): PairVerdict {
  // A page that names the other award ("Cannot be held with the Higher Education Bursary").
  const mentions = (x: StackPick, y: StackPick) => {
    const n = (x.stacking?.note ?? "").toLowerCase();
    if (!n || x.stacking?.allowed_with_other_awards !== false) return false;
    const yn = names(y);
    return (/higher education bursary|\bheb\b/.test(n) && /higher education bursary|\bheb\b/.test(yn) && !/community/.test(yn)) ||
      (/\bhecb\b|community bursary/.test(n) && /community bursary|hecb/.test(yn));
  };
  if (mentions(a, b) || mentions(b, a)) return "clash";
  const ka = stackingRule(a.stacking).kind;
  const kb = stackingRule(b.stacking).kind;
  if (ka === "limit" || kb === "limit") return "check";
  if (ka === "ok" && kb === "ok") return "ok";
  return "unknown";
}
