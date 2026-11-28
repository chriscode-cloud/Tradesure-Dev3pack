"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { explainError } from "@/lib/actions";
import { formatUsdc } from "@/lib/format";
import { useProgram } from "@/lib/hooks";
import { fetchTradesBy } from "@/lib/program";
import type { Trade, TradeStatus } from "@/lib/types";
import { TradeRow } from "@/components/TradeRow";
import { useConnectWallet } from "@/components/ConnectWalletProvider";
import { ArrowRight, List } from "@/components/Icons";
import { Button, Card, EmptyState, PageHeading, PageShell, SkeletonRows, Stat } from "@/components/ui";

type Tab = "selling" | "buying";
const FILTERS: (TradeStatus | "All")[] = ["All", "Created", "Funded", "Completed", "Cancelled"];
const FILTER_TEXT: Record<string, string> = { All: "All", Created: "Awaiting payment", Funded: "In escrow", Completed: "Completed", Cancelled: "Cancelled" };

export default function Dashboard() {
  const wallet = useWallet();
  const { open, authenticated } = useConnectWallet();
  const program = useProgram();
  const [tab, setTab] = useState<Tab>("selling");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [query, setQuery] = useState("");
  const [data, setData] = useState<{ selling: Trade[]; buying: Trade[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authenticated || !wallet.publicKey) {
      setData(null);
      return;
    }
    let alive = true;
    setData(null);
    setError(null);
    Promise.all([fetchTradesBy(program, "seller", wallet.publicKey), fetchTradesBy(program, "buyer", wallet.publicKey)])
      .then(([selling, buying]) => alive && setData({ selling, buying }))
      .catch((e) => alive && setError(explainError(e)));
    return () => {
      alive = false;
    };
  }, [program, wallet.publicKey, authenticated]);

  if (!authenticated) {
    return (
      <PageShell narrow>
        <Card className="text-center">
          <h1 className="font-display text-3xl font-semibold">My trades</h1>
          <p className="mt-2 text-muted">Sign in with your wallet to see trades you&rsquo;re selling or buying.</p>
          <Button className="mt-5" onClick={open}>Sign in with Solana</Button>
        </Card>
      </PageShell>
    );
  }

  const scoped = data?.[tab] ?? [];
  const search = query.trim().toLowerCase();
  const list = scoped.filter(
    (t) =>
      (filter === "All" || t.status === filter) &&
      (!search || t.title.toLowerCase().includes(search) || t.address.toBase58().toLowerCase().includes(search)),
  );
  const inEscrow = scoped.reduce((sum, t) => (t.status === "Funded" ? sum + t.totalAmount : sum), 0n);
  const attention = scoped.filter((t) => t.milestones.some((m) => m.status === "Delivered")).length;
  const completed = scoped.filter((t) => t.status === "Completed").length;

  return (
    <main className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:px-8 lg:pb-16">
      <PageHeading title="My trades" description="Track what you're selling and what you're buying, all in one place.">
        <Link href="/new"><Button>New trade <ArrowRight className="h-4 w-4" /></Button></Link>
      </PageHeading>

      {/* Metrics first on this surface. */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={`${tab === "selling" ? "Selling" : "Buying"}`} value={scoped.length} sub="All time" />
        <Stat label="In escrow" value={formatUsdc(inEscrow)} sub="Funded and held by the program" />
        <Stat label="Needs attention" value={attention} sub={attention ? "Deliveries awaiting a decision" : "Nothing waiting on you"} />
        <Stat label="Completed" value={completed} sub="Fully delivered trades" />
      </div>

      {/* Filters: role segmented control + status pills. */}
      <div className="mt-7 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-line bg-card p-1" role="tablist" aria-label="Trade role">
          {(["selling", "buying"] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold capitalize transition ${tab === t ? "bg-forest text-paper" : "text-muted hover:text-ink"}`}
            >
              {t} {data && <span className="opacity-70">({data[t].length})</span>}
            </button>
          ))}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <label className="relative min-w-[10rem] flex-1 sm:flex-none">
            <span className="sr-only">Search trades</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title or address"
              className="h-9 w-full rounded-full border border-line bg-card px-3.5 text-sm text-ink shadow-sm outline-none transition placeholder:text-muted/70 focus:border-forest focus:ring-2 focus:ring-forest/15 sm:w-52"
            />
          </label>
          <div className="no-scrollbar flex max-w-full gap-1 overflow-x-auto" aria-label="Status filter">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition ${filter === f ? "bg-forest-100 text-forest" : "text-muted hover:bg-paper-2 hover:text-ink"}`}
              >
                {FILTER_TEXT[f]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error ? (
        <Card className="border-clay/30 bg-clay-100/50">
          <p className="text-sm font-semibold text-clay">Couldn't load your trades</p>
          <p className="mt-1 text-sm text-muted">{error}</p>
        </Card>
      ) : !data ? (
        <SkeletonRows rows={5} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<List />}
          title={search ? "No matching trades" : filter === "All" ? (tab === "selling" ? "No trades yet" : "Nothing here yet") : `No ${FILTER_TEXT[filter].toLowerCase()} trades`}
          description={
            search
              ? "Try a different title or wallet address, or clear the status filter."
              : tab === "selling"
                ? "Create one from a WhatsApp chat in under a minute."
                : "Trades you're invited to pay will show up here once the seller shares a link."
          }
          action={tab === "selling" ? <Link href="/new"><Button>New trade</Button></Link> : undefined}
        />
      ) : (
        <div className="space-y-2">
          {list.map((t) => <TradeRow key={t.address.toBase58()} trade={t} />)}
        </div>
      )}
    </main>
  );
}
