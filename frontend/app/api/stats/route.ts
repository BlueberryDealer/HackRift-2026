import { NextResponse } from "next/server";
import { getStats } from "@/lib/awards";

// Award counts for the landing page (public/home.html fills its numbers from this).
export async function GET() {
  return NextResponse.json(getStats());
}
