import { NextResponse } from "next/server";
import { getAwards, getMoeTiers, getProgrammeClusters, getRankingRules } from "@/lib/awards";
import { chatReply } from "@/lib/chat";
import type { StudentProfile } from "@/lib/types";

// POST /api/chat { message, profile }
// With BACKEND_URL set, forwards to the FastAPI backend's rule-based chat. If it's unset or
// unreachable, answers with the same rules in the frontend (lib/chat.ts). Nothing is stored or logged.
const BACKEND_URL = process.env.BACKEND_URL?.replace(/\/$/, "");

export async function POST(req: Request) {
  let body: { message?: unknown; profile?: StudentProfile | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  if (typeof body.message !== "string" || !body.message.trim() || body.message.length > 1000)
    return NextResponse.json({ error: "message must be 1 to 1000 characters" }, { status: 400 });

  if (BACKEND_URL) {
    try {
      const res = await fetch(`${BACKEND_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: body.message, profile: body.profile ?? null }),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      if (res.ok) return NextResponse.json(await res.json());
      console.warn(`backend /api/chat returned ${res.status}; answering in the frontend`);
    } catch (e) {
      console.warn(`backend unreachable (${(e as Error).message}); answering in the frontend`);
    }
  }
  return NextResponse.json(
    chatReply(body.message, body.profile ?? null, {
      awards: getAwards(),
      clusters: getProgrammeClusters(),
      tiers: getMoeTiers(),
      rules: getRankingRules(),
    }),
  );
}
