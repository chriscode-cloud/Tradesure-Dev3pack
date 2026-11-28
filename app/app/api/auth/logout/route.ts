import { NextResponse, type NextRequest } from "next/server";
import { isAllowedOrigin, revokeSession, sessionCookieOptions, verifySessionToken } from "@/lib/auth/server";
import { SESSION_COOKIE } from "@/lib/auth/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: "Sign-out was started from an unexpected origin." }, { status: 403 });
  }

  const session = verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (session) revokeSession(session);

  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(SESSION_COOKIE, "", sessionCookieOptions(0));
  return response;
}
