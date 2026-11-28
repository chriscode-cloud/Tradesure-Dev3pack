"use client";

import { explorerTx } from "@/lib/config";
import { formatDate } from "@/lib/format";
import { describeEvent } from "@/lib/timeline";
import type { TimelineEvent } from "@/lib/types";

const DOT: Record<string, string> = {
  TradeCreated: "bg-muted",
  TradeFunded: "bg-sky",
  DeliverySubmitted: "bg-sky",
  MilestoneReleased: "bg-forest",
  MilestoneRefunded: "bg-marigold",
  TradeCompleted: "bg-forest",
  TradeCancelled: "bg-muted",
  CancelRequested: "bg-marigold",
};

export function Timeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0)
    return (
      <p className="rounded-xl border border-dashed border-line bg-paper/50 px-3.5 py-3 text-sm text-muted">
        No activity yet. Transactions appear here as they confirm.
      </p>
    );
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {events.map((e, i) => (
        <li key={`${e.signature}-${i}`} className="relative">
          <span className={`absolute -left-[1.6rem] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-card ${DOT[e.name] ?? "bg-muted"}`} aria-hidden />
          <p className="text-sm font-medium leading-snug">{describeEvent(e)}</p>
          <p className="mt-0.5 text-xs text-muted">
            {e.blockTime ? formatDate(e.blockTime) : "pending"} ·{" "}
            <a href={explorerTx(e.signature)} target="_blank" rel="noreferrer" className="font-medium underline decoration-line underline-offset-2 hover:decoration-forest">
              View on explorer ↗
            </a>
          </p>
        </li>
      ))}
    </ol>
  );
}
