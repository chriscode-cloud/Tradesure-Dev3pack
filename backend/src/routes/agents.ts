import { Router } from "express";
import { z } from "zod";
import { runDealAgent } from "../agents/dealAgent.js";
import { runPaymentAgent } from "../agents/paymentAgent.js";
import { runRiskAgent } from "../agents/riskAgent.js";
import { getTradeById, insertAgentReview } from "../db/supabase.js";
import { aiRateLimiter } from "../middleware/security.js";
import { isValidSolanaAddress } from "../services/solana.js";
import { env } from "../config/env.js";

export const agentsRouter = Router();

agentsRouter.use(aiRateLimiter);

const dealSchema = z.object({
  prompt: z.string().trim().min(10).max(4000),
  buyer_wallet: z
    .string()
    .trim()
    .refine(isValidSolanaAddress, "Invalid buyer_wallet")
    .optional(),
  seller_wallet: z
    .string()
    .trim()
    .refine(isValidSolanaAddress, "Invalid seller_wallet")
    .optional(),
  trade_id: z.string().uuid().optional(),
});

const riskSchema = z.object({
  trade_id: z.string().uuid().optional(),
  trade_title: z.string().nullable().optional(),
  buyer_wallet: z.string().nullable().optional(),
  seller_wallet: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  amount: z.coerce.number().nullable().optional(),
  token_mint: z.string().nullable().optional(),
  delivery_deadline: z.string().nullable().optional(),
  delivery_requirements: z.string().nullable().optional(),
  acceptance_conditions: z.string().nullable().optional(),
});

const paymentSchema = z.object({
  trade_id: z.string().uuid(),
  action: z.enum([
    "CREATE_TRADE",
    "FUND_TRADE",
    "SUBMIT_DELIVERY",
    "APPROVE_MILESTONE",
    "CHECK_STATUS",
  ]),
  evidence_uri: z.string().trim().max(100).optional(),
  signature: z.string().trim().min(32).max(128).optional(),
});

agentsRouter.post("/deal", async (req, res, next) => {
  try {
    const body = dealSchema.parse(req.body);
    const agreement = await runDealAgent(body);

    if (body.trade_id && env.isSupabaseConfigured) {
      await insertAgentReview({
        trade_id: body.trade_id,
        agent_type: "DEAL",
        result: agreement as unknown as Record<string, unknown>,
      });
    }

    res.json({ agreement });
  } catch (err) {
    next(err);
  }
});

agentsRouter.post("/risk", async (req, res, next) => {
  try {
    const body = riskSchema.parse(req.body);
    let input = { ...body };

    if (body.trade_id) {
      const trade = await getTradeById(body.trade_id);
      if (!trade) {
        res.status(404).json({ error: "Trade not found" });
        return;
      }
      input = {
        trade_title: trade.title,
        buyer_wallet: trade.buyer_wallet,
        seller_wallet: trade.seller_wallet,
        description: trade.description,
        amount: Number(trade.amount),
        token_mint: trade.token_mint,
        delivery_deadline: trade.delivery_deadline,
        delivery_requirements: trade.delivery_requirements,
        acceptance_conditions: trade.acceptance_conditions,
      };
    }

    const assessment = await runRiskAgent(input);

    if (env.isSupabaseConfigured) {
      await insertAgentReview({
        trade_id: body.trade_id ?? null,
        agent_type: "RISK",
        result: assessment as unknown as Record<string, unknown>,
        risk_level: assessment.risk_level,
      });
    }

    res.json({ assessment });
  } catch (err) {
    next(err);
  }
});

agentsRouter.post("/payment", async (req, res, next) => {
  try {
    const body = paymentSchema.parse(req.body);
    const trade = await getTradeById(body.trade_id);
    if (!trade) {
      res.status(404).json({ error: "Trade not found" });
      return;
    }

    const result = await runPaymentAgent({
      trade,
      action: body.action,
      evidence_uri: body.evidence_uri,
      signature: body.signature,
    });

    if (env.isSupabaseConfigured) {
      await insertAgentReview({
        trade_id: trade.id,
        agent_type: "PAYMENT",
        result: result as Record<string, unknown>,
      });
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});
