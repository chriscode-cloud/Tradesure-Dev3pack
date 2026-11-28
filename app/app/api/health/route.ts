import { NextResponse } from "next/server";
import { CLUSTER, PROGRAM_ID } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Cheap liveness probe for hosting platforms; it does not touch Solana. */
export async function GET() {
  return NextResponse.json(
    { ok: true, cluster: CLUSTER, program: PROGRAM_ID },
    { headers: { "Cache-Control": "no-store" } },
  );
}
