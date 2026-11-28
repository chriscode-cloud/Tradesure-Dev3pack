"use client";

import { useEffect, useMemo, useState } from "react";
import { explorerAddress } from "@/lib/config";
import { formatUsdc } from "@/lib/format";
import { useProgram } from "@/lib/hooks";
import { fetchStats, fetchTradesBy, parsePubkey, statsPda } from "@/lib/program";
import { reliability } from "@/lib/rules";
import type { SellerStats, Trade } from "@/lib/types";
import { Address, Loading, Notice, PageHeading, PageShell, Stat } from "./ui";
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

  if (!key) return <PageShell narrow><Notice tone="error">That isn&rsquo;t a valid wallet address.</Notice></PageShell>;
  if (loading) return <Loading />;

  const r = stats ? reliability(stats) : null;
  // Account status sits after a variable-length title, so it can't be memcmp-filtered, so filter here.
  const completed = trades.filter((t) => t.status === "Completed");
  const active = trades.filter((t) => t.status === "Funded");

  return (
    <PageShell>
      <PageHeading title={<Address value={key.toBase58()} chars={6} />}>
        <a href={explorerAddress(statsPda(key).toBase58())} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-forest-100 px-3 py-1 text-xs font-semibold text-forest transition hover:bg-forest/15">
          ✓ Verified from onchain records ↗
        </a>
      </PageHeading>

      {error && <Notice tone="error">{error}</Notice>}

      {!stats ? (
        <Notice tone="info" title="No trade history yet">This wallet hasn&rsquo;t created any TradeSure trades.</Notice>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label="Completed trades" value={stats.tradesCompleted} sub={`of ${stats.tradesCreated} created`} />
          <Stat label="USDC paid out" value={formatUsdc(stats.volumeReleased, 0)} sub={`${stats.milestonesReleased} parts`} />
          <Stat label="Delivered" value={r === null ? "n/a" : `${Math.round(r * 100)}%`} sub="parts paid vs. refunded" />
          <Stat label="Refunds" value={stats.refunds} sub="missed deadlines" />
          <Stat label="Disputes" value={stats.disputes} />
        </div>
      )}

      {active.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 font-display text-xl font-semibold">In progress</h2>
          <div className="space-y-2">{active.map((t) => <TradeRow key={t.address.toBase58()} trade={t} />)}</div>
        </section>
      )}
      <section className="mt-10">
        <h2 className="mb-3 font-display text-xl font-semibold">Completed trades</h2>
        {completed.length === 0 ? (
          <p className="text-sm text-muted">None yet. (Trades closed to reclaim storage no longer appear here, but stay counted above.)</p>
        ) : (
          <div className="space-y-2">{completed.map((t) => <TradeRow key={t.address.toBase58()} trade={t} />)}</div>
        )}
      </section>
    </PageShell>
  );
}
