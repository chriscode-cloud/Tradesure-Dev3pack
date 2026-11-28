"use client";

import { Buffer } from "buffer";
import { useEffect, useMemo, type ReactNode } from "react";
import { createSolanaClient } from "@metamask/connect-solana";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import {
  CoinbaseWalletAdapter,
  PhantomWalletAdapter,
  SolflareWalletAdapter,
  TokenPocketWalletAdapter,
  TorusWalletAdapter,
  TrustWalletAdapter,
} from "@solana/wallet-adapter-wallets";
import { RPC_URL } from "@/lib/config";
import { ConnectWalletProvider } from "./ConnectWalletProvider";
import { ToastProvider } from "./Toast";
import "@solana/wallet-adapter-react-ui/styles.css";

if (typeof window !== "undefined" && !(window as unknown as { Buffer?: unknown }).Buffer) {
  (window as unknown as { Buffer: typeof Buffer }).Buffer = Buffer;
}

export function Providers({ children }: { children: ReactNode }) {
  // MetaMask registers itself through Wallet Standard. It must be registered
  // through Wallet Standard. Do this in the background so wallet discovery
  // never blocks the whole app from rendering (the old gate waited on an
  // extension/network-dependent promise before showing any page).
  useEffect(() => {
    void createSolanaClient({ dapp: { name: "TradeSure", url: window.location.origin } }).catch(() => undefined);
  }, []);

  // Popular Solana wallets. Backpack, MetaMask and other Wallet Standard
  // wallets are discovered automatically and added to this list.
  const wallets = useMemo(
    () => [
      new PhantomWalletAdapter(),
      new SolflareWalletAdapter(),
      new CoinbaseWalletAdapter(),
      new TrustWalletAdapter(),
      new TorusWalletAdapter(),
      new TokenPocketWalletAdapter(),
    ],
    [],
  );

  return (
    <ConnectionProvider endpoint={RPC_URL} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={wallets} autoConnect={false}>
        <ConnectWalletProvider>
          <ToastProvider>{children}</ToastProvider>
        </ConnectWalletProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
