"use client";

import { Buffer } from "buffer";
import { useEffect, useMemo, useState, type ReactNode } from "react";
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
  const [walletsReady, setWalletsReady] = useState(false);

  // MetaMask registers itself through Wallet Standard. It must be registered
  // before WalletProvider mounts so it appears in the wallet picker.
  useEffect(() => {
    let alive = true;
    createSolanaClient({ dapp: { name: "TradeSure", url: window.location.origin } })
      .catch(() => undefined)
      .finally(() => alive && setWalletsReady(true));
    return () => {
      alive = false;
    };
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

  if (!walletsReady) {
    return <div className="flex min-h-screen items-center justify-center bg-paper text-sm text-muted">Loading wallets…</div>;
  }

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
