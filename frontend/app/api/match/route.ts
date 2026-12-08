import { NextResponse } from "next/server";
import { getAwards, getMoeTiers, getProgrammeClusters, getRankingRules } from "@/lib/awards";
import { mockMatch } from "@/lib/mockMatch";
import type { StudentProfile } from "@/lib/types";

// POST /api/match?ai=0|1
// With BACKEND_URL set (e.g. http://localhost:8000), forwards to the FastAPI backend: rules engine,
// then (ai=1) the Claude rerank with a reason per pick. If BACKEND_URL is unset or the backend
// can't be reached, falls back to the in-frontend mock matcher (same rules, no AI).
// Nothing is stored or logged.
const BACKEND_URL = process.env.BACKEND_URL?.replace(/\/$/, "");

export async function POST(req: Request) {
  let profile: StudentProfile;
  try {
    profile = (await req.json()) as StudentProfile;
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const ai = new URL(req.url).searchParams.get("ai") === "1";
  if (BACKEND_URL) {
    try {
      const res = await fetch(`${BACKEND_URL}/api/match?ai=${ai ? "true" : "false"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
        cache: "no-store",
        signal: AbortSignal.timeout(ai ? 90_000 : 15_000),
      });
      if (res.ok) return NextResponse.json(await res.json());
      console.warn(`backend /api/match returned ${res.status}; using the mock matcher`);
    } catch (e) {
      console.warn(`backend unreachable (${(e as Error).message}); using the mock matcher`);
    }
  }
  return NextResponse.json(mockMatch(profile, getAwards(), getProgrammeClusters(), getMoeTiers(), getRankingRules()));
}
