import type { PublicKey } from "@solana/web3.js";

export type TradeStatus = "Created" | "Funded" | "Completed" | "Cancelled";
export type MilestoneStatus = "Pending" | "Delivered" | "Released" | "Refunded";

export const SETTLED: MilestoneStatus[] = ["Released", "Refunded"];

export interface Milestone {
  index: number;
  label: string;
  amount: bigint;
  deadline: number; // unix seconds
  status: MilestoneStatus;
  deliveredAt: number;
  reviewDeadline: number;
  evidenceHash: Uint8Array;
}

export interface Trade {
  address: PublicKey;
  seller: PublicKey;
  buyer: PublicKey;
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
  volumeReleased: bigint;
}

export interface UserProfile {
  owner: PublicKey;
  name: string;
  bio: string;
  avatar: string;
  createdAt: number;
  updatedAt: number;
}

export type Role = "seller" | "buyer" | "viewer";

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
