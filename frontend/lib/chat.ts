// Rule-based chat (port of backend/scholaria/chat.py, same replies). No LLM.
// Used by app/api/chat when the backend isn't running, so /chat works with plain `npm run dev`.
import { computePci, evaluate, mockMatch, studentTier, TODAY } from "./mockMatch";
import { sanitiseProfile } from "./profile";
import { mergeRules } from "./ranking";
import type {
  AwardRecord,
  ChatResponse,
  ChatScheme,
  MoeTiers,
  ProgrammeClusters,
  RankingRules,
  StudentProfile,
  University,
} from "./types";

export interface ChatData {
  awards: AwardRecord[];
  clusters: ProgrammeClusters | null;
  tiers: MoeTiers | null;
  rules: Partial<RankingRules> | null;
  programmes?: Record<string, string[]> | null; // data/programmes.json, flattened per university
}

const UNIS: University[] = ["NUS", "NTU", "SMU", "SIT", "SUTD", "SUSS"];
export const CHAT_MAX_MESSAGE = 1000; // same as MAX_MESSAGE in backend/scholaria/chat.py

const BLANK: StudentProfile = {
  university: null,
  programme: null,
  study_year: null,
  citizenship: null,
  enrolment_status: null,
  monthly_household_income_sgd: null,
  household_size: null,
  first_degree: null,
  housing_type: null,
  race: null,
};

const START = ["Find financial assistance for me", "What bursaries can I apply for?", "What documents do I need?"];
const AFTER = ["Explain why I qualify", "What documents do I need?", "Show me bursaries"];
const BASIS: Record<string, string> = { per_year: " a year", per_month: " a month", per_semester: " a semester", one_off: " once" };
const DETAIL = ["tell me more", "tell me about", "know more", "more about", "information about", "details about", "explain", "what about", "how about", "what is", "who is"];
const KIND: Record<string, string> = { scholarship: "Scholarship", bursary: "Bursary", grant: "Grant" };

/** Plain facts about one award, from the fields our records actually have. */
export function awardFacts(a: AwardRecord): string[] {
  let who: string = a.institution;
  if (who === "ANY") who = a.institutions?.join(", ") || "all autonomous universities";
  const facts = [`• ${KIND[a.type] ?? "Award"} for ${who} students${a.provider ? `, from ${a.provider}` : ""}`];
  const amt = a.amount;
  if (amt?.value != null)
    facts.push(`• Amount: S$${Math.round(amt.value).toLocaleString("en-SG")}${BASIS[amt.basis ?? ""] ?? ""}`);
  else if (amt?.basis === "tuition_based") facts.push("• Amount: covers tuition fees");
  else facts.push("• Amount: not published");
  const dl = a.application_deadline;
  facts.push(dl ? `• Deadline: ${dl}${dl < TODAY ? " (closed)" : ""}` : "• Deadline: not published, check the official page");
  if (a.bond_years) facts.push(`• Bond: ${a.bond_years} years`);
  if (a.merit_requirements?.length) facts.push(`• Selected on merit: ${a.merit_requirements.join("; ")}`);
  return facts;
}

function scheme(a: AwardRecord, r?: { status: ChatScheme["status"]; reasons: string[]; missing: string[] }): ChatScheme {
  return {
    id: a.id,
    name: a.name,
    status: r?.status ?? "does_not_meet",
    reasons: r?.reasons ?? [],
    missing: r?.missing ?? [],
    required_documents: a.required_documents ?? [],
    source_url: a.source_url ?? null,
    application_url: a.application_url ?? null,
    institution: a.institution ?? null,
    institutions: a.institutions ?? [],
  };
}

/** Clusters for a programme name: null = no rules for this university, [] = not recognised.
 *  Same as find_programme_clusters in backend/scholaria/chat.py. */
export function findProgrammeClusters(university: string, programme: string, clusters: ProgrammeClusters | null): string[] | null {
  const rules = clusters?.universities?.[university.toUpperCase()];
  if (rules == null) return null;
  const p = programme.trim().toLowerCase();
  for (const rule of rules) for (const k of rule.keywords ?? []) if (p.includes(k.toLowerCase())) return rule.clusters ?? [];
  return [];
}

const STOP = new Set(["and", "of", "the", "in", "with", "for", "a", "an", "bsc", "beng", "ba", "hons", "degree", "programme", "program"]);
const MAX_CHOICES = 6;
const norm = (s: string) => (s.toLowerCase().replace(/&/g, " and ").match(/[a-z0-9]+/g) ?? []).join(" ");

