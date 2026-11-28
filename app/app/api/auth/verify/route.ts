import { NextResponse, type NextRequest } from "next/server";
import {
  consumeChallenge,
  createSessionToken,
  isAllowedOrigin,
  sessionCookieOptions,
  verifySignature,
} from "@/lib/auth/server";
import { SESSION_COOKIE } from "@/lib/auth/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: "Sign-in was started from an unexpected origin." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const challenge = consumeChallenge(body?.message);
  if (!challenge) {
    return NextResponse.json(
      { error: "This sign-in request expired. Please sign the message again." },
      { status: 400 },
    );
  }

  if (!verifySignature(challenge.address, challenge.message, body?.signature)) {
    return NextResponse.json(
      { error: "The server couldn't verify that signature. Try signing the message again." },
      { status: 401 },
    );
  }

  // Only now does the backend create an authenticated session.
  const response = NextResponse.json(
    { authenticated: true, address: challenge.address },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(SESSION_COOKIE, createSessionToken(challenge.address), sessionCookieOptions());
  return response;
}
