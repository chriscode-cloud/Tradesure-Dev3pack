import { z } from "zod";
import { env } from "../config/env.js";
import { generateGeminiJson } from "../services/gemini.js";
import { isValidSolanaAddress } from "../services/solana.js";
import type { DealAgreementOutput } from "../types/index.js";

const dealOutputSchema = z.object({
  trade_title: z.string().nullable(),
  buyer_wallet: z.string().nullable(),
  seller_wallet: z.string().nullable(),
  description: z.string(),
  amount: z.number().nullable(),
  token_mint: z.string().nullable(),
  delivery_deadline: z.string().nullable(),
  delivery_requirements: z.string().nullable(),
  acceptance_conditions: z.string().nullable(),
  missing_information: z.array(z.string()),
});

const DEAL_SYSTEM_PROMPT = `You are the TradeSure Deal Agent.
Convert a natural-language trade description into a strict JSON agreement object.

Rules:
1. Return ONLY valid JSON matching the exact schema below.
2. NEVER invent, guess, or fabricate missing details (especially wallet addresses, amounts, token mints, or deadlines).
3. If a field is not explicitly present in the user's text, set it to null and list the missing item in "missing_information".
4. Keep "description" concise and faithful to the user input.
5. For "delivery_deadline", convert explicit dates/times to ISO 8601 UTC string if unambiguous, otherwise null.
6. If the user mentions "USDC" without a mint address, set token_mint to "${env.USDC_MINT}".

Required JSON schema:
{
  "trade_title": string | null,
  "buyer_wallet": string | null,
  "seller_wallet": string | null,
  "description": string,
  "amount": number | null,
  "token_mint": string | null,
  "delivery_deadline": string | null,
  "delivery_requirements": string | null,
  "acceptance_conditions": string | null,
  "missing_information": string[]
}`;

export async function runDealAgent(params: {
  prompt: string;
  buyer_wallet?: string;
  seller_wallet?: string;
}): Promise<DealAgreementOutput> {
  const userContext = [
    `Trade description:\n${params.prompt.trim()}`,
    params.buyer_wallet ? `Provided buyer_wallet: ${params.buyer_wallet}` : "",
    params.seller_wallet ? `Provided seller_wallet: ${params.seller_wallet}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const raw = await generateGeminiJson<unknown>(DEAL_SYSTEM_PROMPT, userContext);
  const parsed = dealOutputSchema.parse(raw);

  const buyerWallet =
    parsed.buyer_wallet && isValidSolanaAddress(parsed.buyer_wallet)
      ? parsed.buyer_wallet
      : params.buyer_wallet && isValidSolanaAddress(params.buyer_wallet)
        ? params.buyer_wallet
        : null;

  const sellerWallet =
    parsed.seller_wallet && isValidSolanaAddress(parsed.seller_wallet)
      ? parsed.seller_wallet
      : params.seller_wallet && isValidSolanaAddress(params.seller_wallet)
        ? params.seller_wallet
        : null;

  const missing = new Set<string>(parsed.missing_information);
  if (!parsed.trade_title) missing.add("trade_title");
  if (!buyerWallet) missing.add("buyer_wallet");
  if (!sellerWallet) missing.add("seller_wallet");
  if (parsed.amount === null || parsed.amount <= 0) missing.add("amount");
  if (!parsed.token_mint) missing.add("token_mint");
  if (!parsed.delivery_deadline) missing.add("delivery_deadline");
  if (!parsed.delivery_requirements) missing.add("delivery_requirements");
  if (!parsed.acceptance_conditions) missing.add("acceptance_conditions");

  const missingList = Array.from(missing);

  return {
    trade_title: parsed.trade_title,
    buyer_wallet: buyerWallet,
    seller_wallet: sellerWallet,
    description: parsed.description || params.prompt.trim(),
    amount: parsed.amount !== null && parsed.amount > 0 ? parsed.amount : null,
    token_mint: parsed.token_mint,
    delivery_deadline: parsed.delivery_deadline,
    delivery_requirements: parsed.delivery_requirements,
    acceptance_conditions: parsed.acceptance_conditions,
    missing_information: missingList,
    is_complete: missingList.length === 0,
    requires_user_confirmation: true,
  };
}
