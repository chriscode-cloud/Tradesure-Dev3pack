"use client";

import Link from "next/link";
import { formatUsdc } from "@/lib/format";
import { reliability } from "@/lib/rules";
import type { SellerStats } from "@/lib/types";
import { ChevronRight, Shield } from "@/components/Icons";

/** Compact trust badge from onchain SellerStats, linking to the full profile. */
export function SellerBadge({ stats, wallet, you }: { stats: SellerStats | null; wallet: string; you?: boolean }) {
  const r = stats ? reliability(stats) : null;
  const hasHistory = !!stats && stats.tradesCreated > 0;
  return (
    <Link
      href={`/profile/${wallet}`}
      className="group inline-flex max-w-full items-center gap-3 rounded-2xl border border-line bg-card px-3.5 py-2.5 transition hover:border-forest/40 hover:shadow-card"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-forest-100 text-forest">
        <Shield className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 text-left">
        <span className="block text-[11px] font-medium text-muted">{you ? "Your onchain record" : "Seller's onchain record"}</span>
        <span className="block truncate text-sm font-semibold">
          {hasHistory ? (
            <>
              {stats.tradesCompleted} completed · {formatUsdc(stats.volumeReleased, 0)} USDC paid
              {r !== null && ` · ${Math.round(r * 100)}% delivered`}
            </>
          ) : (
            "New seller, no trades yet"
          )}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-forest" />
    </Link>
  );
}
