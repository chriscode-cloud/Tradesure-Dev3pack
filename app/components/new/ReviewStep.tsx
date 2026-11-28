"use client";

import { formatDate, formatDuration, formatUsdc, shortAddr } from "@/lib/format";
import type { ParsedTrade } from "@/lib/tradeForm";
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
    <Card className="receipt mx-auto max-w-xl rounded-b-none">
      <h2 className="font-display text-3xl font-semibold">{trade.title}</h2>
      <p className="mt-1 font-mono text-2xl font-semibold tabular">
        {formatUsdc(trade.total)} <span className="text-sm text-muted">USDC</span>
      </p>

      <div className="dotted-rule my-5" />
      <ol className="space-y-3">
        {trade.milestones.map((m, i) => (
          <li key={i} className="flex items-start justify-between gap-4">
            <div>
              <p className="font-semibold">
                {i + 1}. {m.label}
              </p>
              <p className="text-sm text-muted">Deliver by {formatDate(m.deadline)}</p>
            </div>
            <p className="font-mono tabular">{formatUsdc(m.amount)}</p>
          </li>
        ))}
      </ol>
      <div className="dotted-rule my-5" />

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-muted">Buyer</dt>
        <dd className="font-mono">{shortAddr(trade.buyer.toBase58(), 6)}</dd>
        <dt className="text-muted">Arbitrator</dt>
        <dd className="font-mono">{shortAddr(trade.arbitrator.toBase58(), 6)}</dd>
      </dl>

      <div className="mt-5 rounded-2xl bg-paper-2 p-4">
        <p className="mb-2 text-sm font-semibold">How this trade works</p>
        <ul className="space-y-1.5 text-sm leading-relaxed">
          <li>• The buyer pays the full {formatUsdc(trade.total)} USDC into escrow before you start.</li>
          <li>• Each part is paid to you when the buyer approves your delivery.</li>
          <li>
            • If the buyer doesn&rsquo;t approve or dispute within <strong>{reviewText}</strong> of a delivery, you can claim it automatically.
          </li>
          <li>• If you miss a part&rsquo;s deadline, the buyer can take that part back.</li>
          <li>• If the buyer disputes, the arbitrator decides how to split that part.</li>
          <li>• You can cancel for free until the buyer pays.</li>
        </ul>
      </div>

      {openFlags > 0 && (
        <div className="mt-4">
          <Notice tone="warn" title={`${openFlags} assistant flag${openFlags === 1 ? "" : "s"} still open`}>
            Make sure you&rsquo;ve checked them. The buyer will see exactly these terms.
          </Notice>
        </div>
      )}

      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row">
        <Button variant="secondary" onClick={onBack} className="sm:flex-1">
          Edit terms
        </Button>
        <Button onClick={onSign} loading={signing} disabled={!connected} className="sm:flex-[2]">
          {connected ? "Sign & create trade" : "Connect wallet to sign"}
        </Button>
      </div>
      <p className="mt-3 text-center text-xs text-muted">Costs a little SOL for storage (under 0.01), returned when the trade is closed.</p>
    </Card>
  );
}
