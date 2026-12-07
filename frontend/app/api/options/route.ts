import { NextResponse } from "next/server";
import { getFormOptions } from "@/lib/awards";

export async function GET() {
  return NextResponse.json(getFormOptions());
}
