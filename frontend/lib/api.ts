// Client-side calls to the Next.js routes in app/api (which use the FastAPI backend when BACKEND_URL is
// set, and fall back to the built-in rules when it isn't or can't be reached).
// Every call has a timeout and fails with an ApiError whose message is safe to show a student.
import { sanitiseProfile } from "./profile";
import type { StackPick } from "./stacking";
import type { AwardRecord, ChatResponse, CoachPlan, FormOptions, MatchResponse, StudentProfile } from "./types";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "";

/** How long each call may take. The AI match waits longer than the server's own 120 s limit, so the
 *  server's fallback answer (rules only) still reaches the page. */
export const TIMEOUTS_MS = { match: 30_000, matchAi: 130_000, chat: 20_000, award: 10_000, options: 10_000 } as const;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null, // null = no response (offline, timeout)
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** fetch + timeout + JSON, with student-friendly errors. */
async function request<T>(path: string, init: RequestInit & { timeoutMs: number }): Promise<T> {
  const { timeoutMs, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    const timedOut = e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new ApiError(
      timedOut ? "This is taking longer than usual. Please try again." : "Can't reach Scholaria right now. Check your connection and try again.",
    );
  }
  if (!res.ok) {
    throw new ApiError(
      res.status === 404 ? "We couldn't find that." : `Something went wrong on our side (error ${res.status}). Please try again.`,
      res.status,
    );
  }
  try {
    return (await res.json()) as T;
  } catch {
    throw new ApiError("We got an unexpected answer from the server. Please try again.", res.status);
  }
}

const post = (body: unknown) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const api = {
  /** ai=false: the rules-only ranking (fast). ai=true: plus the Claude explanations (slower). */
  match: (profile: StudentProfile, opts: { ai?: boolean } = {}) =>
    request<MatchResponse>(`/api/match?ai=${opts.ai ? 1 : 0}`, {
      ...post(sanitiseProfile(profile)),
      timeoutMs: opts.ai ? TIMEOUTS_MS.matchAi : TIMEOUTS_MS.match,
    }),
  award: (id: string) => request<AwardRecord>(`/api/awards/${encodeURIComponent(id)}`, { timeoutMs: TIMEOUTS_MS.award }),
  options: () => request<FormOptions>(`/api/options`, { timeoutMs: TIMEOUTS_MS.options }),
  chat: (message: string, profile: StudentProfile | null) =>
    request<ChatResponse>(`/api/chat`, {
      ...post({ message, profile: profile ? sanitiseProfile(profile) : null }),
      timeoutMs: TIMEOUTS_MS.chat,
    }).then(cleanChatResponse),
};

/** A chat answer with every field the chat page reads present and the right shape. */
export function cleanChatResponse(r: ChatResponse): ChatResponse {
  const schemes = (Array.isArray(r?.schemes) ? r.schemes : []).flatMap((x) =>
    isObj(x) && typeof x.id === "string" && typeof x.name === "string"
      ? [
          {
            ...x,
            status: x.status === "likely_meets" || x.status === "needs_info" ? x.status : "does_not_meet",
            reasons: strings(x.reasons),
            missing: strings(x.missing),
            required_documents: strings(x.required_documents),
            source_url: typeof x.source_url === "string" ? x.source_url : null,
            application_url: typeof x.application_url === "string" ? x.application_url : null,
          } as ChatResponse["schemes"][number],
        ]
      : [],
  );
  return {
    reply: typeof r?.reply === "string" ? r.reply : "Sorry, I didn't catch that. Try asking about bursaries or scholarships.",
    profile: isObj(r?.profile) ? sanitiseProfile(r.profile) : null,
    schemes,
    pci_monthly_sgd: typeof r?.pci_monthly_sgd === "number" ? r.pci_monthly_sgd : null,
    suggestions: strings(r?.suggestions),
  };
}

// ---------- tab-only storage ----------
// The profile holds household income, so it lives in sessionStorage (this tab only), never in the URL.
// Storage can be missing (private mode, disabled, server render) or hold anything (an old version, a
// hand edit), so every read is checked and every failure is silent: the page then acts as if empty.
function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null; // e.g. a SecurityError when storage is blocked
  }
}

function readJson(key: string): unknown {
  try {
    const raw = storage()?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    storage()?.setItem(key, JSON.stringify(value));
  } catch {} // full or blocked: the app still works for this page view
}

function remove(key: string): void {
  try {
    storage()?.removeItem(key);
  } catch {}
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

const KEY = "scholaria.profile";
export const profileStore = {
  save(p: StudentProfile) {
    writeJson(KEY, sanitiseProfile(p));
  },
  /** The saved answers, cleaned (lib/profile.ts), or null if there are none worth using. */
  load(): StudentProfile | null {
    const raw = readJson(KEY);
    return isObj(raw) ? sanitiseProfile(raw) : null;
  },
  clear() {
    remove(KEY);
  },
};

/** A Coach plan read back from storage, or null if it doesn't have the expected shape. */
export function toCoachPlan(v: unknown): CoachPlan | null {
  if (!isObj(v) || typeof v.next_step !== "string") return null;
  const documents = strings(v.documents);
  return { documents, essay_tips: strings(v.essay_tips), next_step: v.next_step };
}

// The Coach's plans for the student's top picks, so the award page can show them. Same tab-only
// storage as the profile; written by the results page once the AI step has run.
const COACH_KEY = "scholaria.coach";
export const coachStore = {
  save(plans: Record<string, CoachPlan>) {
    writeJson(COACH_KEY, plans);
  },
  get(awardId: string): CoachPlan | null {
    const all = readJson(COACH_KEY);
    return isObj(all) ? toCoachPlan(all[awardId]) : null;
  },
  clear() {
    remove(COACH_KEY);
  },
};

// The student's top picks (both tabs), so the award page's Stacking Advisor can check them against
// the award being viewed. Tab-only storage, like the profile.
const PICKS_KEY = "scholaria.picks";
export const picksStore = {
  save(picks: StackPick[]) {
    writeJson(PICKS_KEY, picks);
  },
  load(): StackPick[] {
    const raw = readJson(PICKS_KEY);
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((p): StackPick[] => {
      if (!isObj(p) || typeof p.id !== "string" || typeof p.name !== "string") return [];
      const st = isObj(p.stacking) ? p.stacking : null;
      return [
        {
          id: p.id,
          name: p.name,
          type: p.type === "scholarship" || p.type === "grant" ? p.type : "bursary",
          stacking: st
            ? {
                allowed_with_other_awards: typeof st.allowed_with_other_awards === "boolean" ? st.allowed_with_other_awards : null,
                note: typeof st.note === "string" ? st.note : null,
              }
            : null,
        },
      ];
    });
  },
};
