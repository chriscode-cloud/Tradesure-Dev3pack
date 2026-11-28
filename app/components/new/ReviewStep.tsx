"use client";

import { formatDate, formatDuration, formatUsdc, shortAddr } from "@/lib/format";
import type { ParsedTrade } from "@/lib/tradeForm";
import { ArrowRight, Check, Shield } from "@/components/Icons";
import { Button, Card, Notice } from "@/components/ui";

export function ReviewStep({
  trade,
  openFlags,
  onBack,
  onSign,
  signing,
  connected,
}: {
  trade: ParsedTrade;
  openFlags: number;
  onBack: () => void;
  onSign: () => void;
  signing: boolean;
  connected: boolean;
}) {
  const reviewText = formatDuration(trade.reviewWindow);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Card className="receipt overflow-hidden rounded-b-none p-0">
        {/* Receipt header: title + hero amount */}
        <div className="p-6 sm:p-7">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-100 text-forest" aria-hidden>
              <Shield className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Trade agreement</p>
              <h2 className="mt-0.5 font-display text-2xl font-semibold tracking-tight sm:text-3xl">{trade.title}</h2>
            </div>
          </div>
          <div className="mt-5 flex items-end justify-between gap-3 rounded-2xl bg-forest px-4 py-4 text-paper">
            <div>
              <p className="text-xs text-paper/70">Total held in escrow</p>
              <p className="font-display text-3xl font-semibold leading-tight sm:text-4xl">{formatUsdc(trade.total)}</p>
            </div>
            <span className="rounded-full bg-paper/15 px-2.5 py-1 text-xs font-semibold">USDC</span>
          </div>
        </div>

        {/* Payment parts */}
        <div className="px-6 pb-5 sm:px-7">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Payment parts</p>
          <ol className="divide-y divide-line rounded-2xl border border-line bg-card">
            {trade.milestones.map((m, i) => (
              <li key={i} className="flex items-start justify-between gap-4 px-4 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    <span className="mr-2 font-mono text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                    {m.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">Deliver by {formatDate(m.deadline)}</p>
                </div>
                <p className="shrink-0 font-mono text-sm font-semibold tabular">{formatUsdc(m.amount)}</p>
              </li>
            ))}
          </ol>
        </div>

        {/* Parties */}
        <div className="border-t border-line px-6 py-5 sm:px-7">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Parties</p>
          <dl className="grid gap-2.5 text-sm sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-paper/70 px-3 py-2.5">
              <dt className="text-muted">Buyer</dt>
              <dd className="font-mono text-xs">{shortAddr(trade.buyer.toBase58(), 6)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl bg-paper/70 px-3 py-2.5">
              <dt className="text-muted">Review window</dt>
              <dd className="font-semibold">{reviewText}</dd>
            </div>
          </dl>
        </div>

        {/* Rules */}
        <div className="border-t border-line bg-paper/50 px-6 py-5 sm:px-7">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">How this trade works</p>
          <ul className="space-y-2 text-sm leading-relaxed text-muted">
            {[
              `The buyer pays the full ${formatUsdc(trade.total)} USDC into escrow before you start.`,
              "Each part is paid to you when the buyer approves your delivery.",
              `If the buyer doesn't approve within ${reviewText} of a delivery, you can claim it automatically.`,
              "If you miss a part's deadline, the buyer can take that part back.",
              "You can cancel for free until the buyer pays.",
            ].map((line) => (
              <li key={line} className="flex gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      {openFlags > 0 && (
        <Notice tone="warn" title={`${openFlags} assistant flag${openFlags === 1 ? "" : "s"} still open`}>
          Make sure you&rsquo;ve checked them. The buyer will see exactly these terms.
        </Notice>
      )}

      <Card>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="secondary" onClick={onBack} className="sm:flex-1">
            Edit terms
          </Button>
          <Button onClick={onSign} loading={signing} className="gap-2 sm:flex-[2]">
            {connected ? "Sign & create trade" : "Connect wallet to sign"}
            {connected && !signing && <ArrowRight className="h-4 w-4" />}
          </Button>
        </div>
        <p className="mt-3 text-center text-xs text-muted">Costs a little SOL for storage (under 0.01), returned when the trade is closed.</p>
      </Card>
    </div>
  );
}
