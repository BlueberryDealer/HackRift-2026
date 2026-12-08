// Client-side calls. Today they hit the Next.js mock routes in app/api.
// When the FastAPI backend is ready, set NEXT_PUBLIC_API_URL (e.g. http://localhost:8000)
// and make sure it serves the same paths and response shapes (see lib/types.ts).
import type { StackPick } from "./stacking";
import type { AwardRecord, ChatResponse, CoachPlan, FormOptions, MatchResponse, StudentProfile } from "./types";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.json() as Promise<T>;
}

export const api = {
  /** ai=false: the rules-only ranking (fast). ai=true: plus the Claude rerank and reasons (slower). */
  match: (profile: StudentProfile, opts: { ai?: boolean } = {}) =>
    fetch(`${BASE}/api/match?ai=${opts.ai ? 1 : 0}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profile),
    }).then(json<MatchResponse>),
  award: (id: string) => fetch(`${BASE}/api/awards/${encodeURIComponent(id)}`).then(json<AwardRecord>),
  options: () => fetch(`${BASE}/api/options`).then(json<FormOptions>),

  chat: (message: string, profile: StudentProfile | null) =>
    fetch(`${BASE}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, profile }),
    }).then(json<ChatResponse>),

};

// The profile holds household income, so it lives in sessionStorage (this tab only),
// never in the URL.
const KEY = "scholaria.profile";
export const profileStore = {
  save(p: StudentProfile) {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(p));
    } catch {}
  },
  load(): StudentProfile | null {
    try {
      const raw = sessionStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as StudentProfile) : null;
    } catch {
      return null;
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(KEY);
    } catch {}
  },
};

// The Coach's plans for the student's top picks, so the award page can show them. Same tab-only
// storage as the profile; written by the results page once the AI step has run.
const COACH_KEY = "scholaria.coach";
export const coachStore = {
  save(plans: Record<string, CoachPlan>) {
    try {
      sessionStorage.setItem(COACH_KEY, JSON.stringify(plans));
    } catch {}
  },
  get(awardId: string): CoachPlan | null {
    try {
      const raw = sessionStorage.getItem(COACH_KEY);
      return raw ? ((JSON.parse(raw) as Record<string, CoachPlan>)[awardId] ?? null) : null;
    } catch {
      return null;
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(COACH_KEY);
    } catch {}
  },
};

// The student's top picks (both tabs), so the award page's Stacking Advisor can check them against
// the award being viewed. Tab-only storage, like the profile.
const PICKS_KEY = "scholaria.picks";
export const picksStore = {
  save(picks: StackPick[]) {
    try {
      sessionStorage.setItem(PICKS_KEY, JSON.stringify(picks));
    } catch {}
  },
  load(): StackPick[] {
    try {
      return JSON.parse(sessionStorage.getItem(PICKS_KEY) ?? "[]") as StackPick[];
    } catch {
      return [];
    }
  },
};
