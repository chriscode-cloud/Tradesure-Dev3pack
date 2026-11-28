"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { explainError } from "@/lib/actions";
import { useProgram } from "@/lib/hooks";
import { fetchTradesBy } from "@/lib/program";
import type { Trade, TradeStatus } from "@/lib/types";
import { TradeRow } from "@/components/TradeRow";
import { useConnectWallet } from "@/components/ConnectWalletProvider";
import { Button, Card, Loading, Notice, PageHeading, PageShell } from "@/components/ui";

type Tab = "selling" | "buying";
const FILTERS: (TradeStatus | "All")[] = ["All", "Created", "Funded", "Completed", "Cancelled"];
const FILTER_TEXT: Record<string, string> = { All: "All", Created: "Awaiting payment", Funded: "In escrow", Completed: "Completed", Cancelled: "Cancelled" };

export default function Dashboard() {
  const wallet = useWallet();
  const { open } = useConnectWallet();
  const program = useProgram();
  const [tab, setTab] = useState<Tab>("selling");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [data, setData] = useState<{ selling: Trade[]; buying: Trade[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!wallet.publicKey) return setData(null);
    let alive = true;
    setData(null);
    Promise.all([fetchTradesBy(program, "seller", wallet.publicKey), fetchTradesBy(program, "buyer", wallet.publicKey)])
      .then(([selling, buying]) => alive && setData({ selling, buying }))
      .catch((e) => alive && setError(explainError(e)));
    return () => {
      alive = false;
    };
  }, [program, wallet.publicKey]);

  if (!wallet.connected) {
    return (
      <PageShell narrow>
        <Card className="text-center">
          <h1 className="font-display text-3xl font-semibold">My trades</h1>
          <p className="mt-2 text-muted">Connect your wallet to see trades you&rsquo;re selling or buying.</p>
          <Button className="mt-5" onClick={open}>
            Connect wallet
          </Button>
        </Card>
      </PageShell>
    );
  }

  const list = (data?.[tab] ?? []).filter((t) => filter === "All" || t.status === filter);

  return (
    <PageShell>
      <PageHeading title="My trades" description="Track what you're selling and what you're buying, all in one place.">
        <Link href="/new">
          <Button>New trade</Button>
        </Link>
      </PageHeading>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/70 bg-card/60 p-2">
        <div className="inline-flex rounded-full border border-line bg-card p-1">
          {(["selling", "buying"] as Tab[]).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-full px-4 py-1.5 text-sm font-semibold capitalize transition ${tab === t ? "bg-forest text-paper shadow-sm" : "text-muted hover:text-ink"}`}>
              {t} {data && <span className="opacity-70">({data[t].length})</span>}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${filter === f ? "bg-forest-100 text-forest" : "text-muted hover:text-ink"}`}>
              {FILTER_TEXT[f]}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <Notice tone="error">{error}</Notice>
      ) : !data ? (
        <Loading />
      ) : list.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 py-12 text-center text-sm text-muted">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-forest-100 text-forest">✦</span>
          <p>{tab === "selling" ? "No trades yet. Create one from a WhatsApp chat in under a minute." : "Nothing here yet. Trades you're invited to pay will show up here."}</p>
        </Card>
      ) : (
        <div className="space-y-2">{list.map((t) => <TradeRow key={t.address.toBase58()} trade={t} />)}</div>
      )}
    </PageShell>
  );
}
