// Client-side calls. Today they hit the Next.js mock routes in app/api.
// When the FastAPI backend is ready, set NEXT_PUBLIC_API_URL (e.g. http://localhost:8000)
// and make sure it serves the same paths and response shapes (see lib/types.ts).
import type { AwardRecord, ChatResponse, FormOptions, MatchResponse, StudentProfile } from "./types";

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
