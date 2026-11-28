"use client";

import Link from "next/link";
import { formatDate, formatUsdc } from "@/lib/format";
import { SETTLED, type Trade } from "@/lib/types";
import { TradeBadge } from "./ui";

export function TradeRow({ trade, sub }: { trade: Trade; sub?: string }) {
  const settled = trade.milestones.filter((m) => SETTLED.includes(m.status)).length;
  const attention = trade.milestones.some((m) => m.status === "Delivered" || m.status === "Disputed");
  return (
    <Link
      href={`/trade/${trade.address.toBase58()}`}
      className="flex items-center gap-4 rounded-2xl border border-line/90 bg-card px-4 py-4 shadow-card transition hover:-translate-y-0.5 hover:border-forest/35 hover:shadow-lift"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{trade.title}</p>
        <p className="text-xs text-muted">
          {sub ?? `Created ${formatDate(trade.createdAt)}`} · {settled}/{trade.milestones.length} parts settled
          {attention && <span className="ml-1.5 font-semibold text-sky">· needs review</span>}
        </p>
      </div>
      <p className="hidden font-mono text-sm tabular sm:block">{formatUsdc(trade.totalAmount)}</p>
      <TradeBadge status={trade.status} />
    </Link>
  );
}
