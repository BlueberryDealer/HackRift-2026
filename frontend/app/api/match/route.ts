import { NextResponse } from "next/server";
import { getAwards } from "@/lib/awards";
import { mockMatch } from "@/lib/mockMatch";
import type { StudentProfile } from "@/lib/types";

// Mock of the backend's POST /match. Nothing is stored or logged.
export async function POST(req: Request) {
  let profile: StudentProfile;
  try {
    profile = (await req.json()) as StudentProfile;
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  return NextResponse.json(mockMatch(profile, getAwards()));
}
