"use client";

import Link from "next/link";
import { formatDate, formatUsdc } from "@/lib/format";
import { SETTLED, type Trade } from "@/lib/types";
import { ChevronRight } from "@/components/Icons";
import { MilestoneProgress, StatusPill } from "./ui";

/** Table/list hybrid: counterparty + progress on the left, money + status on the right. */
export function TradeRow({ trade, sub }: { trade: Trade; sub?: string }) {
  const settled = trade.milestones.filter((m) => SETTLED.includes(m.status)).length;
  const attention = trade.milestones.some((m) => m.status === "Delivered");

  return (
    <Link
      href={`/trade/${trade.address.toBase58()}`}
      className="group flex items-center gap-3 rounded-2xl border border-white/80 bg-white/85 px-4 py-4 shadow-[0_8px_30px_-25px_rgba(23,49,37,0.45)] transition duration-200 hover:-translate-y-0.5 hover:border-forest/25 hover:bg-white sm:gap-4"
    >
      <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-forest-100 text-sm font-semibold text-forest sm:flex" aria-hidden>
        {trade.title.charAt(0).toUpperCase()}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="truncate font-semibold">{trade.title}</p>
          {attention && (
            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky">Needs review</span>
          )}
        </div>
        <p className="mt-0.5 truncate text-xs text-muted">
          {sub ?? `Created ${formatDate(trade.createdAt)}`} · {settled}/{trade.milestones.length} settled
        </p>
        <div className="mt-2 max-w-[240px]">
          <MilestoneProgress settled={settled} total={trade.milestones.length} label="Progress" />
        </div>
      </div>

      <div className="hidden w-28 shrink-0 text-right sm:block">
        <p className="font-mono text-sm font-semibold tabular">{formatUsdc(trade.totalAmount)}</p>
        <p className="text-[11px] text-muted">USDC total</p>
      </div>
      <div className="shrink-0 sm:hidden">
        <p className="font-mono text-xs font-semibold tabular">{formatUsdc(trade.totalAmount)}</p>
      </div>

      <div className="shrink-0">
        <StatusPill status={trade.status} />
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted/70 transition-transform group-hover:translate-x-0.5 group-hover:text-forest" />
    </Link>
  );
}
