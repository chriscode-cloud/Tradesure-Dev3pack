import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import anchor, { type Idl, type Program as AnchorProgram } from "@coral-xyz/anchor";
const { AnchorProvider, BN, Program } = anchor;
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import { env } from "../config/env.js";

const idlPath = new URL("../idl/tradesure.json", import.meta.url);
const rawIdl = JSON.parse(readFileSync(idlPath, "utf8")) as Record<string, unknown>;

export const PROGRAM_ID = new PublicKey(env.TRADESURE_PROGRAM_ID);
export const IDL = { ...rawIdl, address: PROGRAM_ID.toBase58() } as unknown as Idl;

export const connection = new Connection(env.SOLANA_RPC_URL, "confirmed");

const readonlyWallet = {
  publicKey: PublicKey.default,
  signTransaction: async <T>(tx: T): Promise<T> => tx,
  signAllTransactions: async <T>(txs: T[]): Promise<T[]> => txs,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getReadonlyProgram(): AnchorProgram<any> {
  const provider = new AnchorProvider(connection, readonlyWallet, {
    commitment: "confirmed",
  });
  return new Program(IDL, provider);
}

export function isValidSolanaAddress(value: string): boolean {
  try {
    const pk = new PublicKey(value.trim());
    return pk.toBase58() === value.trim();
  } catch {
    return false;
  }
}

export function u64le(value: bigint): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(value);
  return buf;
}

export function tradePda(seller: PublicKey, tradeId: bigint): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("trade"), seller.toBuffer(), u64le(tradeId)],
    PROGRAM_ID,
  )[0];
}

export function statsPda(seller: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("stats"), seller.toBuffer()],
    PROGRAM_ID,
  )[0];
}

export function vaultAddress(
  trade: PublicKey,
  mint: PublicKey,
  tokenProgram: PublicKey,
): PublicKey {
  return getAssociatedTokenAddressSync(mint, trade, true, tokenProgram);
}

export function labelToBytes(label: string): number[] {
  const out = Buffer.alloc(32);
  const encoded = Buffer.from(label.slice(0, 32), "utf8");
  encoded.copy(out, 0, 0, Math.min(32, encoded.length));
  return Array.from(out);
}

export function sha256Bytes(input: string): number[] {
  return Array.from(createHash("sha256").update(input, "utf8").digest());
}

export async function tokenProgramFor(mint: PublicKey): Promise<PublicKey> {
  const info = await connection.getAccountInfo(mint, "confirmed");
  if (!info) {
    throw new Error(`Token mint ${mint.toBase58()} was not found on ${env.SOLANA_CLUSTER}`);
  }
  return info.owner.equals(TOKEN_2022_PROGRAM_ID)
    ? TOKEN_2022_PROGRAM_ID
    : TOKEN_PROGRAM_ID;
}

export interface OnChainTradeSummary {
  address: string;
  seller: string;
  buyer: string;
  mint: string;
  tradeId: string;
  title: string;
  totalAmount: string;
  reviewWindow: number;
  createdAt: number;
  fundedAt: number;
  status: "Created" | "Funded" | "Completed" | "Cancelled";
  milestoneCount: number;
  milestones: Array<{
    index: number;
    amount: string;
    deadline: number;
    status: "Pending" | "Delivered" | "Released" | "Refunded";
    deliveredAt: number;
    reviewDeadline: number;
  }>;
}

function parseEnumName<T extends string>(val: Record<string, unknown>): T {
  const key = Object.keys(val)[0] ?? "";
  return (key.charAt(0).toUpperCase() + key.slice(1)) as T;
}

