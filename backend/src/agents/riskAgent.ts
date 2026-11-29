import { z } from "zod";
import { env } from "../config/env.js";
import { generateGeminiJson } from "../services/gemini.js";
import { isValidSolanaAddress } from "../services/solana.js";
import type { RiskAssessmentOutput, RiskIssue, RiskLevel } from "../types/index.js";

export interface RiskInput {
  trade_title?: string | null;
  buyer_wallet?: string | null;
  seller_wallet?: string | null;
  description?: string | null;
  amount?: number | null;
  token_mint?: string | null;
  delivery_deadline?: string | null;
  delivery_requirements?: string | null;
  acceptance_conditions?: string | null;
}

const geminiRiskSchema = z.object({
  contextual_issues: z.array(
    z.object({
      code: z.string(),
      severity: z.enum(["LOW", "MEDIUM", "HIGH"]),
      field: z.string(),
      message: z.string(),
    }),
  ),
  explanation: z.string(),
  recommended_actions: z.array(z.string()),
});

const DISCLAIMER =
  "This risk score reflects deterministic validation rules and contextual AI review of the agreement text. It is not a statistically verified fraud probability.";

const VAGUE_WORDS = /\b(good|nice|asap|soon|whenever|something|stuff|etc|tbd|maybe)\b/i;

export function runDeterministicRiskChecks(input: RiskInput): {
  issues: RiskIssue[];
  score: number;
} {
  const issues: RiskIssue[] = [];
  let score = 0;

  const addIssue = (
    code: string,
    severity: RiskLevel,
    field: string,
    message: string,
    weight: number,
  ) => {
    issues.push({ code, severity, field, message, source: "deterministic" });
    score += weight;
  };

  if (!input.buyer_wallet?.trim()) {
    addIssue("MISSING_BUYER", "HIGH", "buyer_wallet", "Buyer wallet address is missing.", 25);
  } else if (!isValidSolanaAddress(input.buyer_wallet)) {
    addIssue("INVALID_BUYER_WALLET", "HIGH", "buyer_wallet", "Buyer wallet is not a valid Solana public key.", 30);
  }

  if (!input.seller_wallet?.trim()) {
    addIssue("MISSING_SELLER", "HIGH", "seller_wallet", "Seller wallet address is missing.", 25);
  } else if (!isValidSolanaAddress(input.seller_wallet)) {
    addIssue("INVALID_SELLER_WALLET", "HIGH", "seller_wallet", "Seller wallet is not a valid Solana public key.", 30);
  }

  if (
    input.buyer_wallet &&
    input.seller_wallet &&
    input.buyer_wallet.trim() === input.seller_wallet.trim()
  ) {
    addIssue("SAME_PARTY_WALLET", "HIGH", "seller_wallet", "Buyer and seller cannot use the same wallet address.", 40);
  }

  if (input.amount === undefined || input.amount === null || Number.isNaN(input.amount)) {
    addIssue("MISSING_AMOUNT", "HIGH", "amount", "Trade amount is missing.", 25);
  } else if (input.amount <= 0) {
    addIssue("INVALID_AMOUNT", "HIGH", "amount", "Trade amount must be greater than zero.", 30);
  }

  if (!input.token_mint?.trim()) {
    addIssue("MISSING_TOKEN_MINT", "HIGH", "token_mint", "Token mint address is missing.", 20);
  } else if (!isValidSolanaAddress(input.token_mint)) {
    addIssue("INVALID_TOKEN_MINT", "HIGH", "token_mint", "Token mint is not a valid Solana public key.", 25);
  } else if (!env.supportedMints.has(input.token_mint.trim())) {
    addIssue(
      "UNSUPPORTED_TOKEN_MINT",
      "MEDIUM",
      "token_mint",
      `Token mint ${input.token_mint} is not in the configured supported mints list.`,
      15,
    );
  }

  if (!input.delivery_deadline?.trim()) {
    addIssue("MISSING_DEADLINE", "HIGH", "delivery_deadline", "Delivery deadline is missing.", 20);
  } else {
    const deadlineMs = Date.parse(input.delivery_deadline);
    if (Number.isNaN(deadlineMs)) {
      addIssue("INVALID_DEADLINE", "HIGH", "delivery_deadline", "Delivery deadline is not a valid ISO timestamp.", 20);
    } else if (deadlineMs <= Date.now()) {
      addIssue("PAST_DEADLINE", "HIGH", "delivery_deadline", "Delivery deadline is already in the past.", 25);
    }
  }

  if (!input.delivery_requirements?.trim() || input.delivery_requirements.trim().length < 15) {
    addIssue(
      "VAGUE_DELIVERY_REQUIREMENTS",
      "MEDIUM",
      "delivery_requirements",
      "Delivery requirements are missing or too brief to verify objectively.",
      15,
    );
  } else if (VAGUE_WORDS.test(input.delivery_requirements)) {
    addIssue(
      "AMBIGUOUS_DELIVERY_LANGUAGE",
      "LOW",
      "delivery_requirements",
      "Delivery requirements contain subjective or ambiguous terms.",
      8,
    );
  }

  if (!input.acceptance_conditions?.trim() || input.acceptance_conditions.trim().length < 15) {
    addIssue(
      "VAGUE_ACCEPTANCE_CONDITIONS",
      "MEDIUM",
      "acceptance_conditions",
      "Acceptance conditions are missing or lack clear sign-off criteria.",
      15,
    );
  }

  if (!input.trade_title?.trim() || input.trade_title.trim().length > 64) {
    addIssue(
      "INVALID_TITLE_LENGTH",
      "LOW",
      "trade_title",
      "Trade title must be 1–64 characters to fit on-chain Trade account limits.",
      5,
    );
  }

  return { issues, score: Math.min(100, score) };
}

