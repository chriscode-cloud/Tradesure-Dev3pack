import { BN } from "@coral-xyz/anchor";
import type { WalletContextState } from "@solana/wallet-adapter-react";
import { ASSOCIATED_TOKEN_PROGRAM_ID, createAssociatedTokenAccountIdempotentInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { ComputeBudgetProgram, Connection, PublicKey, SystemProgram, Transaction, type TransactionInstruction } from "@solana/web3.js";
import rawIdl from "@/idl/tradesure.json";
import { labelToBytes } from "./format";
import { phantomSendTransaction } from "./phantom";
import { type TradesureProgram, profilePda, randomTradeId, statsPda, tokenProgramFor, tradePda, vaultAddress } from "./program";
import type { Trade } from "./types";

// ---------- Sending ----------

export interface TxResult {
  signature: string;
}

export interface ProfileDraft {
  name: string;
  bio: string;
  avatar: string;
}

export async function sendIxs(connection: Connection, wallet: WalletContextState, ixs: TransactionInstruction[]): Promise<TxResult> {
  if (!wallet.publicKey || !wallet.sendTransaction) throw new Error("Connect your wallet first");
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: wallet.publicKey, blockhash, lastValidBlockHeight });
  tx.add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 5_000 }), ...ixs);
  // Phantom's Wallet Standard adapter can fail with an empty error when its
  // active account or chain doesn't match. Use the injected provider directly
  // for Phantom, and require its account to match the connected wallet.
  const signature =
    wallet.wallet?.adapter.name === "Phantom"
      ? (await phantomSendTransaction(connection, wallet.publicKey.toBase58(), tx, { strict: true }))!
      : await wallet.sendTransaction(tx, connection, { preflightCommitment: "confirmed" });
  const res = await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");
  if (res.value.err) throw new Error(`Transaction failed: ${JSON.stringify(res.value.err)}`);
  return { signature };
}

const ERRORS = new Map<number, string>(rawIdl.errors.map((e) => [e.code, e.msg]));

/** Turn wallet / RPC / Anchor errors into one sentence a person can act on. */
export function explainError(err: unknown): string {
  const parts: string[] = [];
  const visit = (e: unknown, depth = 0) => {
    if (!e || depth > 4) return;
    if (typeof e === "string") return void parts.push(e);
    if (e instanceof Error) parts.push(e.message);
    const o = e as Record<string, unknown> & { logs?: string[]; transactionLogs?: string[] };
    if (!(e instanceof Error) && typeof o.message === "string") parts.push(o.message);
    for (const key of ["errorMessage", "reason", "name", "code"] as const) {
      const value = o[key];
      if (typeof value === "string" && value.trim()) parts.push(value);
      else if (typeof value === "number") parts.push(String(value));
    }
    if (Array.isArray(o.logs)) parts.push(...o.logs);
    if (Array.isArray(o.transactionLogs)) parts.push(...o.transactionLogs);
    visit(o.error, depth + 1);
    visit(o.cause, depth + 1);
    visit(o.data, depth + 1);
  };
  visit(err);
  const text = parts.join("\n");

  const hex = text.match(/custom program error: 0x([0-9a-f]+)/i);
  if (hex) {
    const code = parseInt(hex[1], 16);
    if (ERRORS.has(code)) return ERRORS.get(code)!;
  }
  const anchor = text.match(/Error Code: (\w+)\. Error Number: (\d+)\. Error Message: ([^\n.]+)/);
  if (anchor) return ERRORS.get(Number(anchor[2])) ?? anchor[3];
  if (/User rejected|rejected the request/i.test(text)) return "You cancelled the request in your wallet.";
  if (/unknown signer|signature verification failure|WalletAccountError/i.test(text)) return "The wrong wallet is connected. Switch to the party shown on this trade and try again.";
  if (/insufficient funds|insufficient lamports|0x1\b/i.test(text)) return "Not enough SOL or USDC in this wallet to cover the transaction.";
  if (/AccountNotInitialized|could not find account|0xbc4/i.test(text)) return "A required account does not exist yet (is the program deployed and the token account created?).";
  if (/blockhash not found|block height exceeded/i.test(text)) return "The network was slow and the request expired. Please try again.";
  // Wallets often wrap the real failure in "Unexpected error"; keep the first
  // specific line from logs, causes or nested error objects instead of hiding it.
  const generic = /^(?:error:\s*)?(?:unexpected error|error|walletsendtransactionerror|transaction simulation failed)$/i;
  const detail = parts
    .flatMap((part) => part.split("\n"))
    .map((line) => line.trim())
    .find((line) => line.length > 0 && !generic.test(line));
  return detail?.slice(0, 300) || "The wallet didn't return a reason. Check that the correct party wallet is selected, then try again.";
}

// ---------- Helpers ----------

