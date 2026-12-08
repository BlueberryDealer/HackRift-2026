// Award records carry two kinds of warnings: things a student should know before applying
// ("must have taken up the Tuition Grant") and the data team's own notes ("verified verbatim…",
// "the matcher should…"). Students see the first kind; the second goes in a collapsed "data notes" list.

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
  /re-checked against the live/i,
  /spot-check/i,
  /^merit_requirements from /i,
  /^income (cap|limit) (=|set to|corrected)/i,
  /^income test is .*not encoded/i,
  /^bond from /i,
  /^scheme page says /i,
  /^all SUSS full-time schemes sit/i,
  /^multi-year tenure on the page differs/i,
  /^older brochure edition/i,
  /^page has placeholder text/i,
  /\bthe form (has|needs) no\b/i,
  /^provider inferred/i,
  /^'since academic year/i,
];

// Plain-English versions of common notes that matter to students but are written for the team.
const REWRITE: [RegExp, string][] = [
  [/^academic_year .* looks out of date/i, "The page describes an earlier academic year, so details may change for the next cycle."],
  [/^need-based .*no income cap is stated/i, "For students in financial need, but the page gives no income limit. The university decides who qualifies."],
  [/^amount not published/i, "The amount isn't published."],
  [/^page says 'selected' programmes/i, "Only for selected programmes, which the page doesn't name. Ask the financial aid office."],
];

export function splitWarnings(warnings: string[]): { forStudent: string[]; dataNotes: string[] } {
  const forStudent: string[] = [];
  const dataNotes: string[] = [];
  for (const w of warnings) {
    const plain = REWRITE.find(([re]) => re.test(w));
    if (plain) {
      forStudent.push(plain[1]);
      dataNotes.push(w);
    } else if (INTERNAL.some((re) => re.test(w))) {
      dataNotes.push(w);
    } else {
      forStudent.push(w);
    }
  }
  return { forStudent: [...new Set(forStudent)], dataNotes };
}
