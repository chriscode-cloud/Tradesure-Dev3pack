"use client";

import dynamic from "next/dynamic";
import { useWallet } from "@solana/wallet-adapter-react";
import { useConnectWallet } from "./ConnectWalletProvider";

const BaseWalletMultiButton = dynamic(() => import("@solana/wallet-adapter-react-ui").then((m) => m.BaseWalletMultiButton), {
  ssr: false,
  loading: () => <div className="h-10 w-36 rounded-full bg-forest/10" />,
});

const LABELS = {
  "change-wallet": "Change wallet",
  connecting: "Connecting...",
  "copy-address": "Copy address",
  copied: "Copied",
  disconnect: "Disconnect",
  "has-wallet": "CONNECT WALLET",
  "no-wallet": "CONNECT WALLET",
} as const;

/** Header button. Disconnected opens the two-step flow; connected shows the wallet menu. */
export function ConnectWalletButton() {
  const { connected } = useWallet();
  const { open } = useConnectWallet();

  if (connected) return <BaseWalletMultiButton labels={LABELS} />;
  return (
    <button type="button" className="wallet-adapter-button" onClick={open}>
      CONNECT WALLET
    </button>
  );
}
