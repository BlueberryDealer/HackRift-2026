import { NextResponse } from "next/server";
import { getAwards, getMoeTiers, getProgrammeClusters, getProgrammeGroups, getRankingRules } from "@/lib/awards";
import { forwardToBackend } from "@/lib/backend";
import { CHAT_MAX_MESSAGE, chatReply } from "@/lib/chat";
import { sanitiseProfile } from "@/lib/profile";
import type { ChatResponse } from "@/lib/types";

// POST /api/chat { message, profile }
// With BACKEND_URL set, forwards to the FastAPI backend's rule-based chat. If it's unset or fails,
// answers with the same rules in the frontend (lib/chat.ts). Nothing is stored or logged.
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const b = (body && typeof body === "object" ? body : {}) as { message?: unknown; profile?: unknown };
  if (typeof b.message !== "string" || !b.message.trim() || b.message.length > CHAT_MAX_MESSAGE)
    return NextResponse.json({ error: `message must be 1 to ${CHAT_MAX_MESSAGE} characters` }, { status: 400 });
  const profile = b.profile && typeof b.profile === "object" ? sanitiseProfile(b.profile) : null;

  const fromBackend = await forwardToBackend<ChatResponse>(
    "/api/chat",
    { message: b.message, profile },
    15_000,
    (j) => !!j && typeof j === "object" && typeof (j as ChatResponse).reply === "string",
  );
  if (fromBackend) return NextResponse.json(fromBackend);
  return NextResponse.json(
    chatReply(b.message, profile, {
      awards: getAwards(),
      clusters: getProgrammeClusters(),
      tiers: getMoeTiers(),
      rules: getRankingRules(),
      programmes: Object.fromEntries(
        Object.entries(getProgrammeGroups()).map(([u, groups]) => [u, groups.flatMap((g) => g.programmes)]),
      ),
    }),
  );
}
