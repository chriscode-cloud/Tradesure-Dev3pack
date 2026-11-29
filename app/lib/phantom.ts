import type { Connection, Transaction, VersionedTransaction } from "@solana/web3.js";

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
): Promise<string | null> {
  const phantom = getPhantomProvider();
  if (!phantom) return null;
  const current = phantom.publicKey?.toString();
  if (current && current !== expectedAddress) return null;

  if (typeof phantom.signTransaction === "function") {
    const signed = await phantom.signTransaction(transaction);
    return connection.sendRawTransaction(signed.serialize(), { preflightCommitment: "confirmed" });
  }
  if (typeof phantom.signAndSendTransaction === "function") {
    const result = await phantom.signAndSendTransaction(transaction, connection);
    return typeof result.signature === "string" ? result.signature : null;
  }
  return null;
}
