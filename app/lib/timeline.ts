import type { Connection, PublicKey } from "@solana/web3.js";
import { eventParser } from "./program";
import { toHex } from "./format";
import type { DeliveryInfo, TimelineEvent } from "./types";

/**
 * Reads the trade's transaction history and decodes TradeSure events from the logs.
 * Oldest first. Works for closed trades too, since signatures stay on the address.
 */
export async function fetchTimeline(connection: Connection, trade: PublicKey, limit = 60): Promise<TimelineEvent[]> {
  const sigs = await connection.getSignaturesForAddress(trade, { limit }, "confirmed");
  const ok = sigs.filter((s) => !s.err);
  if (ok.length === 0) return [];
  const txs = await connection.getTransactions(
    ok.map((s) => s.signature),
    { commitment: "confirmed", maxSupportedTransactionVersion: 0 },
  );
  const events: TimelineEvent[] = [];
  txs.forEach((tx, i) => {
    const logs = tx?.meta?.logMessages;
    if (!logs) return;
    try {
      for (const ev of eventParser.parseLogs(logs)) {
        events.push({
          name: ev.name.charAt(0).toUpperCase() + ev.name.slice(1),
          signature: ok[i].signature,
          blockTime: tx?.blockTime ?? ok[i].blockTime ?? null,
          data: ev.data as Record<string, unknown>,
        });
      }
    } catch {
      /* logs from an incompatible program version; skip */
    }
  });
  return events.sort((a, b) => (a.blockTime ?? 0) - (b.blockTime ?? 0));
}

/** evidence_uri lives only in DeliverySubmitted events (spec §4.1); index it by milestone. */
export function deliveriesFrom(events: TimelineEvent[]): Map<number, DeliveryInfo> {
  const map = new Map<number, DeliveryInfo>();
  for (const e of events) {
    if (e.name !== "DeliverySubmitted") continue;
    const index = Number(e.data.index);
    map.set(index, {
      uri: String(e.data.evidenceUri ?? e.data.evidence_uri ?? ""),
      hashHex: toHex((e.data.evidenceHash ?? e.data.evidence_hash ?? []) as number[]),
      signature: e.signature,
    });
  }
  return map;
}

export function describeEvent(e: TimelineEvent): string {
  const i = e.data.index !== undefined ? Number(e.data.index) + 1 : null;
  switch (e.name) {
    case "TradeCreated":
      return "Trade created by the seller";
    case "TradeFunded":
      return "Buyer funded the escrow";
    case "TradeCancelled":
      return "Trade cancelled";
    case "DeliverySubmitted":
      return `Part ${i} delivered`;
    case "MilestoneReleased":
      return e.data.byTimeout ? `Part ${i} paid automatically after the review window` : `Part ${i} approved and paid`;
    case "MilestoneRefunded":
      return `Part ${i} refunded to the buyer`;
    case "DisputeRaised":
      return `Dispute raised on part ${i}`;
    case "DisputeResolved":
      return `Arbitrator settled part ${i}: ${(Number(e.data.sellerBps) / 100).toFixed(0)}% to seller`;
    case "CancelRequested":
      return "Cancellation requested";
    case "TradeCompleted":
      return "Trade completed";
    default:
      return e.name;
  }
}
