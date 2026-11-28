"use client";

import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { buildAcceptCancel, buildCancel, buildCloseTrade, buildRequestCancel } from "@/lib/actions";
import { explorerAddress } from "@/lib/config";
import { formatDate, formatDuration, formatUsdc } from "@/lib/format";
import { useChainNow, useProgram, useTrade, useTx } from "@/lib/hooks";
import { canRequestCancel, roleOf } from "@/lib/rules";
import { SETTLED } from "@/lib/types";
import { SellerBadge } from "@/components/SellerBadge";
import { ShareLink } from "@/components/ShareLink";
import { AlertCircle, ArrowRight, Clock, Shield, Wallet } from "@/components/Icons";
import { Address, Button, Card, EmptyState, Loading, MilestoneProgress, Notice, PageShell, Stat, StatusPill } from "@/components/ui";
import { MilestoneCard } from "./MilestoneCard";
import { Timeline } from "./Timeline";

const ROLE_TEXT = { seller: "You are the seller", buyer: "You are the buyer", viewer: "Viewing as a visitor" } as const;

export function TradeView({ address }: { address: string }) {
  const { trade, events, deliveries, stats, loading, error, missing } = useTrade(address);
  const wallet = useWallet();
  const program = useProgram();
  const now = useChainNow();
  const { run, pending } = useTx();

  if (loading) return <Loading />;
  if (error)
    return (
      <PageShell narrow>
        <Notice tone="error" title="Couldn't load this trade">{error}</Notice>
      </PageShell>
    );

  if (missing || !trade) {
    return (
      <PageShell narrow>
        <Notice tone="info" title={events.length ? "This trade is closed" : "Trade not found"}>
          {events.length
            ? "The trade account was closed and its storage fee returned. Its history stays on Solana:"
            : "Check the link. No trade exists at this address."}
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
  const settled = trade.milestones.filter((m) => SETTLED.includes(m.status)).length;
  const cancelBy = trade.cancelRequestedBy;
  const party = role === "seller" || role === "buyer";

  return (
    <main className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:px-8 lg:pb-16">
      {/* Header: status + role on one line, then the title. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <StatusPill status={trade.status} />
        <span className="text-xs font-medium text-muted">{ROLE_TEXT[role]}</span>
        <span className="ml-auto font-mono text-[11px] text-muted">Created {formatDate(trade.createdAt)}</span>
      </div>
      <h1 className="mt-3 font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{trade.title}</h1>

      {/* KPI strip: the money story at a glance. */}
      <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Trade summary">
        <Stat label="Total escrow" value={`${formatUsdc(trade.totalAmount)}`} sub="USDC agreed" />
        <Stat label="Still in escrow" value={formatUsdc(inVault)} sub={trade.status === "Created" ? "Buyer hasn't funded yet" : "Held by the program"} />
        <Stat label="Paid to seller" value={formatUsdc(released)} sub={`${settled} of ${trade.milestones.length} parts settled`} />
        <Stat label="Review window" value={formatDuration(trade.reviewWindow)} sub="Auto-release after this" />
      </section>

      {trade.status === "Funded" && (
        <div className="mt-4 max-w-sm">
          <MilestoneProgress settled={settled} total={trade.milestones.length} label="Overall progress" />
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        {/* Main column: what needs doing + the parts. */}
        <div className="space-y-5">
          {trade.status === "Created" && role === "seller" && (
            <Card className="border-sky/30 bg-sky-100/30">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky"><Wallet className="h-5 w-5" /></span>
                <div>
                  <h2 className="font-display text-lg font-semibold">Waiting for the buyer to pay</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">Share the payment link. You&rsquo;ll see the status change here the moment they fund it.</p>
                </div>
              </div>
              <div className="mt-4">
                <ShareLink trade={trade.address.toBase58()} title={trade.title} total={formatUsdc(trade.totalAmount)} />
              </div>
              <Button variant="ghost" size="sm" className="mt-3" loading={pending === "cancel"} onClick={() => run("cancel", "Trade cancelled", () => buildCancel(program, trade))}>
                Cancel this trade
              </Button>
            </Card>
          )}
          {trade.status === "Created" && role === "buyer" && (
            <Card className="border-sky/30 bg-sky-100/30">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">Ready for your payment</h2>
                  <p className="mt-1 text-sm text-muted">The seller is waiting for {formatUsdc(trade.totalAmount)} USDC in escrow.</p>
                </div>
                <Link href={`/pay/${trade.address.toBase58()}`}>
                  <Button className="gap-2">Review &amp; pay <ArrowRight className="h-4 w-4" /></Button>
                </Link>
              </div>
            </Card>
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

          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-tight">Payment parts</h2>
                <p className="mt-0.5 text-sm text-muted">Deliver, approve or reclaim each part on its own.</p>
              </div>
              <span className="font-mono text-xs text-muted">{settled}/{trade.milestones.length} settled</span>
            </div>
            {trade.milestones.length === 0 ? (
              <EmptyState title="No parts yet" description="The seller hasn't added any payment parts." />
            ) : (
              <div className="space-y-3">
                {trade.milestones.map((m) => (
                  <MilestoneCard key={m.index} trade={trade} m={m} role={role} now={now} delivery={deliveries.get(m.index)} />
                ))}
              </div>
            )}
          </section>

          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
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

        {/* Sidebar: persistent context, then detail. */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <SellerBadge stats={stats} wallet={trade.seller.toBase58()} you={role === "seller"} />
          <Card>
            <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold">
              <Shield className="h-4 w-4 text-forest" /> Parties
            </h2>
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Seller</dt><dd><Address value={trade.seller.toBase58()} /></dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Buyer</dt><dd><Address value={trade.buyer.toBase58()} /></dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-line pt-2.5">
                <dt className="text-muted">Trade account</dt>
                <dd>
                  <a href={explorerAddress(trade.address.toBase58())} target="_blank" rel="noreferrer" className="text-xs font-semibold text-forest underline decoration-forest/30 underline-offset-2 hover:decoration-forest">
                    Explorer ↗
                  </a>
                </dd>
              </div>
            </dl>
          </Card>
          <Card>
            <h2 className="mb-4 flex items-center gap-2 font-display text-lg font-semibold">
              <Clock className="h-4 w-4 text-forest" /> Activity
            </h2>
            <Timeline events={events} />
          </Card>
          {trade.status === "Funded" && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-paper/60 px-4 py-3 text-xs leading-relaxed text-muted">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
              <span>All decisions are made by the program from the chain clock. Nobody can move funds outside these rules.</span>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
