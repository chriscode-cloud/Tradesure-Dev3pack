import { NextResponse, type NextRequest } from "next/server";
import { rateLimit } from "@/lib/auth/rateLimit";
import { issueChallenge, originError, parseAddress, requestOrigin } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const origin = requestOrigin(request);
  if (!origin) {
    return NextResponse.json({ error: originError(request) }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const address = parseAddress(body?.address);
  if (!address) {
    return NextResponse.json({ error: "That doesn't look like a Solana wallet address." }, { status: 400 });
  }

  const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
  const limit = rateLimit(`challenge:${client}`);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter), "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(issueChallenge(address, origin), {
    headers: { "Cache-Control": "no-store" },
  });
}