export async function fetchOnChainTradeByAddress(
  tradeAddress: string,
): Promise<OnChainTradeSummary | null> {
  const program = getReadonlyProgram();
  const pk = new PublicKey(tradeAddress);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const raw = await (program.account as any).trade.fetchNullable(pk);
  if (!raw) return null;

  const count = Number(raw.milestoneCount);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const milestones = (raw.milestones as any[]).slice(0, count).map((m, index) => ({
    index,
    amount: m.amount.toString(),
    deadline: Number(m.deadline.toString()),
    status: parseEnumName<"Pending" | "Delivered" | "Released" | "Refunded">(m.status),
    deliveredAt: Number(m.deliveredAt.toString()),
    reviewDeadline: Number(m.reviewDeadline.toString()),
  }));

  return {
    address: pk.toBase58(),
    seller: raw.seller.toBase58(),
    buyer: raw.buyer.toBase58(),
    mint: raw.mint.toBase58(),
    tradeId: raw.tradeId.toString(),
    title: String(raw.title),
    totalAmount: raw.totalAmount.toString(),
    reviewWindow: Number(raw.reviewWindow.toString()),
    createdAt: Number(raw.createdAt.toString()),
    fundedAt: Number(raw.fundedAt.toString()),
    status: parseEnumName<"Created" | "Funded" | "Completed" | "Cancelled">(raw.status),
    milestoneCount: count,
    milestones,
  };
}

export interface VerifiedTransactionResult {
  signature: string;
  confirmed: boolean;
  err: unknown;
  slot: number | null;
  blockTime: number | null;
  invokesTradesureProgram: boolean;
  mentionsTradeAccount: boolean;
}

export async function verifyTransactionOnChain(
  signature: string,
  expectedTradeAddress?: string,
): Promise<VerifiedTransactionResult> {
  const tx = await connection.getTransaction(signature, {
    commitment: "confirmed",
    maxSupportedTransactionVersion: 0,
  });

  if (!tx) {
    return {
      signature,
      confirmed: false,
      err: "Transaction not found or not yet confirmed on Solana.",
      slot: null,
      blockTime: null,
      invokesTradesureProgram: false,
      mentionsTradeAccount: false,
    };
  }

  const staticKeys = tx.transaction.message.getAccountKeys().staticAccountKeys;
  const loadedWritable = tx.meta?.loadedAddresses?.writable ?? [];
  const loadedReadonly = tx.meta?.loadedAddresses?.readonly ?? [];
  const allKeys = [...staticKeys, ...loadedWritable, ...loadedReadonly].map((k) =>
    k.toBase58(),
  );

  const invokesTradesureProgram = allKeys.includes(PROGRAM_ID.toBase58());
  const mentionsTradeAccount = expectedTradeAddress
    ? allKeys.includes(expectedTradeAddress)
    : true;

  return {
    signature,
    confirmed: tx.meta?.err === null,
    err: tx.meta?.err ?? null,
    slot: tx.slot,
    blockTime: tx.blockTime ?? null,
    invokesTradesureProgram,
    mentionsTradeAccount,
  };
}

async function serializeUnsignedTx(
  feePayer: PublicKey,
  instructions: TransactionInstruction[],
): Promise<{
  transaction_base64: string;
  blockhash: string;
  last_valid_block_height: number;
}> {
  const { blockhash, lastValidBlockHeight } =
    await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({
    feePayer,
    blockhash,
    lastValidBlockHeight,
  });
  tx.add(...instructions);
  const serialized = tx.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });
  return {
    transaction_base64: serialized.toString("base64"),
    blockhash,
    last_valid_block_height: lastValidBlockHeight,
  };
}

