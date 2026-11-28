import { NextResponse, type NextRequest } from "next/server";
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

  return NextResponse.json(issueChallenge(address, origin), {
    headers: { "Cache-Control": "no-store" },
  });
}
