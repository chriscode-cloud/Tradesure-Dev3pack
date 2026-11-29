/**
 * Backend API client for the TradeSure AI agents.
 * Calls the Express backend at NEXT_PUBLIC_BACKEND_URL.
 * Falls back gracefully to null on any error so the caller can use local parsing.
 */

import type { AgentContext, AgentResponse, Draft, Flag } from "./types";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:4000";

/** Shape returned by POST /api/agents/deal */
interface BackendDealResponse {
  agreement: {
    title: string;
    total_amount: number | null;
    currency: string;
    milestones: Array<{
      description: string;
      amount: number | null;
      deadline: string | null;
      percentage?: number | null;
    }>;
    buyer_wallet?: string | null;
    seller_wallet?: string | null;
    review_window_hours?: number | null;
    assumptions?: string[];
    flags?: Flag[];
    ambiguities?: string[];
  };
  model?: string;
}

function mapBackendToDraft(
  res: BackendDealResponse,
  text: string
): AgentResponse {
  const ag = res.agreement;

  // Extract a potential buyer wallet from text (base58, 32-44 chars)
  const walletMatch = text.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/);
  const suggestedWallet = walletMatch ? walletMatch[0] : null;

  const draft: Draft = {
    title: ag.title || "Untitled deal",
    currency: ag.currency || "USDC",
    total_amount: ag.total_amount ?? null,
    milestones: (ag.milestones || []).map((m) => ({
      description: m.description,
      amount: m.amount ?? null,
      deadline: m.deadline ?? null,
    })),
    review_window_hours: ag.review_window_hours ?? 24,
    buyer_wallet: null, // never pre-fill from agent
    flags: ag.flags ?? [],
    assumptions: ag.assumptions ?? [],
  };

  return {
    draft,
    suggested_buyer_wallet: ag.buyer_wallet ?? suggestedWallet,
    source: "gemini-backend",
  };
}

/**
 * Calls the backend Deal Agent.
 * Returns null if the backend is unreachable or returns an error,
 * so the caller can fall back to local parsing.
 */
export async function draftWithBackend(
  text: string,
  ctx: AgentContext
): Promise<AgentResponse | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/agents/deal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        conversation_text: text,
        context: {
          timezone: ctx.timeZone,
          current_time: new Date(ctx.nowMs).toISOString(),
        },
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) return null;
    const data: BackendDealResponse = await res.json();
    return mapBackendToDraft(data, text);
  } catch {
    // Backend offline or timeout — caller falls back to local
    return null;
  }
}
