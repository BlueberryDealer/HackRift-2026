import { NextResponse } from "next/server";
import { getAward } from "@/lib/awards";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const award = getAward(id);
  return award ? NextResponse.json(award) : NextResponse.json({ error: "not found" }, { status: 404 });
}