export async function upsertProfileIx(program: TradesureProgram, owner: PublicKey, draft: ProfileDraft) {
  return program.methods
    .upsertProfile(draft.name, draft.bio, draft.avatar)
    .accountsStrict({
      owner,
      profile: profilePda(owner),
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

function ataIx(payer: PublicKey, owner: PublicKey, mint: PublicKey, tokenProgram: PublicKey) {
  const ata = getAssociatedTokenAddressSync(mint, owner, true, tokenProgram);
  return { ata, ix: createAssociatedTokenAccountIdempotentInstruction(payer, ata, owner, mint, tokenProgram, ASSOCIATED_TOKEN_PROGRAM_ID) };
}

async function tradeAccounts(program: TradesureProgram, trade: Trade) {
  const tokenProgram = await tokenProgramFor(program.provider.connection, trade.mint);
  return {
    tokenProgram,
    vault: vaultAddress(trade.address, trade.mint, tokenProgram),
    sellerStats: statsPda(trade.seller),
  };
}

// ---------- Instructions ----------

export interface MilestoneDraft {
  label: string;
  amount: bigint;
  deadline: number;
}

export async function buildCreateTrade(
  program: TradesureProgram,
  args: { seller: PublicKey; buyer: PublicKey; mint: PublicKey; title: string; milestones: MilestoneDraft[]; reviewWindow: number },
) {
  const tradeId = randomTradeId();
  const trade = tradePda(args.seller, tradeId);
  const tokenProgram = await tokenProgramFor(program.provider.connection, args.mint);
  const ix = await program.methods
    .createTrade(
      new BN(tradeId.toString()),
      args.title,
      args.milestones.map((m) => ({ amount: new BN(m.amount.toString()), deadline: new BN(m.deadline), label: labelToBytes(m.label) })),
      new BN(args.reviewWindow),
    )
    .accountsStrict({
      seller: args.seller,
      buyer: args.buyer,
      mint: args.mint,
      trade,
      vault: vaultAddress(trade, args.mint, tokenProgram),
      sellerStats: statsPda(args.seller),
      tokenProgram,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
  return { trade, tradeId, ixs: [ix] };
}

export async function buildFund(program: TradesureProgram, trade: Trade) {
  const { tokenProgram, vault } = await tradeAccounts(program, trade);
  const buyerToken = getAssociatedTokenAddressSync(trade.mint, trade.buyer, true, tokenProgram);
  const ix = await program.methods
    .fundTrade()
    .accountsStrict({ buyer: trade.buyer, trade: trade.address, mint: trade.mint, buyerToken, vault, tokenProgram })
    .instruction();
  return [ix];
}

export async function buildCancel(program: TradesureProgram, trade: Trade) {
  const { tokenProgram, vault } = await tradeAccounts(program, trade);
  return [
    await program.methods.cancelTrade().accountsStrict({ seller: trade.seller, trade: trade.address, mint: trade.mint, vault, tokenProgram }).instruction(),
  ];
}

export async function buildSubmitDelivery(program: TradesureProgram, trade: Trade, index: number, hash: Uint8Array, uri: string) {
  return [
    await program.methods
      .submitDelivery(index, Array.from(hash), uri)
      .accountsStrict({ seller: trade.seller, trade: trade.address })
      .instruction(),
  ];
}

export async function buildApprove(program: TradesureProgram, trade: Trade, index: number) {
  const { tokenProgram, vault, sellerStats } = await tradeAccounts(program, trade);
  const seller = ataIx(trade.buyer, trade.seller, trade.mint, tokenProgram);
  const ix = await program.methods
    .approveMilestone(index)
    .accountsStrict({ buyer: trade.buyer, trade: trade.address, sellerStats, mint: trade.mint, vault, sellerToken: seller.ata, tokenProgram })
    .instruction();
  return [seller.ix, ix];
}

export async function buildClaim(program: TradesureProgram, trade: Trade, index: number) {
  const { tokenProgram, vault, sellerStats } = await tradeAccounts(program, trade);
  const seller = ataIx(trade.seller, trade.seller, trade.mint, tokenProgram);
  const ix = await program.methods
    .claimAfterTimeout(index)
    .accountsStrict({ seller: trade.seller, trade: trade.address, sellerStats, mint: trade.mint, vault, sellerToken: seller.ata, tokenProgram })
    .instruction();
  return [seller.ix, ix];
}

export async function buildRefund(program: TradesureProgram, trade: Trade, index: number) {
  const { tokenProgram, vault, sellerStats } = await tradeAccounts(program, trade);
  const buyer = ataIx(trade.buyer, trade.buyer, trade.mint, tokenProgram);
  const ix = await program.methods
    .refundAfterDeadline(index)
    .accountsStrict({ buyer: trade.buyer, trade: trade.address, sellerStats, mint: trade.mint, vault, buyerToken: buyer.ata, tokenProgram })
    .instruction();
  return [buyer.ix, ix];
}

export async function buildRequestCancel(program: TradesureProgram, trade: Trade, party: PublicKey) {
  return [await program.methods.requestCancel().accountsStrict({ party, trade: trade.address }).instruction()];
}

export async function buildAcceptCancel(program: TradesureProgram, trade: Trade, party: PublicKey) {
  const { tokenProgram, vault, sellerStats } = await tradeAccounts(program, trade);
  const buyer = ataIx(party, trade.buyer, trade.mint, tokenProgram);
  const ix = await program.methods
    .acceptCancel()
    .accountsStrict({ party, trade: trade.address, sellerStats, mint: trade.mint, vault, buyerToken: buyer.ata, tokenProgram })
    .instruction();
  return [buyer.ix, ix];
}

export async function buildCloseTrade(program: TradesureProgram, trade: Trade) {
  const { tokenProgram, vault } = await tradeAccounts(program, trade);
  return [
    await program.methods.closeTrade().accountsStrict({ seller: trade.seller, trade: trade.address, mint: trade.mint, vault, tokenProgram }).instruction(),
  ];
}

/** USDC balance (base units) of a wallet's associated token account; 0n if it doesn't exist. */
export async function usdcBalance(connection: Connection, owner: PublicKey, mint: PublicKey): Promise<bigint> {
  const tokenProgram = await tokenProgramFor(connection, mint);
  const ata = getAssociatedTokenAddressSync(mint, owner, true, tokenProgram);
  try {
    const bal = await connection.getTokenAccountBalance(ata, "confirmed");
    return BigInt(bal.value.amount);
  } catch {
    return 0n;
  }
}
