import type { Connection, Transaction, VersionedTransaction } from "@solana/web3.js";
import { shortAddr } from "./format";

type PhantomProvider = {
  isPhantom?: boolean;
  publicKey?: { toString(): string };
  connect?: () => Promise<{ publicKey: { toString(): string } }>;
  signMessage?: (message: Uint8Array) => Promise<{ signature: Uint8Array | number[] | string }>;
  signTransaction?: <T extends Transaction | VersionedTransaction>(transaction: T) => Promise<T>;
  signAndSendTransaction?: (
    transaction: Transaction | VersionedTransaction,
    connection?: Connection,
  ) => Promise<{ signature: string | Uint8Array }>;
};

/** Phantom's injected provider is more reliable than its Wallet Standard adapter for signing. */
export function getPhantomProvider(): PhantomProvider | null {
  if (typeof window === "undefined") return null;
  const provider = (window as Window & { phantom?: { solana?: PhantomProvider } }).phantom?.solana;
  return provider?.isPhantom ? provider : null;
}

/**
 * Phantom's Wallet Standard account can omit `solana:signMessage` even though
 * the injected provider supports it. Use that provider when it belongs to the
 * wallet the user already connected.
 */
export function phantomSigner(expectedAddress: string): ((message: Uint8Array) => Promise<Uint8Array>) | null {
  const phantom = getPhantomProvider();
  if (!phantom || typeof phantom.signMessage !== "function") return null;
  const current = phantom.publicKey?.toString();
  if (current && current !== expectedAddress) return null;
  return async (message) => {
    const { signature } = await phantom.signMessage!(message);
    if (signature instanceof Uint8Array) return signature;
    if (Array.isArray(signature)) return Uint8Array.from(signature);
    throw new Error("Phantom returned an unexpected signature format. Update Phantom and try again.");
  };
}

/**
 * Send through Phantom's injected provider when it matches the connected
 * address. Signing locally and sending through our own connection keeps RPC
 * preflight logs available when a transaction is rejected on-chain.
 */
export async function phantomSendTransaction(
  connection: Connection,
  expectedAddress: string,
  transaction: Transaction,
  options: { strict?: boolean } = {},
): Promise<string | null> {
  const phantom = getPhantomProvider();
  if (!phantom) {
    if (options.strict) throw new Error("Phantom isn't detected. Unlock the extension and refresh this page.");
    return null;
  }
  const current = phantom.publicKey?.toString();
  if (current && current !== expectedAddress) {
    if (options.strict) {
      throw new Error(
        `Phantom is on ${shortAddr(current)} but this action needs ${shortAddr(expectedAddress)}. Switch to that account in Phantom and try again.`,
      );
    }
    return null;
  }

  if (typeof phantom.signTransaction === "function") {
    const signed = await phantom.signTransaction(transaction);
    return connection.sendRawTransaction(signed.serialize(), { preflightCommitment: "confirmed" });
  }
  if (typeof phantom.signAndSendTransaction === "function") {
    const result = await phantom.signAndSendTransaction(transaction, connection);
    if (typeof result.signature === "string") return result.signature;
  }
  if (options.strict) throw new Error("This Phantom version can't sign transactions. Update Phantom and try again.");
  return null;
}
