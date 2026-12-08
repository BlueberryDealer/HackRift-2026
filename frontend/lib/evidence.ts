// What the award page shows under each criterion. Most evidence is a quote from the official page,
// but some is the data team's note about where a value came from ("No citizenship rule on the award
// page…", "SIT … brochure: 'X | SC/SPR'", "…(URL)"). Quotes are shown as quotes; notes become a
// short plain line, so a default is never dressed up as something the page said.

export type Evidence =
  | { kind: "quote"; text: string; source: string | null }
  | { kind: "note"; text: string; source: string | null }
  | null;

const SOURCE = /\s*\[source:\s*(\S+?)\]\s*/;

export function evidenceView(raw: string | undefined): Evidence {
  if (!raw) return null;
  const source = raw.match(SOURCE)?.[1] ?? null;
  let t = raw.replace(SOURCE, " ").trim();

  if (/\(URL\)$/.test(t)) return null;
  if (/^no [\w/ -]+ rule on the award page/i.test(t)) {
    const sitNorm = /SIT norm/i.test(t) ? " Most SIT donor-funded awards are for Singapore Citizens and PRs, so check with SIT." : "";
    return { kind: "note", text: `Not stated on the award page.${sitNorm}`, source: null };
  }
  if (/^scheme page states no [\w ]+ rule/i.test(t)) return { kind: "note", text: "Not stated on the award page; the university's general rule applies.", source };
  if (/^SIT\b.*\bbrochure\b/i.test(t)) return { kind: "note", text: "From SIT's financial aid brochure, which lists this award.", source };

  t = t.replace(/\s*\((shared|summary|Forward SITizen)[^)]*\)\s*$/i, "").trim();
  return t ? { kind: "quote", text: t.replace(/^"([\s\S]*)"$/, "$1"), source } : null;
}
