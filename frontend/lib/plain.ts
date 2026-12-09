// Student-facing wording for the matcher's reason and missing lines.
// The matcher's own text stays as it is (backend/scholaria/rules/evaluator.py must produce the same
// strings, and test_parity compares them), so the wording for students is done here, at display time.

const REWRITE_MISSING: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/^Merit-based \([\s\S]*\), assessed by the provider$/, "Chosen on merit, so the provider decides"],
  [/^(\w[\w ]*) rules aren't clear on the source page$/, (m) => `The official page doesn't say clearly which ${m[1].toLowerCase()}s qualify`],
  [/^Income or other rules on the source page are unclear$/, "The official page isn't clear about the income or other rules"],
  [/^Programme: only some are eligible \(you didn't pick yours\)$/, "Only some programmes qualify. Pick yours on the form to check"],
  [/^Need-based: household income and size \(to place you in an MOE bursary tier\)$/, "For students in financial need. Add your household income to check"],
  [
    /^Need-based: your household income is above the MOE bursary tiers.*$/,
    "For students in financial need. Your household income is above the government bursary limits, so you're unlikely to qualify",
  ],
  [
    /^Need-based, income limit not published: you're in MOE bursary Tier (\d), so you may qualify \(based on MOE tiers\)$/,
    (m) => `For students in financial need, but the official page doesn't publish an income limit. Your household income is in government bursary Tier ${m[1]}, so it's worth checking`,
  ],
  [/^Income limit not published on the official page$/, "The official page doesn't publish an income limit. Check with the provider"],
  [/^AI check: ([\s\S]*)$/, (m) => m[1]],
  [/ \(we don't know yours\)$/, " (you didn't say)"],
  [/ \(can't tell from your answers\)$/, " (check this applies to you)"],
];

export function plainMissing(s: string): string {
  for (const [re, out] of REWRITE_MISSING) {
    const m = s.match(re);
    if (!m) continue;
    if (typeof out === "function") return out(m);
    // A suffix rule rewrites only the end of the line.
    return re.source.startsWith("^") ? out : s.replace(re, out);
  }
  return s;
}

/** A "✓ …" line from the matcher, as the student should read it (without the mark). */
export function plainReason(s: string): string {
  const t = s.replace(/^[✓✗] /, "");
  return t
    .replace(/^Need-based: you're in MOE bursary Tier (\d) \(based on MOE tiers\)$/, "Your household income is within government bursary Tier $1")
    .replace(/^Open to any citizenship$/, "Open to all citizenships")
    .replace(/ \(from your programme\)$/, "");
}

/** The checks worth naming on a card, most specific first, in a few words each. */
export function cardReasons(reasons: string[], factors: { label: string }[] = []): string[] {
  const out: [number, string][] = [];
  // Ranking-only signals worth naming (never an eligibility check).
  for (const f of factors) {
    // Only an outstanding GPA is named; other bands stay internal (ranking only).
    if (f.label === "Strong GPA for merit awards") out.push([3, "strong GPA"]);
  }
  for (const r of reasons) {
    if (!r.startsWith("✓ ")) continue;
    const t = r.slice(2);
    let m: RegExpMatchArray | null;
    if (t.startsWith("Programme")) out.push([0, "your programme"]);
    else if ((m = t.match(/^Course cluster: .*; yours is (.+?)( \(from your programme\))?$/))) out.push([1, `${m[1]} cluster`]);
    else if ((m = t.match(/^Need-based: you're in MOE bursary Tier (\d)/))) out.push([2, `Tier ${m[1]} income`]);
    else if (/income at most/.test(t)) out.push([2, "the income limit"]);
    else if (t.startsWith("Year of study")) out.push([3, "your year"]);
    else if (t.startsWith("Only for")) out.push([4, t.replace(/^Only for (.+) students$/, "$1 students only")]);
    else if (t.startsWith("Citizenship") || t === "Open to any citizenship") out.push([5, "your citizenship"]);
  }
  return [...new Set(out.sort((a, b) => a[0] - b[0]).map(([, x]) => x))];
}
