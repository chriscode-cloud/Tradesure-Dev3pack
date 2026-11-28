import { NextResponse, type NextRequest } from "next/server";
import { isAllowedOrigin, issueChallenge, parseAddress } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: "Sign-in was started from an unexpected origin." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const address = parseAddress(body?.address);
  if (!address) {
    return NextResponse.json({ error: "That doesn't look like a Solana wallet address." }, { status: 400 });
  }

  return NextResponse.json(issueChallenge(address), {
    headers: { "Cache-Control": "no-store" },
  });
}
