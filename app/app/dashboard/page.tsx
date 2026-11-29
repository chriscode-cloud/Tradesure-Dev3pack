"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { explainError } from "@/lib/actions";
import { CLUSTER } from "@/lib/config";
import { formatDate, formatUsdc, shortAddr } from "@/lib/format";
import { useProgram } from "@/lib/hooks";
import { fetchTradesBy } from "@/lib/program";
import { SETTLED, type Trade, type TradeStatus } from "@/lib/types";
import { useConnectWallet } from "@/components/ConnectWalletProvider";
import { ArrowRight, ChevronRight, List, Plus, Shield, User } from "@/components/Icons";
import { Button, Card, EmptyState, MilestoneProgress, SkeletonRows } from "@/components/ui";

type Tab = "selling" | "buying";
type Filter = TradeStatus | "All";
type Bucket = "Today" | "This week" | "Earlier";

const FILTERS: Filter[] = ["All", "Created", "Funded", "Completed", "Cancelled"];
const FILTER_TEXT: Record<Filter, string> = {
  All: "All",
  Created: "Awaiting",
  Funded: "In escrow",
  Completed: "Done",
  Cancelled: "Cancelled",
};
const SHORT_STATUS: Record<TradeStatus, string> = {
  Created: "Awaiting",
  Funded: "Escrow",
  Completed: "Done",
  Cancelled: "Cancelled",
};

const DAY = 86_400;
function bucketFor(unix: number): Bucket {
  const age = Date.now() / 1000 - unix;
  if (age < DAY) return "Today";
  if (age < 7 * DAY) return "This week";
  return "Earlier";
}

function MiniStat({ label, value, sub, warn = false }: { label: string; value: string | number; sub?: string; warn?: boolean }) {
  return (
    <div className="rounded-2xl border border-line bg-card px-3.5 py-3 shadow-card">
      <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
        {warn && <span className="h-1.5 w-1.5 rounded-full bg-marigold" aria-hidden />}
        {label}
      </p>
      <p className="mt-1.5 font-display text-xl font-semibold leading-none tabular sm:text-2xl">{value}</p>
      {sub && <p className="mt-1 truncate text-[10px] text-muted">{sub}</p>}
    </div>
  );
}

