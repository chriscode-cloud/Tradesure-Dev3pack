"use client";

import Link from "next/link";
import { formatUsdc } from "@/lib/format";
import { reliability } from "@/lib/rules";
import type { SellerStats } from "@/lib/types";

/** Compact trust badge from onchain SellerStats, linking to the full profile. */
export function SellerBadge({ stats, wallet, you }: { stats: SellerStats | null; wallet: string; you?: boolean }) {
  const r = stats ? reliability(stats) : null;
  return (
    <Link href={`/profile/${wallet}`} className="inline-flex items-center gap-3 rounded-2xl border border-line bg-card px-3.5 py-2.5 transition hover:border-forest/40">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-forest-100 text-sm font-bold text-forest">✓</span>
      <span className="text-left">
        <span className="block text-xs font-medium text-muted">{you ? "Your onchain record" : "Seller's onchain record"}</span>
        {stats && stats.tradesCreated > 0 ? (
          <span className="block text-sm font-semibold">
            {stats.tradesCompleted} completed · {formatUsdc(stats.volumeReleased, 0)} USDC paid
            {r !== null && ` · ${Math.round(r * 100)}% delivered`}
            {stats.disputes > 0 ? ` · ${stats.disputes} dispute${stats.disputes === 1 ? "" : "s"}` : " · 0 disputes"}
          </span>
        ) : (
          <span className="block text-sm font-semibold">New seller, no trades yet</span>
        )}
      </span>
    </Link>
  );
}
