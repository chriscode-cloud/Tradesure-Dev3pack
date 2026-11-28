"use client";

import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { buildAcceptCancel, buildCancel, buildCloseTrade, buildRequestCancel } from "@/lib/actions";
import { explorerAddress } from "@/lib/config";
import { formatDuration, formatUsdc } from "@/lib/format";
import { useChainNow, useProgram, useTrade, useTx } from "@/lib/hooks";
import { canRequestCancel, roleOf } from "@/lib/rules";
import { SETTLED } from "@/lib/types";
import { SellerBadge } from "@/components/SellerBadge";
import { ShareLink } from "@/components/ShareLink";
import { Address, Button, Card, Loading, Notice, PageShell, TradeBadge } from "@/components/ui";
import { MilestoneCard } from "./MilestoneCard";
import { Timeline } from "./Timeline";

const ROLE_TEXT = { seller: "You are the seller", buyer: "You are the buyer", arbitrator: "You are the arbitrator", viewer: "Viewing" } as const;

export function TradeView({ address }: { address: string }) {
  const { trade, events, deliveries, stats, loading, error, missing } = useTrade(address);
  const wallet = useWallet();
  const program = useProgram();
  const now = useChainNow();
  const { run, pending } = useTx();

  if (loading) return <Loading />;
  if (error) return <PageShell narrow><Notice tone="error" title="Couldn't load this trade">{error}</Notice></PageShell>;

  if (missing || !trade) {
    // Closed accounts (cancelled or closed after completion) still have history.
    return (
      <PageShell narrow>
        <Notice tone="info" title={events.length ? "This trade is closed" : "Trade not found"}>
          {events.length ? "The trade account was closed and its storage fee returned. Its history stays on Solana:" : "Check the link. No trade exists at this address."}
        </Notice>
        {events.length > 0 && (
          <Card className="mt-4">
            <Timeline events={events} />
          </Card>
        )}
      </PageShell>
    );
  }

  const role = roleOf(trade, wallet.publicKey);
  const me = wallet.publicKey;
  const released = trade.milestones.filter((m) => m.status === "Released").reduce((a, m) => a + m.amount, 0n);
  const inVault = trade.milestones.filter((m) => !SETTLED.includes(m.status)).reduce((a, m) => a + m.amount, 0n);
  const cancelBy = trade.cancelRequestedBy;
  const party = role === "seller" || role === "buyer";

  return (
    <PageShell>
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <TradeBadge status={trade.status} />
              <span className="text-xs font-medium text-muted">{ROLE_TEXT[role]}</span>
            </div>
            <h1 className="mt-2 font-display text-4xl font-semibold leading-tight tracking-tight">{trade.title}</h1>
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <span>
                <span className="text-muted">Total </span>
                <span className="font-mono font-semibold">{formatUsdc(trade.totalAmount)} USDC</span>
              </span>
              {trade.status !== "Created" && (
                <>
                  <span>
                    <span className="text-muted">In escrow </span>
                    <span className="font-mono font-semibold">{formatUsdc(inVault)}</span>
                  </span>
                  <span>
                    <span className="text-muted">Paid out </span>
                    <span className="font-mono font-semibold">{formatUsdc(released)}</span>
                  </span>
                </>
              )}
              <span>
                <span className="text-muted">Review time </span>
                {formatDuration(trade.reviewWindow)}
              </span>
            </div>
          </div>

          {trade.status === "Created" && role === "seller" && (
            <Card>
              <h2 className="font-display text-lg font-semibold">Waiting for the buyer to pay</h2>
              <p className="mb-4 text-sm text-muted">Share the payment link. You&rsquo;ll see the status change here the moment they fund it.</p>
              <ShareLink trade={trade.address.toBase58()} title={trade.title} total={formatUsdc(trade.totalAmount)} />
              <Button variant="ghost" size="sm" className="mt-3" loading={pending === "cancel"} onClick={() => run("cancel", "Trade cancelled", () => buildCancel(program, trade))}>
                Cancel this trade
              </Button>
            </Card>
          )}
          {trade.status === "Created" && role === "buyer" && (
            <Notice tone="info" title="Ready for your payment">
              <Link className="underline" href={`/pay/${trade.address.toBase58()}`}>
                Review the terms and fund the escrow →
              </Link>
            </Notice>
          )}

          {cancelBy && trade.status === "Funded" && (
            <Notice tone="warn" title="Cancellation requested">
              {me && cancelBy.equals(me) ? (
                "Waiting for the other party to accept. Undelivered parts will be refunded to the buyer."
              ) : party ? (
                <span className="flex flex-wrap items-center gap-2">
                  The other party wants to cancel. All undelivered parts go back to the buyer.
                  <Button size="sm" loading={pending === "accept"} onClick={() => run("accept", "Trade cancelled and refunded", () => buildAcceptCancel(program, trade, me!))}>
                    Accept cancellation
                  </Button>
                </span>
              ) : (
                "One party asked to cancel."
              )}
            </Notice>
          )}

          <div className="space-y-4">
            {trade.milestones.map((m) => (
              <MilestoneCard key={m.index} trade={trade} m={m} role={role} now={now} delivery={deliveries.get(m.index)} />
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {party && canRequestCancel(trade) && !cancelBy && (
              <Button variant="ghost" size="sm" loading={pending === "request"} onClick={() => run("request", "Cancellation requested", () => buildRequestCancel(program, trade, me!))}>
                Ask to cancel and refund
              </Button>
            )}
            {role === "seller" && trade.status === "Completed" && (
              <Button variant="secondary" size="sm" loading={pending === "close"} onClick={() => run("close", "Trade closed, storage fee returned", () => buildCloseTrade(program, trade))}>
                Close trade &amp; reclaim SOL
              </Button>
            )}
          </div>
        </div>

        <aside className="space-y-5">
          <SellerBadge stats={stats} wallet={trade.seller.toBase58()} you={role === "seller"} />
          <Card>
            <h2 className="mb-3 font-display text-lg font-semibold">Parties</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-muted">Seller</span> <Address value={trade.seller.toBase58()} />
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">Buyer</span> <Address value={trade.buyer.toBase58()} />
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">Arbitrator</span> <Address value={trade.arbitrator.toBase58()} />
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted">Trade account</span>
                <a href={explorerAddress(trade.address.toBase58())} target="_blank" rel="noreferrer" className="text-xs underline">
                  Explorer ↗
                </a>
              </div>
            </div>
          </Card>
          <Card>
            <h2 className="mb-4 font-display text-lg font-semibold">Activity</h2>
            <Timeline events={events} />
          </Card>
        </aside>
      </div>
    </PageShell>
  );
}
