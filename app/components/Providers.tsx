"use client";

import { Buffer } from "buffer";
import { useMemo, type ReactNode } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { RPC_URL } from "@/lib/config";
import { ConnectWalletProvider } from "./ConnectWalletProvider";
import { ToastProvider } from "./Toast";
import "@solana/wallet-adapter-react-ui/styles.css";

if (typeof window !== "undefined" && !(window as unknown as { Buffer?: unknown }).Buffer) {
  (window as unknown as { Buffer: typeof Buffer }).Buffer = Buffer;
}

export function Providers({ children }: { children: ReactNode }) {
  // Phantom and Solflare register themselves through the Wallet Standard,
  // so no adapter packages are needed here.
  const wallets = useMemo(() => [], []);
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
