"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { buildResolve, explainError } from "@/lib/actions";
import { formatDate, formatUsdc } from "@/lib/format";
import { useProgram, useTx } from "@/lib/hooks";
import { fetchTradesBy } from "@/lib/program";
import { deliveriesFrom, fetchTimeline } from "@/lib/timeline";
import type { DeliveryInfo, Milestone, Trade } from "@/lib/types";
import { Evidence } from "@/components/trade/Evidence";
import { useConnectWallet } from "@/components/ConnectWalletProvider";
import { Address, Button, Card, Loading, Notice, PageHeading, PageShell } from "@/components/ui";

interface Case {
  trade: Trade;
  m: Milestone;
  delivery?: DeliveryInfo;
}

export default function ArbitratePage() {
  const wallet = useWallet();
  const { connection } = useConnection();
  const { open } = useConnectWallet();
  const program = useProgram();
  const [cases, setCases] = useState<Case[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!wallet.publicKey) return;
    try {
      const trades = await fetchTradesBy(program, "arbitrator", wallet.publicKey);
      const disputed = trades.filter((t) => t.milestones.some((m) => m.status === "Disputed"));
      const out: Case[] = [];
      for (const t of disputed) {
        const d = deliveriesFrom(await fetchTimeline(connection, t.address).catch(() => []));
        for (const m of t.milestones) if (m.status === "Disputed") out.push({ trade: t, m, delivery: d.get(m.index) });
      }
      setCases(out);
    } catch (e) {
      setError(explainError(e));
    }
  }, [program, connection, wallet.publicKey]);

  useEffect(() => {
    setCases(null);
    load();
  }, [load]);

  if (!wallet.connected) {
    return (
      <PageShell narrow>
        <Card className="text-center">
          <h1 className="font-display text-3xl font-semibold">Arbitration</h1>
          <p className="mt-2 text-muted">Connect the arbitrator wallet to see disputed parts assigned to you.</p>
          <Button className="mt-5" onClick={open}>
            Connect wallet
          </Button>
        </Card>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeading title="Disputes" description="You can only split a disputed part between seller and buyer. Never send funds anywhere else." />
      {error && <Notice tone="error">{error}</Notice>}
      {!cases ? (
        <Loading />
      ) : cases.length === 0 ? (
        <Card className="text-center text-sm text-muted">No open disputes for this wallet.</Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {cases.map((c) => (
            <CaseCard key={`${c.trade.address.toBase58()}-${c.m.index}`} c={c} onDone={load} />
          ))}
        </div>
      )}
    </PageShell>
  );
}

function CaseCard({ c, onDone }: { c: Case; onDone: () => void }) {
  const program = useProgram();
  const { run, pending } = useTx();
  const [pct, setPct] = useState(50);
  const bps = pct * 100;
  const toSeller = (c.m.amount * BigInt(bps)) / 10000n;
  const toBuyer = c.m.amount - toSeller;
  const k = `resolve-${c.trade.address.toBase58()}-${c.m.index}`;

  return (
    <Card>
      <Link href={`/trade/${c.trade.address.toBase58()}`} className="text-xs font-semibold uppercase tracking-wider text-muted hover:underline">
        {c.trade.title} ↗
      </Link>
      <h2 className="mt-1 font-display text-xl font-semibold">
        Part {c.m.index + 1}: {c.m.label}
      </h2>
      <p className="text-sm text-muted">
        {formatUsdc(c.m.amount)} USDC · was due {formatDate(c.m.deadline)} · delivered {formatDate(c.m.deliveredAt)}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-4 text-sm">
        <Address label="Seller" value={c.trade.seller.toBase58()} />
        <Address label="Buyer" value={c.trade.buyer.toBase58()} />
      </div>
      <Evidence onchainHash={c.m.evidenceHash} delivery={c.delivery} />

      <div className="mt-5">
        <div className="mb-1 flex justify-between text-sm font-medium">
          <span>Seller {pct}%</span>
          <span>Buyer {100 - pct}%</span>
        </div>
        <input type="range" min={0} max={100} step={5} value={pct} onChange={(e) => setPct(Number(e.target.value))} className="w-full" aria-label="Seller share" />
        <div className="mt-2 flex justify-between font-mono text-sm tabular">
          <span>{formatUsdc(toSeller)} USDC</span>
          <span>{formatUsdc(toBuyer)} USDC</span>
        </div>
      </div>
      <Button
        className="mt-4 w-full"
        loading={pending === k}
        onClick={async () => {
          const sig = await run(k, "Dispute settled", () => buildResolve(program, c.trade, c.m.index, bps));
          if (sig) onDone();
        }}
      >
        Settle: {pct}% to seller
      </Button>
    </Card>
  );
}
