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
  DisputeRaised: "bg-clay",
  DisputeResolved: "bg-forest",
  TradeCompleted: "bg-forest",
  TradeCancelled: "bg-muted",
  CancelRequested: "bg-marigold",
};

export function Timeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) return <p className="text-sm text-muted">No activity yet. Transactions appear here as they confirm.</p>;
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {events.map((e, i) => (
        <li key={`${e.signature}-${i}`} className="relative">
          <span className={`absolute -left-[1.6rem] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-card ${DOT[e.name] ?? "bg-muted"}`} />
          <p className="text-sm font-medium">{describeEvent(e)}</p>
          <p className="text-xs text-muted">
            {e.blockTime ? formatDate(e.blockTime) : "pending"} ·{" "}
            <a href={explorerTx(e.signature)} target="_blank" rel="noreferrer" className="underline">
              Explorer ↗
            </a>
          </p>
        </li>
      ))}
    </ol>
  );
}
