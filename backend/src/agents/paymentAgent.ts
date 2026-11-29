import { env } from "../config/env.js";
import {
  fetchOnChainTradeByAddress,
  prepareApproveMilestoneTx,
  prepareCreateTradeTx,
  prepareFundTradeTx,
  prepareSubmitDeliveryTx,
  tradePda,
  verifyTransactionOnChain,
} from "../services/solana.js";
import { PublicKey } from "@solana/web3.js";
import type { TradeRecord } from "../types/index.js";

export type PaymentAction =
  | "CREATE_TRADE"
  | "FUND_TRADE"
  | "SUBMIT_DELIVERY"
  | "APPROVE_MILESTONE"
  | "CHECK_STATUS";

export interface PaymentAgentRequest {
  trade: TradeRecord;
  action: PaymentAction;
  evidence_uri?: string;
  signature?: string;
}

export async function runPaymentAgent(req: PaymentAgentRequest) {
  const { trade, action } = req;

  if (req.signature) {
    const verification = await verifyTransactionOnChain(
      req.signature,
      trade.on_chain_trade_id ?? undefined,
    );
    return {
      action: "VERIFY_SIGNATURE",
      trade_id: trade.id,
      db_status: trade.status,
      verification,
      signing_policy:
        "Non-custodial: backend only verifies confirmed on-chain transactions.",
    };
  }

  const onChain = trade.on_chain_trade_id
    ? await fetchOnChainTradeByAddress(trade.on_chain_trade_id)
    : null;

  if (action === "CHECK_STATUS") {
    return {
      action,
      trade_id: trade.id,
      db_status: trade.status,
      on_chain_trade: onChain,
      eligible_for_funding:
        trade.status === "CREATED" && onChain?.status === "Created",
      eligible_for_release:
        (trade.status === "FUNDED" || trade.status === "DELIVERED") &&
        onChain?.status === "Funded",
    };
  }

  if (action === "CREATE_TRADE") {
    if (trade.status !== "DRAFT") {
      throw new Error(`Trade ${trade.id} is already in status ${trade.status}.`);
    }
    const randomId = BigInt("0x" + crypto.randomUUID().replace(/-/g, "").slice(0, 16));
    const deadlineUnix = Math.floor(new Date(trade.delivery_deadline).getTime() / 1000);
    const amountBaseUnits = BigInt(Math.round(Number(trade.amount) * 1_000_000));
    const prepared = await prepareCreateTradeTx({
      seller: trade.seller_wallet,
      buyer: trade.buyer_wallet,
      mint: trade.token_mint || env.USDC_MINT,
      tradeId: randomId,
      title: trade.title,
      amountBaseUnits,
      deadlineUnix,
    });
    return {
      action,
      trade_id: trade.id,
      ...prepared,
      note: "Unsigned transaction prepared. Seller must sign and submit via wallet.",
    };
  }

  if (!trade.on_chain_trade_id) {
    throw new Error(
      `Trade ${trade.id} has no confirmed on_chain_trade_id yet. Create and confirm the on-chain trade first.`,
    );
  }

  if (action === "FUND_TRADE") {
    if (trade.status !== "CREATED" && onChain?.status !== "Created") {
      throw new Error(
        `Trade is not eligible for funding (db=${trade.status}, on_chain=${onChain?.status ?? "unknown"}).`,
      );
    }
    const prepared = await prepareFundTradeTx({
      tradeAddress: trade.on_chain_trade_id,
    });
    return {
      action,
      trade_id: trade.id,
      ...prepared,
      note: "Unsigned transaction prepared. Buyer must sign and submit via wallet.",
    };
  }

  if (action === "SUBMIT_DELIVERY") {
    if (trade.status !== "FUNDED" && onChain?.status !== "Funded") {
      throw new Error(
        `Delivery requires a FUNDED trade (db=${trade.status}, on_chain=${onChain?.status ?? "unknown"}).`,
      );
    }
    if (!req.evidence_uri?.trim()) {
      throw new Error("evidence_uri is required to prepare submit_delivery.");
    }
    const prepared = await prepareSubmitDeliveryTx({
      tradeAddress: trade.on_chain_trade_id,
      evidenceUri: req.evidence_uri.trim(),
    });
    return {
      action,
      trade_id: trade.id,
      ...prepared,
      note: "Unsigned transaction prepared. Seller must sign and submit via wallet.",
    };
  }

  if (action === "APPROVE_MILESTONE") {
    if (
      trade.status !== "DELIVERED" &&
      trade.status !== "FUNDED" &&
      onChain?.status !== "Funded"
    ) {
      throw new Error(
        `Release is not allowed in current status (db=${trade.status}, on_chain=${onChain?.status ?? "unknown"}).`,
      );
    }
    const prepared = await prepareApproveMilestoneTx({
      tradeAddress: trade.on_chain_trade_id,
    });
    return {
      action,
      trade_id: trade.id,
      ...prepared,
      note: "Unsigned transaction prepared. Buyer must sign and submit via wallet.",
    };
  }

  throw new Error(`Unsupported payment action: ${action}`);
}

export function deriveTradeAddress(sellerWallet: string, tradeId: bigint): string {
  return tradePda(new PublicKey(sellerWallet), tradeId).toBase58();
}
