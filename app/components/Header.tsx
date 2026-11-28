"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { IS_PLACEHOLDER_PROGRAM } from "@/lib/config";
import { APP_NAV, PRODUCT_NAV } from "@/lib/nav";
import { BrandLink } from "@/components/Brand";
import { ConnectWalletButton } from "@/components/ConnectWalletButton";

export function Header() {
  const path = usePathname();
  const { connected } = useWallet();
  const nav = connected ? APP_NAV : PRODUCT_NAV;

  return (
    <>
      {IS_PLACEHOLDER_PROGRAM && (
        <div className="border-b border-marigold/25 bg-marigold-100 px-4 py-1.5 text-center text-[11px] font-medium leading-relaxed text-[#7a4f08] sm:text-xs">
          <span className="font-semibold">Preview build.</span> Program not connected yet — set <code className="rounded bg-white/50 px-1 py-0.5 font-mono text-[0.9em]">NEXT_PUBLIC_PROGRAM_ID</code> from the backend team. Drafting works; signing will fail.
        </div>
      )}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[4.25rem] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <BrandLink />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {nav.map((n) => {
              const active = connected && path?.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-full px-3.5 py-2 text-sm font-medium transition ${active ? "bg-forest-100 text-forest shadow-sm" : "text-muted hover:bg-forest-100/50 hover:text-ink"}`}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-line bg-card/70 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-forest" />
              Solana
            </span>
            <ConnectWalletButton />
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-line/60 px-3 pb-2 pt-1.5 md:hidden" aria-label="Mobile navigation">
          {nav.map((n) => {
            const active = connected && path?.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition ${active ? "bg-forest-100 text-forest" : "text-muted"}`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
      </header>
    </>
  );
}
