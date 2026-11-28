"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { BrandLink } from "@/components/Brand";
import { ConnectWalletButton } from "@/components/ConnectWalletButton";
import { ChevronRight, Home, List, Plus, Shield, User } from "@/components/Icons";
import { useConnectWallet } from "@/components/ConnectWalletProvider";
import { CLUSTER } from "@/lib/config";
import { shortAddr } from "@/lib/format";

const SidebarIcon = { "/": Home, "/new": Plus, "/dashboard": List } as const;

function labelFor(path: string | null) {
  if (!path || path === "/") return "Workspace";
  if (path.startsWith("/new")) return "New trade";
  if (path.startsWith("/dashboard")) return "My trades";
  if (path.startsWith("/trade")) return "Trade details";
  if (path.startsWith("/pay")) return "Payment";
  if (path.startsWith("/profile")) return "Seller profile";
  if (path.startsWith("/terms")) return "Terms";
  if (path.startsWith("/privacy")) return "Privacy";
  return "TradeSure";
}

/**
 * Signed-in app chrome. Marketing pages keep the public header; once the
 * backend confirms the session the product gets a sidebar + slim topbar shell
 * and a thumb-friendly bottom bar on mobile. Children render their own <main>.
 */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const { publicKey } = useWallet();
  const { authenticated } = useConnectWallet();
  const path = usePathname();
  const router = useRouter();
  const wasAuthenticated = useRef(authenticated);

  // The app shell needs a verified backend session, not just a connected
  // wallet. Losing that session (sign-out or wallet disconnect) goes home.
  useEffect(() => {
    if (wasAuthenticated.current && !authenticated) router.replace("/");
    wasAuthenticated.current = authenticated;
  }, [authenticated, router]);

  if (!authenticated) return <>{children}</>;

  const address = publicKey?.toBase58() ?? "";
  const links = [
    { href: "/", label: "Workspace", icon: SidebarIcon["/"] },
    { href: "/new", label: "New trade", icon: SidebarIcon["/new"] },
    { href: "/dashboard", label: "My trades", icon: SidebarIcon["/dashboard"] },
    { href: `/profile/${address}`, label: "Profile", icon: User },
  ];

  const isActive = (href: string) => (href === "/" ? path === "/" : path?.startsWith(href.split("/")[1] === "profile" ? "/profile" : href));

  return (
    <div className="min-h-dvh lg:pl-60">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-card px-4 py-5 lg:flex">
        <div className="px-2">
          <BrandLink />
        </div>

        <nav className="mt-8 space-y-1" aria-label="Main navigation">
          {links.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={label}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition ${
                  active ? "bg-forest-100 text-forest" : "text-muted hover:bg-paper-2 hover:text-ink"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                {label}
                {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-forest" aria-hidden />}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-3">
          <div className="rounded-2xl border border-line bg-paper/60 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-forest">
              <Shield className="h-4 w-4" />
              Network
            </div>
            <p className="mt-1 text-xs capitalize text-muted">{CLUSTER} · escrow by program</p>
          </div>
          <div className="rounded-2xl border border-line bg-paper/60 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Connected wallet</p>
            <p className="mt-1 font-mono text-xs text-ink">{shortAddr(address, 6)}</p>
            <div className="mt-2.5">
              <ConnectWalletButton placement="top" />
            </div>
          </div>
          <div className="flex gap-3 px-2 text-[11px] font-medium text-muted">
            <Link href="/terms" className="hover:text-forest hover:underline">Terms</Link>
            <Link href="/privacy" className="hover:text-forest hover:underline">Privacy</Link>
          </div>
        </div>
      </aside>

      {/* Slim topbar */}
      <div className="sticky top-0 z-20 border-b border-line/80 bg-paper/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className="hidden font-medium text-muted sm:inline">TradeSure</span>
            <ChevronRight className="hidden h-3.5 w-3.5 text-muted/60 sm:inline" />
            <span className="truncate font-semibold">{labelFor(path)}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-line bg-card px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-forest" />
              {CLUSTER}
            </span>
            <Link href={`/profile/${address}`} className="hidden h-9 w-9 items-center justify-center rounded-full border border-line bg-card text-forest transition hover:border-forest/40 sm:inline-flex" aria-label="View your profile">
              <User className="h-4 w-4" />
            </Link>
            <div className="w-36 lg:hidden sm:w-40">
              <ConnectWalletButton placement="bottom" />
            </div>
          </div>
        </div>
      </div>

      {children}

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-line bg-card/95 px-2 pb-[max(env(safe-area-inset-bottom),0.35rem)] pt-1.5 backdrop-blur lg:hidden" aria-label="Mobile navigation">
        {links.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-w-[4.5rem] flex-col items-center gap-0.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold transition ${
                active ? "bg-forest-100 text-forest" : "text-muted"
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
