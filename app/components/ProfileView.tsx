"use client";

import { useEffect, useMemo, useState } from "react";
import { explorerAddress } from "@/lib/config";
import { formatUsdc } from "@/lib/format";
import { useProgram } from "@/lib/hooks";
import { fetchStats, fetchTradesBy, parsePubkey, statsPda } from "@/lib/program";
import { reliability } from "@/lib/rules";
import type { SellerStats, Trade } from "@/lib/types";
import { CheckCircle, ExternalLink, Shield } from "@/components/Icons";
import { Address, EmptyState, Loading, Notice, PageHeading, Stat } from "./ui";
import { TradeRow } from "./TradeRow";

export function ProfileView({ wallet }: { wallet: string }) {
  const program = useProgram();
  const key = useMemo(() => parsePubkey(wallet), [wallet]);
  const [stats, setStats] = useState<SellerStats | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!key) return;
    let alive = true;
    setLoading(true);
    Promise.all([fetchStats(program, key), fetchTradesBy(program, "seller", key).catch(() => [] as Trade[])])
      .then(([s, t]) => {
        if (!alive) return;
        setStats(s);
        setTrades(t);
      })
      .catch((e) => alive && setError(String(e?.message ?? e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [program, key]);

  if (!key) return <main className="mx-auto max-w-xl px-4 py-12"><Notice tone="error">That isn&rsquo;t a valid wallet address.</Notice></main>;
  if (loading) return <Loading />;

  const r = stats ? reliability(stats) : null;
  // Account status sits after a variable-length title, so it can't be memcmp-filtered; filter here.
  const completed = trades.filter((t) => t.status === "Completed");
  const active = trades.filter((t) => t.status === "Funded");

  return (
    <main className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:px-8 lg:pb-16">
      <PageHeading
        title={<span className="flex flex-wrap items-center gap-3"><Shield className="h-8 w-8 text-forest" /><Address value={key.toBase58()} chars={6} /></span>}
        description="Onchain record, read directly from the TradeSure program."
      >
        <a
          href={explorerAddress(statsPda(key).toBase58())}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full bg-forest-100 px-3.5 py-2 text-xs font-semibold text-forest transition hover:bg-forest/15"
        >
          <CheckCircle className="h-4 w-4" /> Verified onchain <ExternalLink className="h-3 w-3" />
        </a>
      </PageHeading>

      {error && <Notice tone="error">{error}</Notice>}

      {stats ? (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Seller statistics">
          <Stat label="Completed trades" value={stats.tradesCompleted} sub={`of ${stats.tradesCreated} created`} />
          <Stat label="USDC paid out" value={formatUsdc(stats.volumeReleased, 0)} sub={`${stats.milestonesReleased} parts`} />
          <Stat label="Delivered" value={r === null ? "n/a" : `${Math.round(r * 100)}%`} sub="parts paid vs. refunded" progress={r === null ? undefined : r * 100} />
          <Stat label="Refunds" value={stats.refunds} sub="deadlines missed" />
        </section>
      ) : (
        <Notice tone="info" title="No stats account yet">This wallet hasn&rsquo;t created any TradeSure trades.</Notice>
      )}

      {active.length > 0 && (
        <section className="mt-9">
          <h2 className="mb-3 font-display text-xl font-semibold tracking-tight">In progress</h2>
          <div className="space-y-2">{active.map((t) => <TradeRow key={t.address.toBase58()} trade={t} />)}</div>
        </section>
      )}

      <section className="mt-9">
        <h2 className="mb-3 font-display text-xl font-semibold tracking-tight">Completed trades</h2>
        {completed.length === 0 ? (
          <EmptyState
            title="No completed trades yet"
            description="Trades that finish successfully show up here. Closed trades stay in the stats above but drop out of this list."
          />
        ) : (
          <div className="space-y-2">{completed.map((t) => <TradeRow key={t.address.toBase58()} trade={t} />)}</div>
        )}
      </section>
    </main>
  );
}