function StatusChip({ status }: { status: TradeStatus }) {
  const style: Record<TradeStatus, string> = {
    Created: "bg-marigold-100 text-[#8a5a0b]",
    Funded: "bg-sky-100 text-sky",
    Completed: "bg-forest-100 text-forest",
    Cancelled: "bg-paper-2 text-muted",
  };
  const dot: Record<TradeStatus, string> = {
    Created: "bg-marigold",
    Funded: "bg-sky",
    Completed: "bg-forest",
    Cancelled: "bg-muted",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-semibold ${style[status]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot[status]}`} aria-hidden />
      {SHORT_STATUS[status]}
    </span>
  );
}

function HistoryRow({ trade, tab }: { trade: Trade; tab: Tab }) {
  const settled = trade.milestones.filter((m) => SETTLED.includes(m.status)).length;
  const attention = trade.milestones.some((m) => m.status === "Delivered");
  const other = tab === "selling" ? trade.buyer : trade.seller;
  const incoming = tab === "selling";

  return (
    <Link
      href={`/trade/${trade.address.toBase58()}`}
      className="group flex items-center gap-3 rounded-2xl border border-line bg-card/95 px-3.5 py-3.5 shadow-[0_10px_36px_-30px_rgba(15,61,46,0.55)] transition hover:-translate-y-0.5 hover:border-forest/25 hover:bg-white sm:gap-4 sm:px-4"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-paper-2 font-display text-base font-semibold text-forest" aria-hidden>
        {trade.title.charAt(0).toUpperCase() || "T"}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <p className="truncate text-sm font-semibold text-ink">{trade.title}</p>
          {attention && <span className="shrink-0 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky">Review</span>}
        </div>
        <p className="mt-0.5 truncate text-xs text-muted">
          {incoming ? "From" : "To"} {shortAddr(other.toBase58(), 4)} · {formatDate(trade.createdAt)}
        </p>
        <div className="mt-2 max-w-[230px]">
          <MilestoneProgress settled={settled} total={trade.milestones.length} label="Milestones" />
        </div>
      </div>

      <div className="shrink-0 text-right">
        <p className={`font-mono text-sm font-semibold tabular ${incoming ? "text-forest" : "text-ink"}`}>
          {incoming ? "+" : "−"}{formatUsdc(trade.totalAmount)}
        </p>
        <p className="text-[10px] text-muted">USDC</p>
        <div className="mt-1.5 flex justify-end">
          <StatusChip status={trade.status} />
        </div>
      </div>
      <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted/60 transition-transform group-hover:translate-x-0.5 group-hover:text-forest sm:block" />
    </Link>
  );
}

export default function Dashboard() {
  const wallet = useWallet();
  const { open, authenticated } = useConnectWallet();
  const program = useProgram();
  const [tab, setTab] = useState<Tab>("selling");
  const [filter, setFilter] = useState<Filter>("All");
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
      <main className="mx-auto flex min-h-[70dvh] w-full max-w-xl items-center px-4 py-12">
        <Card className="w-full text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-100 text-forest" aria-hidden>
            <User />
          </span>
          <h1 className="mt-4 font-display text-3xl font-semibold">My trades</h1>
          <p className="mt-2 text-muted">Connect your wallet to see what you&rsquo;re selling and buying.</p>
          <Button className="mt-5" onClick={open}>Connect wallet</Button>
        </Card>
      </main>
    );
  }

  const scoped = data?.[tab] ?? [];
  const search = query.trim().toLowerCase();
  const list = [...scoped]
    .filter(
      (t) =>
        (filter === "All" || t.status === filter) &&
        (!search || t.title.toLowerCase().includes(search) || t.address.toBase58().toLowerCase().includes(search)),
    )
    .sort((a, b) => b.createdAt - a.createdAt);

  const inEscrow = scoped.reduce((sum, t) => (t.status === "Funded" ? sum + t.totalAmount : sum), 0n);
  const funded = scoped.filter((t) => t.status === "Funded").length;
  const attention = scoped.filter((t) => t.milestones.some((m) => m.status === "Delivered")).length;
  const completed = scoped.filter((t) => t.status === "Completed").length;

  const groups: { label: Bucket; trades: Trade[] }[] = (["Today", "This week", "Earlier"] as Bucket[])
    .map((label) => ({ label, trades: list.filter((t) => bucketFor(t.createdAt) === label) }))
    .filter((group) => group.trades.length > 0);

  const address = wallet.publicKey?.toBase58() ?? "";

  return (
    <main className="mx-auto w-full max-w-[1120px] px-4 pb-28 pt-5 sm:px-6 sm:pt-8 lg:px-8 lg:pb-16">
      <header className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">TradeSure · {CLUSTER}</p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight sm:text-3xl">My trades</h1>
        </div>
        <Link href="/new"><Button size="sm">New trade <ArrowRight className="h-4 w-4" /></Button></Link>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <div className="min-w-0 space-y-5">
          {/* Balance hero — the payment-history screen's focal point. */}
          <section className="relative isolate overflow-hidden rounded-[1.75rem] bg-forest p-5 text-paper shadow-lift sm:p-7">
            <div className="pointer-events-none absolute -right-24 -top-28 -z-10 h-72 w-72 rounded-full border border-paper/10 bg-paper/[0.04] blur-2xl" />
            <div className="pointer-events-none absolute -bottom-32 left-1/3 -z-10 h-64 w-64 rounded-full bg-paper/[0.03] blur-2xl" />
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-paper/60">Total in escrow</p>
            <p className="mt-2 font-display text-4xl leading-none tabular sm:text-5xl">
              {formatUsdc(inEscrow)} <span className="font-sans text-sm font-medium tracking-normal text-paper/60">USDC</span>
            </p>
            <p className="mt-2 text-xs text-paper/60">
              {funded} {funded === 1 ? "trade" : "trades"} held by the program · {shortAddr(address, 4)}
            </p>

            <div className="mt-6 inline-flex w-full rounded-full bg-paper/10 p-1" role="tablist" aria-label="Trade role">
              {(["selling", "buying"] as Tab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={`flex-1 rounded-full px-4 py-2 text-xs font-semibold capitalize transition ${tab === t ? "bg-paper text-forest" : "text-paper/70 hover:text-paper"}`}
                >
                  {t} <span className="opacity-60">({data?.[t].length ?? 0})</span>
                </button>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <MiniStat label="Attention" value={attention} warn={attention > 0} sub={attention ? "Deliveries to review" : "All clear"} />
            <MiniStat label="In escrow" value={funded} sub="Active trades" />
            <MiniStat label="Done" value={completed} sub="Completed" />
          </div>

          <section aria-label="Trade history">
            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold">Activity</h2>
                <p className="text-xs text-muted">Newest first · {list.length} {list.length === 1 ? "trade" : "trades"}</p>
              </div>
              <label className="relative block w-full sm:w-56">
                <span className="sr-only">Search trades</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search title or address"
                  className="h-10 w-full rounded-full border border-line bg-card px-4 text-sm text-ink shadow-sm outline-none transition placeholder:text-muted/70 focus:border-forest focus:ring-2 focus:ring-forest/15"
                />
              </label>
            </div>

            <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="Status filter">
              {FILTERS.map((f) => {
                const count = f === "All" ? scoped.length : scoped.filter((t) => t.status === f).length;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    aria-pressed={filter === f}
                    className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      filter === f ? "border-forest bg-forest text-paper" : "border-line bg-card text-muted hover:border-forest/30 hover:text-ink"
                    }`}
                  >
                    {FILTER_TEXT[f]} <span className="ml-1 opacity-60">{count}</span>
                  </button>
                );
              })}
            </div>

            {error ? (
              <Card className="border-clay/30 bg-clay-100/50">
                <p className="text-sm font-semibold text-clay">Couldn&rsquo;t load your trades</p>
                <p className="mt-1 text-sm text-muted">{error}</p>
              </Card>
            ) : !data ? (
              <SkeletonRows rows={4} />
            ) : groups.length === 0 ? (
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
                action={tab === "selling" ? <Link href="/new"><Button size="sm"><Plus className="h-4 w-4" /> New trade</Button></Link> : undefined}
              />
            ) : (
              <div className="space-y-5">
                {groups.map((group) => (
                  <div key={group.label}>
                    <h3 className="mb-2 flex items-baseline justify-between px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
                      {group.label} <span className="font-mono font-normal">{group.trades.length}</span>
                    </h3>
                    <div className="space-y-2">
                      {group.trades.map((trade) => <HistoryRow key={trade.address.toBase58()} trade={trade} tab={tab} />)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="hidden space-y-4 lg:block" aria-label="Account shortcuts">
          <Card className="bg-paper/60">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">This wallet</p>
            <p className="mt-2 font-mono text-xs text-ink">{shortAddr(address, 6)}</p>
            <Link href={`/profile/${address}`} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-forest hover:underline">
              <User className="h-4 w-4" /> View profile <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Card>
          <Card className="bg-paper/60">
            <p className="flex items-center gap-2 text-sm font-semibold"><Shield className="h-4 w-4 text-forest" /> How escrow works</p>
            <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted">
              <li><span className="font-mono font-semibold text-forest">01</span> Agree the parts and price.</li>
              <li><span className="font-mono font-semibold text-forest">02</span> Buyer locks USDC in the program.</li>
              <li><span className="font-mono font-semibold text-forest">03</span> Each approved part pays out instantly.</li>
            </ol>
            <Link href="/terms" className="mt-4 inline-block text-xs font-semibold text-forest hover:underline">Read the terms →</Link>
          </Card>
        </aside>
      </div>
    </main>
  );
}
