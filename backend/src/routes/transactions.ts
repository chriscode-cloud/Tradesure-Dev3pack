import { Router } from "express";
import { z } from "zod";
import {
  getTradeById,
  updateTradeVerifiedState,
  upsertTransactionRecord,
} from "../db/supabase.js";
import {
  fetchOnChainTradeByAddress,
  isValidSolanaAddress,
  verifyTransactionOnChain,
} from "../services/solana.js";
import type { TradeStatus, TransactionType } from "../types/index.js";

export const transactionsRouter = Router();

const confirmSchema = z.object({
  trade_id: z.string().uuid(),
  transaction_signature: z.string().trim().min(32).max(128),
  transaction_type: z.enum([
    "CREATE_TRADE",
    "FUND_TRADE",
    "SUBMIT_DELIVERY",
    "APPROVE_MILESTONE",
    "CLAIM_AFTER_TIMEOUT",
    "REFUND_AFTER_DEADLINE",
    "CANCEL_TRADE",
    "REQUEST_CANCEL",
    "ACCEPT_CANCEL",
    "CLOSE_TRADE",
  ]),
  on_chain_trade_id: z
    .string()
    .trim()
    .refine(isValidSolanaAddress, "Invalid on_chain_trade_id PDA address")
    .optional(),
});

function deriveVerifiedTradeStatus(
  txType: TransactionType,
  currentStatus: TradeStatus,
  onChainStatus?: string,
): TradeStatus {
  switch (txType) {
    case "CREATE_TRADE":
      return onChainStatus === "Created" ? "CREATED" : currentStatus;
    case "FUND_TRADE":
      if (onChainStatus !== "Funded") {
        throw new Error(
          `On-chain trade status is "${onChainStatus ?? "missing"}", expected "Funded".`,
        );
      }
      return "FUNDED";
    case "SUBMIT_DELIVERY":
      return "DELIVERED";
    case "APPROVE_MILESTONE":
    case "CLAIM_AFTER_TIMEOUT":
      if (onChainStatus === "Completed") return "COMPLETED";
      return currentStatus;
    case "REFUND_AFTER_DEADLINE":
      return "REFUNDED";
    case "CANCEL_TRADE":
    case "ACCEPT_CANCEL":
      return "CANCELLED";
    case "REQUEST_CANCEL":
    case "CLOSE_TRADE":
      return currentStatus;
  }
}

transactionsRouter.post("/confirm", async (req, res, next) => {
  try {
    const body = confirmSchema.parse(req.body);
    const trade = await getTradeById(body.trade_id);
    if (!trade) {
      res.status(404).json({ error: "Trade not found" });
      return;
    }

    const expectedTradePda = body.on_chain_trade_id ?? trade.on_chain_trade_id;
    if (!expectedTradePda) {
      res.status(400).json({
        error: "on_chain_trade_id (Trade PDA address) is required to verify this transaction.",
      });
      return;
    }

    const verification = await verifyTransactionOnChain(
      body.transaction_signature,
      expectedTradePda,
    );

    if (!verification.confirmed) {
      if (verification.slot !== null) {
        await upsertTransactionRecord({
          trade_id: trade.id,
          transaction_signature: body.transaction_signature,
          transaction_type: body.transaction_type,
          status: "FAILED",
        });
      }
      res.status(409).json({
        error: "Transaction is not confirmed on Solana.",
        verification,
      });
      return;
    }

    if (!verification.invokesTradesureProgram || !verification.mentionsTradeAccount) {
      res.status(400).json({
        error:
          "Confirmed transaction does not invoke the TradeSure program or reference the expected Trade PDA.",
        verification,
      });
      return;
    }

    const onChainTrade = await fetchOnChainTradeByAddress(expectedTradePda);
    if (body.transaction_type !== "CANCEL_TRADE" && body.transaction_type !== "CLOSE_TRADE") {
      if (!onChainTrade) {
        res.status(409).json({
          error: `On-chain Trade account ${expectedTradePda} was not found.`,
        });
        return;
      }
      if (
        onChainTrade.buyer !== trade.buyer_wallet ||
        onChainTrade.seller !== trade.seller_wallet
      ) {
        res.status(400).json({
          error: "On-chain Trade buyer/seller wallets do not match the database record.",
        });
        return;
      }
    }

    const nextStatus = deriveVerifiedTradeStatus(
      body.transaction_type,
      trade.status,
      onChainTrade?.status,
    );

    const txRecord = await upsertTransactionRecord({
      trade_id: trade.id,
      transaction_signature: body.transaction_signature,
      transaction_type: body.transaction_type,
      status: "CONFIRMED",
    });

    const updatedTrade = await updateTradeVerifiedState(
      trade.id,
      nextStatus,
      expectedTradePda,
    );

    res.json({
      verified: true,
      transaction: txRecord,
      trade: updatedTrade,
      on_chain_trade: onChainTrade,
      verification,
    });
  } catch (err) {
    next(err);
  }
});
