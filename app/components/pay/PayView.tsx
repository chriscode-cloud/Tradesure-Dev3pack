"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { buildFund, usdcBalance } from "@/lib/actions";
import { formatDate, formatUsdc } from "@/lib/format";
import { useChainNow, useProgram, useTrade, useTx } from "@/lib/hooks";
import { plainRules, roleOf } from "@/lib/rules";
import { SellerBadge } from "@/components/SellerBadge";
import { useConnectWallet } from "@/components/ConnectWalletProvider";
import { AlertCircle, ArrowRight, CheckCircle, Clock, Lock, Wallet } from "@/components/Icons";
import { Address, Button, Card, Loading, Notice, PageShell, StatusPill } from "@/components/ui";

export function PayView({ address }: { address: string }) {
  const { trade, stats, loading, error, missing } = useTrade(address);
  const wallet = useWallet();
  const { connection } = useConnection();
  const { open, authenticated } = useConnectWallet();
  const program = useProgram();
  const now = useChainNow();
  const { run, pending } = useTx();
  const [balance, setBalance] = useState<bigint | null>(null);

  const role = trade ? roleOf(trade, wallet.publicKey) : "viewer";

  useEffect(() => {
    if (!trade || !wallet.publicKey) return setBalance(null);
    usdcBalance(connection, wallet.publicKey, trade.mint).then(setBalance).catch(() => setBalance(null));
  }, [trade, wallet.publicKey, connection]);

  if (loading) return <Loading />;
  if (error)
    return (
      <PageShell narrow>
        <Notice tone="error" title="Couldn't load this payment request">{error}</Notice>
      </PageShell>
    );
  if (missing || !trade)
    return (
      <PageShell narrow>
        <Notice tone="warn" title="Trade not found">
          This trade doesn&rsquo;t exist on the network, or the seller cancelled it. Ask the seller for a new link.
        </Notice>
      </PageShell>
    );

  const firstDeadline = trade.milestones[0]?.deadline ?? 0;
  const expired = trade.status === "Created" && now >= firstDeadline;
  const shortBalance = balance !== null && balance < trade.totalAmount;

  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:pb-16">
      {/* Checkout header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Payment request</p>
        <StatusPill status={trade.status} />
      </div>

      {/* Receipt: title + hero amount, then progressively more detail. */}
      <Card className="receipt overflow-hidden p-0">
        <div className="bg-forest p-6 text-paper sm:p-7">
          <h1 className="font-display text-2xl font-semibold leading-tight sm:text-3xl">{trade.title}</h1>
          <p className="mt-4 text-xs text-paper/70">Total held in escrow</p>
          <p className="mt-1 font-display text-4xl font-semibold leading-none sm:text-5xl">
            {formatUsdc(trade.totalAmount)} <span className="text-lg font-medium text-paper/70">USDC</span>
          </p>
        </div>

        <div className="p-6 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">Requested by</p>
              <p className="mt-0.5 text-sm font-semibold">The seller</p>
            </div>
            <SellerBadge stats={stats} wallet={trade.seller.toBase58()} />
          </div>

          <div className="dotted-rule my-5" />
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Paid in {trade.milestones.length} part{trade.milestones.length > 1 ? "s" : ""}
          </p>
          <ol className="divide-y divide-line rounded-2xl border border-line">
            {trade.milestones.map((m) => (
              <li key={m.index} className="flex items-start justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    <span className="mr-2 font-mono text-xs text-muted">{String(m.index + 1).padStart(2, "0")}</span>
                    {m.label || `Part ${m.index + 1}`}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">Delivered by {formatDate(m.deadline)}</p>
                </div>
                <p className="shrink-0 font-mono text-sm font-semibold tabular">{formatUsdc(m.amount)}</p>
              </li>
            ))}
          </ol>

          <div className="dotted-rule my-5" />
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted">What you&rsquo;re protected by</p>
          <ul className="space-y-2 text-sm leading-relaxed text-muted">
            {plainRules(trade).map((rule) => (
              <li key={rule} className="flex gap-2.5">
                <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
                <span>{rule}</span>
              </li>
            ))}
          </ul>

          <div className="mt-5 space-y-2.5 rounded-2xl bg-paper/70 p-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">Seller</span> <Address value={trade.seller.toBase58()} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">You (buyer)</span> <Address value={trade.buyer.toBase58()} />
            </div>
          </div>
        </div>
      </Card>

      {/* Payment action: one primary CTA with honest state below it. */}
      <div className="mt-5 space-y-3">
        {trade.status !== "Created" ? (
          <>
            <Notice tone="success" title={trade.status === "Funded" ? "Escrow is funded" : `Trade ${trade.status.toLowerCase()}`}>
              Follow deliveries and approve payments on the trade page.
            </Notice>
            <Link href={`/trade/${trade.address.toBase58()}`} className="block">
              <Button size="lg" className="w-full gap-2">Open trade <ArrowRight className="h-4 w-4" /></Button>
            </Link>
          </>
        ) : expired ? (
          <Notice tone="warn" title="This request has expired">
            The first delivery deadline has passed. Ask the seller to create a new trade.
          </Notice>
        ) : !authenticated ? (
          <>
            <Button size="lg" className="w-full gap-2" onClick={open}>
              <Wallet className="h-4 w-4" /> {wallet.publicKey ? "Sign in with Solana to pay" : "Connect wallet to pay"}
            </Button>
            <p className="text-center text-xs text-muted">
              {wallet.publicKey
                ? "You’ll review the terms on the next step before signing."
                : "Connect your wallet, then approve one message to verify it."}
            </p>
          </>
        ) : role !== "buyer" ? (
          <Notice tone="warn" title="This request is for a different wallet">
            Switch to the buyer wallet ending in <span className="font-mono">{trade.buyer.toBase58().slice(-4)}</span> in your wallet app.
          </Notice>
        ) : (
          <>
            {balance !== null && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3 text-sm">
                <span className="text-muted">Your USDC balance</span>
                <span className={`font-mono font-semibold tabular ${shortBalance ? "text-clay" : "text-forest"}`}>{formatUsdc(balance)}</span>
              </div>
            )}
            {shortBalance && (
              <Notice tone="warn" title="Not enough USDC">
                You have {formatUsdc(balance!)} USDC; this trade needs {formatUsdc(trade.totalAmount)}.{" "}
                <a className="font-semibold underline" href="https://faucet.circle.com" target="_blank" rel="noreferrer">
                  Get USDC from faucet ↗
                </a>
              </Notice>
            )}
            <Button size="lg" className="w-full gap-2" disabled={shortBalance} loading={pending === "fund"} onClick={() => run("fund", "Escrow funded", () => buildFund(program, trade))}>
              <Lock className="h-4 w-4" /> Fund escrow · {formatUsdc(trade.totalAmount)} USDC
            </Button>
            <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted">
              <Clock className="h-3.5 w-3.5" /> The money goes into the TradeSure vault, not to the seller.
            </p>
          </>
        )}
      </div>

      {trade.status === "Funded" && (
        <p className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-muted">
          <AlertCircle className="h-3.5 w-3.5" /> Everything here is enforced by the Solana program, not by a person.
        </p>
      )}
    </main>
  );
}
