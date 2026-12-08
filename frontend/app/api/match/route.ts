import { NextResponse } from "next/server";
import { getAwards, getMoeTiers, getProgrammeClusters, getRankingRules } from "@/lib/awards";
import { forwardToBackend } from "@/lib/backend";
import { mockMatch } from "@/lib/mockMatch";
import { sanitiseProfile } from "@/lib/profile";
import type { MatchResponse } from "@/lib/types";

// POST /api/match?ai=0|1
// With BACKEND_URL set (e.g. http://localhost:8000), forwards to the FastAPI backend: rules engine,
// then (ai=1) the Claude explanations. If BACKEND_URL is unset, or the backend is down, slow or
// answers with an error, falls back to the built-in matcher (same rules, no AI).
// The body is cleaned first (lib/profile.ts), so odd values can't crash either matcher.
// Nothing is stored or logged.
const AI_WAIT_MS = 120_000; // keep above the backend's worst case (2 x RERANK_TIMEOUT_S + Jev)
const RULES_WAIT_MS = 15_000;

export async function POST(req: Request) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const profile = sanitiseProfile(raw);
  const ai = new URL(req.url).searchParams.get("ai") === "1";
  const fromBackend = await forwardToBackend<MatchResponse>(
    `/api/match?ai=${ai ? "true" : "false"}`,
    profile,
    ai ? AI_WAIT_MS : RULES_WAIT_MS,
    (j) => !!j && typeof j === "object" && Array.isArray((j as MatchResponse).results) && !!(j as MatchResponse).awards,
  );
  if (fromBackend) return NextResponse.json(fromBackend);
  return NextResponse.json(mockMatch(profile, getAwards(), getProgrammeClusters(), getMoeTiers(), getRankingRules()));
}
