import type { PublicKey } from "@solana/web3.js";

export type TradeStatus = "Created" | "Funded" | "Completed" | "Cancelled";
export type MilestoneStatus = "Pending" | "Delivered" | "Disputed" | "Released" | "Refunded" | "Resolved";

export const SETTLED: MilestoneStatus[] = ["Released", "Refunded", "Resolved"];

export interface Milestone {
  index: number;
  label: string;
  amount: bigint;
  deadline: number; // unix seconds
  status: MilestoneStatus;
  deliveredAt: number;
  reviewDeadline: number;
  evidenceHash: Uint8Array;
  sellerBps: number;
}

export interface Trade {
  address: PublicKey;
  seller: PublicKey;
  buyer: PublicKey;
  arbitrator: PublicKey;
  mint: PublicKey;
  tradeId: bigint;
  title: string;
  totalAmount: bigint;
  reviewWindow: number;
  createdAt: number;
  fundedAt: number;
  status: TradeStatus;
  milestones: Milestone[];
  cancelRequestedBy: PublicKey | null;
  bump: number;
}

export interface SellerStats {
  seller: PublicKey;
  tradesCreated: number;
  tradesCompleted: number;
  milestonesReleased: number;
  milestonesOnTime: number;
  refunds: number;
  disputes: number;
  volumeReleased: bigint;
}

export type Role = "seller" | "buyer" | "arbitrator" | "viewer";

export interface TimelineEvent {
  name: string;
  signature: string;
  blockTime: number | null;
  data: Record<string, unknown>;
}

export interface DeliveryInfo {
  uri: string;
  hashHex: string;
  signature: string;
}
