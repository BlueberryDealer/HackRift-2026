// Award records carry two kinds of warnings: things a student should know before applying
// ("must have taken up the Tuition Grant") and the data team's own notes ("verified verbatim…",
// "the matcher should…", "income cap = …"). Students see the first kind, in plain words.
// There are hundreds of distinct notes, so students only see notes that match a known
// student-facing pattern (STUDENT) or have a plain rewrite (REWRITE). Everything else stays in
// dataNotes, for the team, and isn't shown.

const INTERNAL = [
  /^verified verbatim/i,
  /^needs info: .* (confidence gate|missing evidence)/i,
  /^assumed /i,
  /^hand-extracted/i,
  /\b(matcher|app) should\b/i,
  /\bleft (null|empty)\b/i,
  /\bso [a-z_]+ is null\b/i,
  /^(citizenship|residency) from /i,
  /summarising (web )?fetch/i,
  /^source states only/i,
  /^programmes still unknown/i,
  /^merit_requirements from/i,
  /^income (cap|test) (=|is) /i,
  /^PCI threshold not stated/i,
  /^scheme page says/i,
  /deep links not available/i,
  /requirement not stated on the page$/i,
  /^'[^']+' = /,
  /page wording used/i,
  /not encoded/i,
  /^'up to' value/i,
  /^duration not stated/i,
  /\b(vague|subjective criteria)\b/i,
  // Notes from the 8 Dec spot check (data/patches/spot_check_fixes_2026-12-08.json).
  /re-checked against the live/i,
  /spot-check/i,
  /^income (cap|limit) (=|set to|corrected)/i,
  /^bond from /i,
  /^all SUSS full-time schemes sit/i,
  /^multi-year tenure on the page differs/i,
  /^older brochure edition/i,
  /^page has placeholder text/i,
  /\bthe form (has|needs) no\b/i,
  /^provider inferred/i,
  /^'since academic year/i,
  /\b[a-z]+_[a-z_]+\b/, // field names (academic_year, merit_requirements…) mean a note for the team
];

const NO_DATES = "The official page doesn't give application dates. Ask the financial aid office when to apply.";
const OLD_PAGE = "The official page may be from an earlier year, so check this year's dates and amounts.";

// Plain-English versions of notes that matter to students but are written for the team.
const REWRITE: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/^need-based .*no income cap is stated/i, "For students in financial need, but the page gives no income limit. The university decides who qualifies."],
  [/^amount not published/i, "The amount isn't published."],
  [/^award amount (is )?not stated.*financial need/i, "The amount isn't published. It depends on your financial need."],
  [/^page says 'selected' programmes/i, "Only for selected programmes, which the page doesn't name. Ask the financial aid office."],
  [/SIT's 2026 financial-aid window|single SIT window/i, "Apply in SIT's yearly financial aid window. The last one ran 1 Jul to 31 Aug 2026, and the next one hasn't been announced."],
  [/out of date|may be outdated|\bstale\b/i, OLD_PAGE],
  [/^(no application dates|application dates (and application URL )?not stated|closing date not stated)/i, NO_DATES],
  [/^programme exclusion: excludes (.*)$/i, (m) => `Not open to ${m[1]} students.`],
  [/^financial need is a preference/i, "Financial need is preferred, not required."],
  [/^(.*?) only: the form has no .*$/i, (m) => `${m[1]} only.`],
];

// Notes written as advice to the applicant.
const STUDENT = [
  /^recipients? (must|will|are|is)\b/i,
  /\bmust (have )?take?n? up the (MOE )?Tuition Grant/i,
  /^apply\b/i,
  /^applicants? (must|should|are)\b/i,
  /^preference (for|given)\b/i,
  /^tenable\b/i,
  /\bmay impose repayment\b/i,
  /^stacking is allowed\b/i,
  /^no separate application\b/i,
  /existing eligible students are invited/i,
  /\bhours of (community )?service\b/i,
  /^Forward SITizen Initiative award: scheme rules apply/i,
  /^open to\b/i,
  /^(only|not) (for|open to)\b/i,
];

function tidy(s: string): string {
  const t = s
    .replace(/\s*<=\s*/g, " at most ")
    .replace(/\s*>=\s*/g, " at least ")
    .replace(/\s*\((from the page; )?year not stated\)/i, "")
    .trim();
  const cap = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?)]$/.test(cap) ? cap : `${cap}.`;
}

export function splitWarnings(warnings: string[]): { forStudent: string[]; dataNotes: string[] } {
  const forStudent: string[] = [];
  const dataNotes: string[] = [];
  for (const w of warnings) {
    const hit = REWRITE.find(([re]) => re.test(w));
    if (hit) {
      const [re, out] = hit;
      forStudent.push(typeof out === "string" ? out : out(w.match(re)!));
      dataNotes.push(w);
    } else if (STUDENT.some((re) => re.test(w)) && !INTERNAL.some((re) => re.test(w))) {
      forStudent.push(tidy(w));
    } else {
      dataNotes.push(w);
    }
  }
  return { forStudent: [...new Set(forStudent)], dataNotes };
}

