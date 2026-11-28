import { PublicKey } from "@solana/web3.js";
import rawIdl from "@/idl/tradesure.json";

function safeKey(value: string | undefined, fallback: string): PublicKey {
  try {
    return new PublicKey(value && value.trim() ? value.trim() : fallback);
  } catch {
    return new PublicKey(fallback);
  }
}

export const CLUSTER = (process.env.NEXT_PUBLIC_CLUSTER || "devnet") as "devnet" | "mainnet-beta" | "testnet";
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com";
export const PROGRAM_ID = safeKey(process.env.NEXT_PUBLIC_PROGRAM_ID, rawIdl.address);
const PLACEHOLDER_PROGRAM_ID = "CNcouwaavmUBXBn3vJG8n7xSjWcUYS86RDj9TaXjfi5Z";
export const IS_PLACEHOLDER_PROGRAM =
  !process.env.NEXT_PUBLIC_PROGRAM_ID?.trim() ||
  PROGRAM_ID.toBase58() === PLACEHOLDER_PROGRAM_ID;
export const USDC_MINT = safeKey(process.env.NEXT_PUBLIC_USDC_MINT, "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
export const IPFS_GATEWAY = process.env.NEXT_PUBLIC_IPFS_GATEWAY || "https://gateway.pinata.cloud/ipfs/";

export const USDC_DECIMALS = 6;
export const MAX_MILESTONES = 3;
export const MIN_REVIEW_WINDOW = 60;
export const MAX_TITLE_BYTES = 64;
export const MAX_URI_BYTES = 100;
export const LABEL_BYTES = 32;

export function explorerTx(sig: string) {
  return `https://explorer.solana.com/tx/${sig}?cluster=${CLUSTER}`;
}
export function explorerAddress(address: string) {
  return `https://explorer.solana.com/address/${address}?cluster=${CLUSTER}`;
}
export function evidenceHref(uri: string) {
  return uri.startsWith("ipfs://") ? IPFS_GATEWAY + uri.slice("ipfs://".length) : uri;
}

/** Only render http(s) links from untrusted on-chain strings. */
export function safeWebHref(uri: string): string | null {
  try {
    const url = new URL(evidenceHref(uri.trim()));
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
export function appOrigin() {
  if (typeof window !== "undefined") return window.location.origin;
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
}
