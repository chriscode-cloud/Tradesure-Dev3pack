"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { copyText } from "@/lib/clipboard";
import { shortAddr } from "@/lib/format";
import { ChevronRight, ExternalLink, Wallet } from "./Icons";
import { useConnectWallet } from "./ConnectWalletProvider";

/**
 * Connected state uses our own popover instead of the adapter dropdown: the
 * adapter always opens downwards, which puts the menu off-screen when the
 * button sits at the bottom of the fixed sidebar.
 */
function AccountMenu({ placement }: { placement: "top" | "bottom" }) {
  const { publicKey, wallet } = useWallet();
  const { signOut, signingOut } = useConnectWallet();
  const [open, setOpen] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const root = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const address = publicKey?.toBase58() ?? "";
  const inDarkSidebar = placement === "top";

  return (
    <div ref={root} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2.5 text-left transition focus-visible:ring-2 ${inDarkSidebar ? "border-white/10 bg-white/[0.06] hover:border-white/20 hover:bg-white/[0.1] focus-visible:ring-[#a8d779]/50" : "border-line bg-white shadow-sm hover:border-forest/30 hover:bg-forest-100/50 focus-visible:ring-forest/30"}`}
      >
        <span className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${inDarkSidebar ? "bg-[#c3e8a0]/15 text-[#c3e8a0]" : "bg-forest-100 text-forest"}`}>
          <Wallet className="h-4 w-4" />
          <span className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 ${inDarkSidebar ? "border-[#102f26]" : "border-white"} bg-[#76ad47]`} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-[10px] font-semibold uppercase tracking-wide ${inDarkSidebar ? "text-white/45" : "text-muted"}`}>Connected</span>
          <span className={`block truncate font-mono text-xs ${inDarkSidebar ? "text-white" : "text-ink"}`}>{shortAddr(address, 5)}</span>
        </span>
        <ChevronRight className={`h-4 w-4 shrink-0 ${inDarkSidebar ? "text-white/45" : "text-muted"} transition-transform ${open ? "rotate-90" : ""}`} aria-hidden />
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute right-0 z-50 max-h-[calc(100dvh-6rem)] w-[min(15rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-line bg-card p-1.5 text-ink shadow-[0_24px_60px_-22px_rgba(12,39,30,0.55)] ${
            placement === "top" ? "bottom-full mb-2" : "top-full mt-2"
          }`}
        >
          <div className="border-b border-line px-3 py-2.5">
            <p className="text-[11px] font-semibold text-muted">{wallet?.adapter.name ?? "Wallet"}</p>
            <p className="mt-0.5 break-all font-mono text-[11px] text-ink" title={address}>{address}</p>
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={async () => {
              const ok = await copyText(address);
              setCopyState(ok ? "copied" : "failed");
              setTimeout(() => setCopyState("idle"), 1600);
            }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition hover:bg-paper-2"
          >
            <Wallet className={`h-4 w-4 ${copyState === "failed" ? "text-clay" : "text-forest"}`} />
            {copyState === "copied" ? "Address copied" : copyState === "failed" ? "Copy failed" : "Copy address"}
          </button>

          <Link
            href={`/profile/${address}`}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition hover:bg-paper-2"
          >
            <ExternalLink className="h-4 w-4 text-forest" />
            View my profile
          </Link>

          <div className="my-1 border-t border-line" />
          <button
            type="button"
            role="menuitem"
            disabled={signingOut}
            onClick={() => {
              setOpen(false);
              void signOut();
            }}
            className="flex w-full items-center gap-2.5 rounded-xl bg-clay-100/60 px-3 py-2.5 text-left text-sm font-semibold text-clay transition hover:bg-clay-100 disabled:opacity-60"
          >
            <ExternalLink className="h-4 w-4" />
            {signingOut ? "Signing out…" : "Disconnect wallet"}
          </button>
        </div>
      )}
    </div>
  );
}

/** A verified backend session opens the account menu; everything else opens sign-in. */
export function ConnectWalletButton({ placement = "bottom" }: { placement?: "top" | "bottom" }) {
  const { publicKey } = useWallet();
  const { open, authenticated } = useConnectWallet();

  if (authenticated) return <AccountMenu placement={placement} />;
  return (
    <button type="button" className="wallet-adapter-button" onClick={open}>
      {publicKey ? "SIGN IN" : "CONNECT WALLET"}
    </button>
  );
}