export async function prepareCreateTradeTx(params: {
  seller: string;
  buyer: string;
  mint: string;
  tradeId: bigint;
  title: string;
  amountBaseUnits: bigint;
  deadlineUnix: number;
  reviewWindowSeconds?: number;
}) {
  const program = getReadonlyProgram();
  const seller = new PublicKey(params.seller);
  const buyer = new PublicKey(params.buyer);
  const mint = new PublicKey(params.mint);
  const trade = tradePda(seller, params.tradeId);
  const tokenProgram = await tokenProgramFor(mint);
  const vault = vaultAddress(trade, mint, tokenProgram);

  const ix = await program.methods
    .createTrade(
      new BN(params.tradeId.toString()),
      params.title.slice(0, 64),
      [
        {
          amount: new BN(params.amountBaseUnits.toString()),
          deadline: new BN(params.deadlineUnix),
          label: labelToBytes("Full Delivery"),
        },
      ],
      new BN(params.reviewWindowSeconds ?? 3600),
    )
    .accountsStrict({
      seller,
      buyer,
      mint,
      trade,
      vault,
      sellerStats: statsPda(seller),
      tokenProgram,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();

  const prepared = await serializeUnsignedTx(seller, [ix]);
  return {
    ...prepared,
    instruction_name: "create_trade",
    signer_required: seller.toBase58(),
    trade_pda: trade.toBase58(),
    vault_ata: vault.toBase58(),
    on_chain_trade_id: params.tradeId.toString(),
  };
}

export async function prepareFundTradeTx(params: {
  tradeAddress: string;
}) {
  const onChain = await fetchOnChainTradeByAddress(params.tradeAddress);
  if (!onChain) {
    throw new Error(`On-chain Trade account ${params.tradeAddress} not found.`);
  }
  const program = getReadonlyProgram();
  const buyer = new PublicKey(onChain.buyer);
  const trade = new PublicKey(onChain.address);
  const mint = new PublicKey(onChain.mint);
  const tokenProgram = await tokenProgramFor(mint);
  const buyerToken = getAssociatedTokenAddressSync(mint, buyer, true, tokenProgram);
  const vault = vaultAddress(trade, mint, tokenProgram);

  const ix = await program.methods
    .fundTrade()
    .accountsStrict({
      buyer,
      trade,
      mint,
      buyerToken,
      vault,
      tokenProgram,
    })
    .instruction();

  const prepared = await serializeUnsignedTx(buyer, [ix]);
  return {
    ...prepared,
    instruction_name: "fund_trade",
    signer_required: buyer.toBase58(),
    trade_pda: trade.toBase58(),
    vault_ata: vault.toBase58(),
  };
}

export async function prepareSubmitDeliveryTx(params: {
  tradeAddress: string;
  milestoneIndex?: number;
  evidenceUri: string;
}) {
  const onChain = await fetchOnChainTradeByAddress(params.tradeAddress);
  if (!onChain) {
    throw new Error(`On-chain Trade account ${params.tradeAddress} not found.`);
  }
  const program = getReadonlyProgram();
  const seller = new PublicKey(onChain.seller);
  const trade = new PublicKey(onChain.address);

  const ix = await program.methods
    .submitDelivery(
      params.milestoneIndex ?? 0,
      sha256Bytes(params.evidenceUri),
      params.evidenceUri.slice(0, 100),
    )
    .accountsStrict({
      seller,
      trade,
    })
    .instruction();

  const prepared = await serializeUnsignedTx(seller, [ix]);
  return {
    ...prepared,
    instruction_name: "submit_delivery",
    signer_required: seller.toBase58(),
    trade_pda: trade.toBase58(),
  };
}

export async function prepareApproveMilestoneTx(params: {
  tradeAddress: string;
  milestoneIndex?: number;
}) {
  const onChain = await fetchOnChainTradeByAddress(params.tradeAddress);
  if (!onChain) {
    throw new Error(`On-chain Trade account ${params.tradeAddress} not found.`);
  }
  const program = getReadonlyProgram();
  const buyer = new PublicKey(onChain.buyer);
  const seller = new PublicKey(onChain.seller);
  const trade = new PublicKey(onChain.address);
  const mint = new PublicKey(onChain.mint);
  const tokenProgram = await tokenProgramFor(mint);
  const sellerToken = getAssociatedTokenAddressSync(mint, seller, true, tokenProgram);
  const vault = vaultAddress(trade, mint, tokenProgram);

  const createSellerAtaIx = createAssociatedTokenAccountIdempotentInstruction(
    buyer,
    sellerToken,
    seller,
    mint,
    tokenProgram,
    ASSOCIATED_TOKEN_PROGRAM_ID,
  );

  const ix = await program.methods
    .approveMilestone(params.milestoneIndex ?? 0)
    .accountsStrict({
      buyer,
      trade,
      sellerStats: statsPda(seller),
      mint,
      vault,
      sellerToken,
      tokenProgram,
    })
    .instruction();

  const prepared = await serializeUnsignedTx(buyer, [createSellerAtaIx, ix]);
  return {
    ...prepared,
    instruction_name: "approve_milestone",
    signer_required: buyer.toBase58(),
    trade_pda: trade.toBase58(),
    vault_ata: vault.toBase58(),
  };
}
