"use client";

import { useEffect, useMemo, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { explorerAddress, safeWebHref } from "@/lib/config";
import { formatUsdc } from "@/lib/format";
import { useProfile } from "@/lib/hooks";
import { parsePubkey, profilePda, statsPda } from "@/lib/program";
import { reliability } from "@/lib/rules";
import { CheckCircle, ExternalLink, Shield } from "@/components/Icons";
import { useConnectWallet } from "./ConnectWalletProvider";
import { ProfileEditor } from "./ProfileEditor";
import { Address, Button, EmptyState, Loading, Notice, PageHeading, Stat } from "./ui";
import { TradeRow } from "./TradeRow";

export function ProfileView({ wallet }: { wallet: string }) {
  const { publicKey } = useWallet();
  const { authenticated } = useConnectWallet();
  const key = useMemo(() => parsePubkey(wallet), [wallet]);
  const { profile, stats, trades, loading, refreshing, error, fetchedAt, refresh } = useProfile(wallet);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    setEditing(false);
  }, [wallet]);

  if (!key) return <main className="mx-auto max-w-xl px-4 py-12"><Notice tone="error">That isn&rsquo;t a valid wallet address.</Notice></main>;
  if (loading) return <Loading />;

  const isMine = Boolean(authenticated && publicKey && key.equals(publicKey));
  const r = stats ? reliability(stats) : null;
  // Account status sits after a variable-length title, so it can't be memcmp-filtered; filter here.
  const completed = trades.filter((t) => t.status === "Completed");
  const active = trades.filter((t) => t.status === "Funded");
  const updated = fetchedAt ? new Date(fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;
  const avatarHref = profile ? safeWebHref(profile.avatar) : null;
  const initials = profile?.name.trim().slice(0, 2).toUpperCase() || "TS";
  const profileUpdated = profile ? new Date(profile.updatedAt * 1000).toLocaleDateString() : null;

  return (
    <main className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-6 sm:px-6 sm:pt-8 lg:px-8 lg:pb-16">
      <PageHeading
        title={<span className="flex flex-wrap items-center gap-3"><Shield className="h-8 w-8 text-forest" /><Address value={key.toBase58()} chars={6} /></span>}
        description="Profile and onchain record, read directly from the TradeSure program."
      >
        <div className="flex flex-wrap items-center justify-end gap-2">
          {profile && (
            <a
              href={explorerAddress(profilePda(key).toBase58())}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-forest-100 px-3.5 py-2 text-xs font-semibold text-forest transition hover:bg-forest/15"
            >
              <CheckCircle className="h-4 w-4" /> Profile onchain <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {stats && !error && (
            <a
              href={explorerAddress(statsPda(key).toBase58())}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-forest-100 px-3.5 py-2 text-xs font-semibold text-forest transition hover:bg-forest/15"
            >
              <CheckCircle className="h-4 w-4" /> Record onchain <ExternalLink className="h-3 w-3" />
            </a>
          )}
          <Button variant="secondary" size="sm" loading={refreshing} onClick={() => void refresh()}>
            {refreshing ? "Reading…" : "Refresh from Solana"}
          </Button>
        </div>
      </PageHeading>

      <p className="-mt-5 mb-6 flex items-center gap-1.5 text-xs text-muted">
        <span className={`h-1.5 w-1.5 rounded-full ${error ? "bg-clay" : "bg-forest"}`} aria-hidden />
        {error ? "Some details couldn't be read" : updated ? `Fetched from Solana at ${updated}` : "Reading from Solana…"}
      </p>

      {error && <Notice tone="error" title="Couldn't read every detail">{error}</Notice>}

      <section className="mb-6 overflow-hidden rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start gap-4">
          {avatarHref ? (
            // On-chain strings are untrusted: only http(s) URLs reach src.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarHref} alt="" referrerPolicy="no-referrer" className="h-16 w-16 shrink-0 rounded-2xl border border-line object-cover" />
          ) : (
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-forest-100 font-display text-xl font-semibold text-forest">
              {initials}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Onchain profile</p>
            <h2 className="mt-0.5 font-display text-2xl font-semibold tracking-tight">
              {error && !profile ? "Profile unavailable" : profile?.name || "No profile yet"}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              {profile?.bio || (isMine
                ? "Add a name and short bio so buyers know who they're dealing with."
                : "This wallet hasn't published a profile yet.")}
            </p>
            {profileUpdated && <p className="mt-2 text-xs text-muted">Last updated {profileUpdated}</p>}
          </div>
          {isMine && (
            <Button variant="secondary" size="sm" onClick={() => setEditing((value) => !value)}>
              {editing ? "Close editor" : profile ? "Edit profile" : "Create profile"}
            </Button>
          )}
        </div>
        {isMine && editing && (
          <ProfileEditor
            profile={profile}
            onSaved={() => {
              setEditing(false);
              void refresh();
            }}
          />
        )}
      </section>

      {stats ? (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Seller statistics">
          <Stat label="Completed trades" value={stats.tradesCompleted} sub={`of ${stats.tradesCreated} created`} />
          <Stat label="USDC paid out" value={formatUsdc(stats.volumeReleased, 0)} sub={`${stats.milestonesReleased} parts`} />
          <Stat label="Delivered" value={r === null ? "n/a" : `${Math.round(r * 100)}%`} sub="parts paid vs. refunded" progress={r === null ? undefined : r * 100} />
          <Stat label="Refunds" value={stats.refunds} sub="deadlines missed" />
        </section>
      ) : !error && (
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