function scoreToLevel(score: number): RiskLevel {
  if (score >= 60) return "HIGH";
  if (score >= 25) return "MEDIUM";
  return "LOW";
}

export async function runRiskAgent(input: RiskInput): Promise<RiskAssessmentOutput> {
  const deterministic = runDeterministicRiskChecks(input);
  let issues = [...deterministic.issues];
  let score = deterministic.score;
  let aiUsed = false;
  let explanation =
    issues.length === 0
      ? "All deterministic checks passed with no structural issues found."
      : `Found ${issues.length} deterministic validation issue(s) in the trade agreement.`;
  const recommendations = new Set<string>(
    issues.map((i) => `Resolve ${i.field}: ${i.message}`),
  );

  if (env.isGeminiConfigured) {
    try {
      const aiRaw = await generateGeminiJson<unknown>(
        `You are the TradeSure Risk Agent. Perform contextual risk analysis on a trade agreement.
Check for vague deliverables, mismatched amounts/descriptions, unrealistic timelines, or dispute triggers.
Do NOT claim a statistical fraud probability.
Return valid JSON:
{
  "contextual_issues": [{ "code": string, "severity": "LOW"|"MEDIUM"|"HIGH", "field": string, "message": string }],
  "explanation": string,
  "recommended_actions": string[]
}`,
        JSON.stringify({ agreement: input, deterministic_issues: deterministic.issues }),
      );
      const ai = geminiRiskSchema.parse(aiRaw);
      aiUsed = true;
      for (const ci of ai.contextual_issues) {
        issues.push({ ...ci, source: "ai" });
        score += ci.severity === "HIGH" ? 15 : ci.severity === "MEDIUM" ? 8 : 3;
      }
      if (ai.explanation) explanation = ai.explanation;
      for (const act of ai.recommended_actions) recommendations.add(act);
    } catch {
      recommendations.add(
        "Contextual AI analysis could not run; review deterministic findings manually.",
      );
    }
  } else {
    recommendations.add(
      "Configure GEMINI_API_KEY to enable contextual AI risk analysis alongside deterministic checks.",
    );
  }

  score = Math.min(100, score);
  const risk_level = scoreToLevel(score);

  return {
    risk_score: score,
    risk_level,
    identified_issues: issues,
    explanation,
    recommended_actions: Array.from(recommendations),
    disclaimer: DISCLAIMER,
    ai_analysis_used: aiUsed,
  };
}
