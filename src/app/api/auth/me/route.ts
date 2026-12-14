import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";

export async function GET() {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;
  return NextResponse.json({ user: auth.user });
}
