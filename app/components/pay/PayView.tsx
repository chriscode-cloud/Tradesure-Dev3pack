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
import { Address, Button, Loading, Notice, PageShell, TradeBadge } from "@/components/ui";

export function PayView({ address }: { address: string }) {
  const { trade, stats, loading, error, missing } = useTrade(address);
  const wallet = useWallet();
  const { connection } = useConnection();
  const { open } = useConnectWallet();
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
  if (error) return <PageShell narrow><Notice tone="error" title="Couldn't load this trade">{error}</Notice></PageShell>;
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
    <PageShell narrow>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted">Payment request</p>
        <TradeBadge status={trade.status} />
      </div>

      <div className="receipt rounded-t-3xl border border-line p-6">
        <h1 className="font-display text-3xl font-semibold leading-tight">{trade.title}</h1>
        <p className="mt-2 font-mono text-4xl font-semibold tabular">
          {formatUsdc(trade.totalAmount)} <span className="text-base text-muted">USDC</span>
        </p>
        <div className="mt-4">
          <SellerBadge stats={stats} wallet={trade.seller.toBase58()} />
        </div>

        <div className="dotted-rule my-5" />
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted">Paid in {trade.milestones.length} part{trade.milestones.length > 1 ? "s" : ""}</p>
        <ol className="space-y-3">
          {trade.milestones.map((m) => (
            <li key={m.index} className="flex items-start justify-between gap-4">
              <div>
                <p className="font-semibold">
                  {m.index + 1}. {m.label || `Part ${m.index + 1}`}
                </p>
                <p className="text-sm text-muted">Delivered by {formatDate(m.deadline)}</p>
              </div>
              <p className="font-mono tabular">{formatUsdc(m.amount)}</p>
            </li>
          ))}
        </ol>
        <div className="dotted-rule my-5" />

        <ul className="space-y-2 text-sm leading-relaxed">
          {plainRules(trade).map((r) => (
            <li key={r} className="flex gap-2">
              <span className="text-forest">✓</span>
              <span>{r}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 space-y-1.5 rounded-2xl bg-paper-2 p-3.5 text-sm">
          <div className="flex justify-between gap-2">
            <span className="text-muted">Seller</span> <Address value={trade.seller.toBase58()} />
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted">You (buyer)</span> <Address value={trade.buyer.toBase58()} />
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted">Arbitrator</span> <Address value={trade.arbitrator.toBase58()} />
          </div>
        </div>
      </div>

      <div className="mt-8 space-y-3">
        {trade.status !== "Created" ? (
          <>
            <Notice tone="success" title={trade.status === "Funded" ? "Escrow is funded" : `Trade ${trade.status.toLowerCase()}`}>
              Follow deliveries and approve payments on the trade page.
            </Notice>
            <Link href={`/trade/${trade.address.toBase58()}`} className="block">
              <Button size="lg" className="w-full">Open trade</Button>
            </Link>
          </>
        ) : expired ? (
          <Notice tone="warn" title="This request has expired">The first delivery deadline has passed. Ask the seller to create a new trade.</Notice>
        ) : !wallet.connected ? (
          <Button size="lg" className="w-full" onClick={open}>
            Connect wallet to pay
          </Button>
        ) : role !== "buyer" ? (
          <Notice tone="warn" title="This request is for a different wallet">
            Switch to the buyer wallet ending in <span className="font-mono">{trade.buyer.toBase58().slice(-4)}</span> in your wallet app.
          </Notice>
        ) : (
          <>
            {shortBalance && (
              <Notice tone="warn" title="Not enough USDC">
                You have {formatUsdc(balance!)} USDC; this trade needs {formatUsdc(trade.totalAmount)}.{" "}
                <a className="underline" href="https://faucet.circle.com" target="_blank" rel="noreferrer">
                  Get USDC from faucet
                </a>
              </Notice>
            )}
            <Button
              size="lg"
              className="w-full"
              disabled={shortBalance}
              loading={pending === "fund"}
              onClick={() => run("fund", "Escrow funded", () => buildFund(program, trade))}
            >
              Fund escrow · {formatUsdc(trade.totalAmount)} USDC
            </Button>
            <p className="text-center text-xs text-muted">The money goes into the TradeSure vault, not to the seller.</p>
          </>
        )}
      </div>
    </PageShell>
  );
}
