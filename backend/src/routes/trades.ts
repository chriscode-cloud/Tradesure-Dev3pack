import { Router } from "express";
import { z } from "zod";
import {
  getTradeById,
  getTradeReviews,
  getTradeTransactions,
  insertTrade,
  listTrades,
  updateTradeMetadata,
} from "../db/supabase.js";
import { isValidSolanaAddress } from "../services/solana.js";

export const tradesRouter = Router();

const solanaAddressSchema = z
  .string()
  .trim()
  .refine(isValidSolanaAddress, "Invalid Solana wallet or mint address");

const createTradeSchema = z
  .object({
    buyer_wallet: solanaAddressSchema,
    seller_wallet: solanaAddressSchema,
    title: z.string().trim().min(1).max(64),
    description: z.string().trim().min(1).max(4000),
    amount: z.coerce.number().positive(),
    token_mint: solanaAddressSchema,
    delivery_deadline: z.string().datetime(),
    delivery_requirements: z.string().trim().min(1).max(2000),
    acceptance_conditions: z.string().trim().min(1).max(2000),
    confirmed_by_user: z.literal(true, {
      errorMap: () => ({
        message: "User confirmation (confirmed_by_user: true) is required before saving an agreement.",
      }),
    }),
  })
  .refine((d) => d.buyer_wallet !== d.seller_wallet, {
    message: "Buyer and seller wallets must be different.",
    path: ["seller_wallet"],
  });

const listTradesQuerySchema = z.object({
  wallet: solanaAddressSchema.optional(),
  status: z
    .enum([
      "DRAFT",
      "CREATED",
      "FUNDED",
      "DELIVERED",
      "COMPLETED",
      "CANCELLED",
      "REFUNDED",
    ])
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

// Strictly forbid arbitrary status or on_chain_trade_id changes via PATCH.
const updateTradeSchema = z
  .object({
    title: z.string().trim().min(1).max(64).optional(),
    description: z.string().trim().min(1).max(4000).optional(),
    delivery_deadline: z.string().datetime().optional(),
    delivery_requirements: z.string().trim().min(1).max(2000).optional(),
    acceptance_conditions: z.string().trim().min(1).max(2000).optional(),
  })
  .strict();

tradesRouter.post("/", async (req, res, next) => {
  try {
    const body = createTradeSchema.parse(req.body);
    const { confirmed_by_user: _confirmed, ...tradeInput } = body;
    const trade = await insertTrade(tradeInput);
    res.status(201).json({ trade });
  } catch (err) {
    next(err);
  }
});

tradesRouter.get("/", async (req, res, next) => {
  try {
    const query = listTradesQuerySchema.parse(req.query);
    const trades = await listTrades(query);
    res.json({ trades });
  } catch (err) {
    next(err);
  }
});

tradesRouter.get("/:id", async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const trade = await getTradeById(id);
    if (!trade) {
      res.status(404).json({ error: "Trade not found" });
      return;
    }
    const [reviews, transactions] = await Promise.all([
      getTradeReviews(id),
      getTradeTransactions(id),
    ]);
    res.json({ trade, agent_reviews: reviews, transactions });
  } catch (err) {
    next(err);
  }
});

tradesRouter.patch("/:id", async (req, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const existing = await getTradeById(id);
    if (!existing) {
      res.status(404).json({ error: "Trade not found" });
      return;
    }
    if (existing.status !== "DRAFT") {
      res.status(409).json({
        error: `Cannot edit trade terms after on-chain creation (current status: ${existing.status}).`,
      });
      return;
    }
    const updates = updateTradeSchema.parse(req.body);
    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: "No permitted fields provided for update." });
      return;
    }
    const trade = await updateTradeMetadata(id, updates);
    res.json({ trade });
  } catch (err) {
    next(err);
  }
});
