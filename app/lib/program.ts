import { AnchorProvider, BorshCoder, EventParser, Program, type Idl } from "@coral-xyz/anchor";
import type { AnchorWallet } from "@solana/wallet-adapter-react";
import { Connection, PublicKey, type Transaction, type VersionedTransaction } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { Buffer } from "buffer";
import rawIdl from "@/idl/tradesure.json";
import { PROGRAM_ID } from "./config";
import { bytesToLabel } from "./format";
import type { Milestone, MilestoneStatus, SellerStats, Trade, TradeStatus, UserProfile } from "./types";

export const IDL = { ...rawIdl, address: PROGRAM_ID.toBase58() } as unknown as Idl;

/** Byte offsets inside the Trade account (after the 8-byte discriminator), used for memcmp filters. */
export const TRADE_OFFSETS = { seller: 8, buyer: 40 } as const;

/** Mirrors the program's profile string limits in bytes. */
export const PROFILE_LIMITS = { name: 40, bio: 160, avatar: 120 } as const;

const readonlyWallet: AnchorWallet = {
  publicKey: PublicKey.default,
  signTransaction: async <T extends Transaction | VersionedTransaction>(_tx: T): Promise<T> => {
    throw new Error("Connect a wallet to sign");
  },
  signAllTransactions: async <T extends Transaction | VersionedTransaction>(_txs: T[]): Promise<T[]> => {
    throw new Error("Connect a wallet to sign");
  },
};

// The IDL is loosely typed (hand-written v0), so account/method namespaces are accessed dynamically.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type TradesureProgram = Program<any>;

export function getProgram(connection: Connection, wallet?: AnchorWallet | null): TradesureProgram {
  const provider = new AnchorProvider(connection, wallet ?? readonlyWallet, { commitment: "confirmed" });
  return new Program(IDL, provider);
}

export const eventParser = new EventParser(PROGRAM_ID, new BorshCoder(IDL));

// ---------- PDAs ----------

export function u64le(value: bigint) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(value);
  return b;
}

export function tradePda(seller: PublicKey, tradeId: bigint) {
  return PublicKey.findProgramAddressSync([Buffer.from("trade"), seller.toBuffer(), u64le(tradeId)], PROGRAM_ID)[0];
}

export function statsPda(seller: PublicKey) {
  return PublicKey.findProgramAddressSync([Buffer.from("stats"), seller.toBuffer()], PROGRAM_ID)[0];
}

export function profilePda(owner: PublicKey) {
  return PublicKey.findProgramAddressSync([Buffer.from("profile"), owner.toBuffer()], PROGRAM_ID)[0];
}

export function vaultAddress(trade: PublicKey, mint: PublicKey, tokenProgram: PublicKey) {
  return getAssociatedTokenAddressSync(mint, trade, true, tokenProgram);
}

export function randomTradeId(): bigint {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return Buffer.from(b).readBigUInt64LE();
}

const tokenProgramCache = new Map<string, PublicKey>();
/** SPL Token or Token-2022, read from the mint account's owner. */
export async function tokenProgramFor(connection: Connection, mint: PublicKey): Promise<PublicKey> {
  const key = mint.toBase58();
  const cached = tokenProgramCache.get(key);
  if (cached) return cached;
  const info = await connection.getAccountInfo(mint);
  if (!info) throw new Error(`USDC mint ${key} was not found on this cluster`);
  const program = info.owner.equals(TOKEN_2022_PROGRAM_ID) ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID;
  tokenProgramCache.set(key, program);
  return program;
}

// ---------- Decoding ----------

/* eslint-disable @typescript-eslint/no-explicit-any */
const bn = (x: any): bigint => BigInt(x.toString());
const num = (x: any): number => Number(x.toString());
const enumName = <T extends string>(x: any): T => {
  const k = Object.keys(x)[0];
  return (k.charAt(0).toUpperCase() + k.slice(1)) as T;
};

export function decodeTrade(address: PublicKey, raw: any): Trade {
  const count = num(raw.milestoneCount);
  const milestones: Milestone[] = (raw.milestones as any[]).slice(0, count).map((m, index) => ({
    index,
    label: bytesToLabel(m.label),
    amount: bn(m.amount),
    deadline: num(m.deadline),
    status: enumName<MilestoneStatus>(m.status),
    deliveredAt: num(m.deliveredAt),
    reviewDeadline: num(m.reviewDeadline),
    evidenceHash: Uint8Array.from(m.evidenceHash),
  }));
  const cancelBy = raw.cancelRequestedBy as PublicKey;
  return {
    address,
    seller: raw.seller,
    buyer: raw.buyer,
    mint: raw.mint,
    tradeId: bn(raw.tradeId),
    title: raw.title,
    totalAmount: bn(raw.totalAmount),
    reviewWindow: num(raw.reviewWindow),
    createdAt: num(raw.createdAt),
    fundedAt: num(raw.fundedAt),
    status: enumName<TradeStatus>(raw.status),
    milestones,
    cancelRequestedBy: cancelBy && !cancelBy.equals(PublicKey.default) ? cancelBy : null,
    bump: num(raw.bump),
  };
}

export function decodeStats(raw: any): SellerStats {
  return {
    seller: raw.seller,
    tradesCreated: num(raw.tradesCreated),
    tradesCompleted: num(raw.tradesCompleted),
    milestonesReleased: num(raw.milestonesReleased),
    milestonesOnTime: num(raw.milestonesOnTime),
    refunds: num(raw.refunds),
    volumeReleased: bn(raw.volumeReleased),
  };
}

export function decodeProfile(raw: any): UserProfile {
  return {
    owner: raw.owner,
    name: String(raw.name ?? ""),
    bio: String(raw.bio ?? ""),
    avatar: String(raw.avatar ?? ""),
    createdAt: num(raw.createdAt),
    updatedAt: num(raw.updatedAt),
  };
}

// ---------- Reads ----------

export async function fetchTrade(program: TradesureProgram, address: PublicKey): Promise<Trade | null> {
  const raw = await (program.account as any).trade.fetchNullable(address);
  return raw ? decodeTrade(address, raw) : null;
}

export async function fetchTradesBy(
  program: TradesureProgram,
  role: keyof typeof TRADE_OFFSETS,
  wallet: PublicKey,
): Promise<Trade[]> {
  const rows = await (program.account as any).trade.all([{ memcmp: { offset: TRADE_OFFSETS[role], bytes: wallet.toBase58() } }]);
  return (rows as { publicKey: PublicKey; account: any }[])
    .map((r) => decodeTrade(r.publicKey, r.account))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function fetchStats(program: TradesureProgram, seller: PublicKey): Promise<SellerStats | null> {
  const raw = await (program.account as any).sellerStats.fetchNullable(statsPda(seller));
  return raw ? decodeStats(raw) : null;
}

export async function fetchProfile(program: TradesureProgram, owner: PublicKey): Promise<UserProfile | null> {
  const raw = await (program.account as any).userProfile.fetchNullable(profilePda(owner));
  return raw ? decodeProfile(raw) : null;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export function parsePubkey(value: string | null | undefined): PublicKey | null {
  if (!value) return null;
  try {
    return new PublicKey(value.trim());
  } catch {
    return null;
  }
}