/** Match what the student typed to the university's programme names (data/programmes.json).
 *  Case and punctuation don't matter; a short name such as "Software Engineering" finds
 *  "Information and Communications Technology (Software Engineering)".
 *  Same as resolve_programme in backend/scholaria/chat.py. */
export function resolveProgramme(
  university: string,
  text: string,
  programmes: Record<string, string[]> | null | undefined,
): { kind: "one" | "many" | "none"; names: string[] } {
  const names = programmes?.[university.toUpperCase()] ?? [];
  const q = norm(text);
  if (!names.length || !q) return { kind: "none", names: [] };
  const exact = names.find((n) => norm(n) === q);
  if (exact) return { kind: "one", names: [exact] };
  const qWords = q.split(" ").filter((w) => !STOP.has(w));
  const found = names.filter((n) => {
    const nn = norm(n);
    const nWords = new Set(nn.split(" "));
    return ` ${nn} `.includes(` ${q} `) || ` ${q} `.includes(` ${nn} `) || (qWords.length > 0 && qWords.every((w) => nWords.has(w)));
  });
  if (found.length === 1) return { kind: "one", names: found };
  return found.length ? { kind: "many", names: found } : { kind: "none", names: [] };
}

/** S$ with 2 decimals, like Python's f"{x:,.2f}". */
const money2 = (x: number) => x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function topFive(profile: StudentProfile, d: ChatData) {
  const res = mockMatch(profile, d.awards, d.clusters, d.tiers, d.rules);
  // res.awards has this student's amounts (HECB/HEB tier), same as the backend's chat.
  const byId = new Map([...d.awards.map((a) => [a.id, a] as const), ...Object.entries(res.awards)]);
  const schemes = res.results
    .slice(0, 5)
    .flatMap((r) => (byId.has(r.award_id) ? [scheme(byId.get(r.award_id)!, r)] : []));
  return { schemes, pci: res.pci_monthly_sgd };
}

const words = (s: string, re: RegExp) => s.match(re) ?? [];

