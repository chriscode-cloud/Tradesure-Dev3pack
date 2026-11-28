import { NextResponse, type NextRequest } from "next/server";
import { verifySessionToken } from "@/lib/auth/server";
import { SESSION_COOKIE, type SessionResponse } from "@/lib/auth/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  const session = verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  const body: SessionResponse = {
    authenticated: Boolean(session),
    address: session?.address ?? null,
  };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
