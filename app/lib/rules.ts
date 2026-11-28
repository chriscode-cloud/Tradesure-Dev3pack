import type { PublicKey } from "@solana/web3.js";
import { formatDuration } from "./format";
import { SETTLED, type Milestone, type Role, type Trade } from "./types";

export function roleOf(trade: Trade, wallet: PublicKey | null | undefined): Role {
  if (!wallet) return "viewer";
  if (wallet.equals(trade.seller)) return "seller";
  if (wallet.equals(trade.buyer)) return "buyer";
  if (wallet.equals(trade.arbitrator)) return "arbitrator";
  return "viewer";
}

export type MilestoneAction = "deliver" | "approve" | "dispute" | "claim" | "refund";

export interface MilestoneView {
  /** Short line describing what is happening, for this viewer */
  headline: string;
  /** Unix time a countdown should run to, if any */
  countdownTo?: number;
  countdownLabel?: string;
  actions: MilestoneAction[];
}

/**
 * Mirrors the program's time rules (spec §4.3) so each party sees only the buttons the program will accept right now.
 * The program re-checks everything; this is only for display.
 */
export function milestoneView(trade: Trade, m: Milestone, role: Role, now: number): MilestoneView {
  const funded = trade.status === "Funded";
  if (SETTLED.includes(m.status)) {
    const headline =
      m.status === "Released" ? "Paid to the seller" : m.status === "Refunded" ? "Refunded to the buyer" : `Settled: ${(m.sellerBps / 100).toFixed(0)}% to seller`;
    return { headline, actions: [] };
  }
  if (trade.status === "Created") return { headline: "Waiting for the buyer to fund the escrow", actions: [] };
  if (!funded) return { headline: "Trade is closed", actions: [] };

  if (m.status === "Pending") {
    const open = now <= m.deadline;
    if (open) {
      return {
        headline: role === "seller" ? "Deliver before the deadline to get paid" : "Waiting for the seller to deliver",
        countdownTo: m.deadline,
        countdownLabel: "Delivery due in",
        actions: role === "seller" ? ["deliver"] : [],
      };
    }
    return {
      headline: role === "seller" ? "Missed deadline: the buyer can reclaim these funds" : "The seller missed the deadline",
      actions: role === "buyer" ? ["refund"] : [],
    };
  }

  if (m.status === "Delivered") {
    const reviewOpen = now <= m.reviewDeadline;
    if (reviewOpen) {
      return {
        headline: role === "buyer" ? "Check the delivery, then approve or raise a dispute" : "Delivered, waiting for the buyer's review",
        countdownTo: m.reviewDeadline,
        countdownLabel: role === "buyer" ? "Auto-pays seller in" : "Review ends in",
        actions: role === "buyer" ? ["approve", "dispute"] : [],
      };
    }
    return {
      headline: role === "seller" ? "Review window ended: you can claim payment" : "Review window ended: the seller can now claim payment",
      actions: role === "seller" ? ["claim"] : role === "buyer" ? ["approve"] : [],
    };
  }

  // Disputed
  return {
    headline: role === "arbitrator" ? "Awaiting your decision" : "Funds frozen, awaiting the arbitrator",
    actions: [],
  };
}

export function canRequestCancel(trade: Trade) {
  return trade.status === "Funded" && trade.milestones.every((m) => m.status !== "Delivered" && m.status !== "Disputed");
}

export function plainRules(trade: Pick<Trade, "reviewWindow">): string[] {
  const window = formatDuration(trade.reviewWindow);
  return [
    "Your USDC is held by the TradeSure program, not by the seller, not by us.",
    "Each part is paid to the seller only when you approve the delivery.",
    `If you don't approve or dispute within ${window} of a delivery, the seller is paid automatically.`,
    "If the seller misses a delivery deadline, you can take that part back.",
    "If you disagree with a delivery, the arbitrator decides how to split that part.",
  ];
}

/** Reliability shown on profiles: released / (released + refunds). The spec's on-time counter is always equal to released. */
export function reliability(stats: { milestonesReleased: number; refunds: number }): number | null {
  const total = stats.milestonesReleased + stats.refunds;
  return total === 0 ? null : stats.milestonesReleased / total;
}