export function chatReply(rawMessage: string, given: StudentProfile | null, d: ChatData): ChatResponse {
  const original = rawMessage.trim().slice(0, CHAT_MAX_MESSAGE);
  const message = original.toLowerCase();
  let profile: StudentProfile = given ? sanitiseProfile(given) : { ...BLANK };
  const reply = (text: string, extra: Partial<ChatResponse> = {}): ChatResponse => ({
    reply: text,
    profile,
    schemes: [],
    pci_monthly_sgd: null,
    suggestions: [],
    ...extra,
  });

  // A question about one award ("tell me about the NUS Merit Scholarship") doesn't change
  // the student's details, even if the award's name mentions a university.
  const isDetail = DETAIL.some((k) => message.includes(k));

  // 1. University
  const msgWords = new Set(words(message, /\b[a-z]+\b/g));
  const uni = UNIS.find((u) => msgWords.has(u.toLowerCase())) ?? null;
  if (uni && !isDetail) profile = { ...profile, university: uni };

  // 2. Programme
  const patterns = [
    /\bstudying\s+(?!at\b)(?:in\s+)?(.+)$/i,
    /\benrolled in\s+(.+)$/i,
    /\btaking\s+(.+)$/i,
    /\bprogramme\s+(?:is\s+)?(.+)$/i,
    /\bprogram\s+(?:is\s+)?(.+)$/i,
    /\bcourse\s+(?:is\s+)?(.+)$/i,
  ];
  const strip = (s: string) => s.trim().replace(/^[ .,!?]+|[ .,!?]+$/g, "");
  let programme: string | null = null;
  for (const re of patterns) {
    const m = original.match(re);
    if (m) {
      programme = strip(m[1]);
      break;
    }
  }
  // Waiting for a programme and the student just typed its name.
  const topicWords = ["hello", "hi", "hey", "bursary", "bursaries", "scholarship", "scholarships", "grant", "grants", "scheme", "schemes", "financial", "documents"];
  if (
    !programme &&
    profile.university &&
    !uni &&
    !profile.programme &&
    profile.monthly_household_income_sgd != null &&
    profile.household_size != null &&
    !/^\s*\$?\s*\d[\d,]*(?:\.\d+)?\s*(?:sgd)?\s*$/i.test(original) &&
    !topicWords.some((w) => message.includes(w)) &&
    !/^(what|how|why|can|do) /.test(message)
  )
    programme = strip(original);
  if (programme && !isDetail) {
    programme = programme.trim();
    // Reject answers that are too short to be a meaningful programme name
    if (programme.length < 3)
      return reply("That doesn't look like a complete programme name. Please enter your full programme name.");
    // Match it to the university's programme list (short or partial names are fine)
    const found = profile.university ? resolveProgramme(profile.university, programme, d.programmes) : { kind: "none", names: [] };
    if (found.kind === "many") {
      const more =
        found.names.length > MAX_CHOICES ? ` Here are the first ${MAX_CHOICES}; type more of the name to narrow it down.` : "";
      return reply(`A few ${profile.university} programmes match '${programme}'. Which one do you mean?${more}`, {
        suggestions: found.names.slice(0, MAX_CHOICES).map((n) => `I'm taking ${n}`),
      });
    }
    if (found.kind === "one") programme = found.names[0];
    // Not in the list: validate against the university's programme-cluster rules (only where it has some)
    else if (profile.university) {
      const clusters = findProgrammeClusters(profile.university, programme, d.clusters);
      if (clusters !== null && clusters.length === 0)
        return reply(
          `I couldn't recognise '${programme}' as a programme under ${profile.university}. Please enter your full programme name.`,
        );
    }
    profile = { ...profile, programme: programme.slice(0, 200) };
  }

  // 3. Monthly household income: answers like 4000, $4,000 or 4000 SGD
  let income: number | null = null;
  if (profile.university && profile.monthly_household_income_sgd == null && !uni && !isDetail) {
    const m = original.match(/^\s*\$?\s*(\d[\d,]*(?:\.\d+)?)\s*(?:sgd)?\s*$/i);
    if (m) {
      income = parseFloat(m[1].replace(/,/g, ""));
      if (income >= 0) profile = { ...profile, monthly_household_income_sgd: income };
    }
  }

  // 4. Household size
  let householdSize: number | null = null;
  if (
    profile.university &&
    profile.monthly_household_income_sgd != null &&
    profile.household_size == null &&
    income === null &&
    !uni &&
    !isDetail
  ) {
    const m = original.match(/^\s*(\d+)\s*$/);
    if (m) {
      householdSize = parseInt(m[1], 10);
      if (householdSize > 0) profile = { ...profile, household_size: householdSize };
    }
  }

  // 5. Greeting
  if (message.split(/\s+/).some((w) => ["hello", "hi", "hey", "start"].includes(w)))
    return reply(
      "Hello! I'm Scholaria, your financial assistance assistant. I can help you discover suitable scholarships, bursaries and grants.",
      { suggestions: START },
    );

  // 6. Explain why the student matches
  const explainPhrases = ["explain why i qualify", "why do i qualify", "why am i eligible", "explain my results", "why was i matched"];
  if (explainPhrases.some((p) => message.includes(p))) {
    const { schemes, pci } = topFive(profile, d);
    if (!schemes.length)
      return reply("I couldn't find matching schemes based on your current profile. You may want to review your profile details.");
    const lines: string[] = [];
    for (const s of schemes) {
      lines.push(`**${s.name}**`);
      if (s.institution === profile.university || (profile.university && s.institutions.includes(profile.university)))
        lines.push(
          `- This scholarship is applicable to you because you are studying at ${profile.university}, which is an eligible university for this scholarship.`,
        );
      else if (s.institution === "ANY")
        lines.push(`- This scholarship is open to students from all autonomous universities, including ${profile.university}.`);
      for (const r of s.reasons) lines.push(`- ${r}`);
    }
    return reply(`Here's a breakdown of why each scheme matched your profile:\n\n${lines.join("\n\n")}`, {
      schemes,
      pci_monthly_sgd: pci,
      suggestions: AFTER,
    });
  }

  // 7. One award by name
  if (isDetail) {
    const ignored = new Set(["the", "a", "an", "about", "more", "me", "please", "can", "could", "tell", "know", "information", "details", "explain", "what", "is", "are", "scholarship", "scholarships", "bursary", "bursaries", "grant", "grants", "scheme", "schemes"]);
    const mine = new Set(words(message, /[a-z0-9]+/g).filter((w) => !ignored.has(w)));
    let best: AwardRecord | null = null;
    let bestScore = 0;
    for (const a of d.awards) {
      const theirs = new Set(words(a.name.toLowerCase(), /[a-z0-9]+/g).filter((w) => !ignored.has(w)));
      if (!theirs.size) continue;
      let hit = 0;
      for (const w of theirs) if (mine.has(w)) hit++;
      const score = hit / theirs.size;
      if (score > bestScore) {
        bestScore = score;
        best = a;
      }
    }
    if (best && bestScore >= 0.6) {
      // Check just this award against what the chat knows so far.
      const pci = computePci(profile);
      const r = evaluate(best, profile, pci, d.clusters, d.tiers, studentTier(profile, pci, d.tiers), mergeRules(d.rules)).result;
      return reply(
        `Here's what we have on ${best.name}:\n\n${awardFacts(best).join("\n")}\n\nOpen the award page for who can apply and how to apply.`,
        { schemes: [scheme(best, r)], suggestions: ["What documents do I need?", "Show me other scholarships", "Find bursaries for me"] },
      );
    }
    return reply("I couldn't identify that specific scheme in our database. Could you provide its name?", {
      suggestions: ["Show me available scholarships", "Show me available bursaries"],
    });
  }

  // 8. Profile details given: ask for what's missing, then match
  if (uni || programme || income !== null || householdSize !== null) {
    if (!profile.university)
      return reply("Which university are you studying at?", { suggestions: UNIS.map((u) => `I'm studying at ${u}`) });
    if (profile.monthly_household_income_sgd == null)
      return reply(`Great! You're studying at ${profile.university}. What is your total monthly household income in SGD?`);
    if (profile.household_size == null) return reply("How many people are there in your household, including yourself?");
    if (!profile.programme) {
      const pci = profile.monthly_household_income_sgd / profile.household_size;
      return reply(
        `Thanks! Your monthly household income is S$${money2(profile.monthly_household_income_sgd)} and your household size is ${profile.household_size}. Your monthly household per capita income (PCI) is S$${money2(pci)}. What programme are you enrolled in?`,
      );
    }
    const { schemes, pci } = topFive(profile, d);
    return reply(`I found ${schemes.length} relevant schemes based on your current profile. Here are your results.`, {
      schemes,
      pci_monthly_sgd: pci,
      suggestions: AFTER,
    });
  }

  // 9. Financial assistance question
  const money = ["financial assistance", "financial aid", "bursary", "bursaries", "scholarship", "scholarships", "grant", "grants", "scheme", "schemes"];
  if (money.some((k) => message.includes(k))) {
    if (!profile.university)
      return reply("I'd be happy to help! First, which university are you studying at?", {
        suggestions: UNIS.map((u) => `I'm studying at ${u}`),
      });
    const { schemes, pci } = topFive(profile, d);
    return reply(`I found ${schemes.length} relevant schemes based on your current profile. Here are your results.`, {
      schemes,
      pci_monthly_sgd: pci,
      suggestions: AFTER,
    });
  }

  // 10. Documents question
  const documentWords = ["what documents", "which documents", "documents do i need", "required documents", "what do i need to submit"];
  if (documentWords.some((k) => message.includes(k))) {
    if (!profile.university)
      return reply("Which university are you studying at?", { suggestions: UNIS.map((u) => `I'm studying at ${u}`) });
    if (profile.monthly_household_income_sgd == null) return reply("What is your total monthly household income in SGD?");
    if (profile.household_size == null) return reply("How many people are there in your household, including yourself?");
    if (!profile.programme) return reply("What programme are you enrolled in?");
    const { schemes, pci } = topFive(profile, d);
    if (!schemes.length) return reply("I couldn't find matching schemes for your current profile.", { pci_monthly_sgd: pci });
    const blocks = schemes.map((s) => {
      const docs = s.required_documents.length
        ? s.required_documents.map((doc) => `  • ${doc}`).join("\n")
        : "  • Documents not specified. Please check the official page.";
      return `**${s.name}**\n${docs}`;
    });
    return reply(`Here are the required documents for your matched schemes:\n\n${blocks.join("\n\n")}`, {
      schemes,
      pci_monthly_sgd: pci,
      suggestions: AFTER,
    });
  }

  // 11. Fallback
  return reply("I can help you find scholarships, bursaries and grants. Try asking me about financial assistance or available schemes.", {
    suggestions: START,
  });
}
