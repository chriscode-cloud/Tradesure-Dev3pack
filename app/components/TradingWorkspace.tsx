"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { Address, Button, Card, EmptyState, SectionHeader, SkeletonRows, Stat } from "@/components/ui";
import { TradeRow } from "@/components/TradeRow";
import { AlertCircle, ArrowRight, CheckCircle, Clock, List, Plus, Shield, Sparkle, Wallet } from "@/components/Icons";
import { explainError } from "@/lib/actions";
import { CLUSTER } from "@/lib/config";
import { formatDate, formatUsdc, shortAddr } from "@/lib/format";
import { useProgram } from "@/lib/hooks";
import { fetchProfile, fetchTradesBy } from "@/lib/program";
import { SETTLED, type Trade } from "@/lib/types";

interface NextAction {
  title: string;
  description: string;
  href: string;
  cta: string;
  icon: "wallet" | "check" | "clock" | "alert" | "shield" | "plus";
  priority: number;
}

/** The single most useful thing to do right now, computed from chain state. */
function nextActionFor(trades: Trade[], me: PublicKey | null, now: number): NextAction {
  const actions: NextAction[] = [];
  for (const trade of trades) {
    const href = `/trade/${trade.address.toBase58()}`;
    const seller = !!me && trade.seller.equals(me);
    const buyer = !!me && trade.buyer.equals(me);
    if (buyer && trade.status === "Created") {
      actions.push({
        title: "Your payment is ready",
        description: `Review the terms and fund ${formatUsdc(trade.totalAmount)} USDC in escrow for “${trade.title}”.`,
        href: `/pay/${trade.address.toBase58()}`,
        cta: "Review & fund",
        icon: "wallet",
        priority: 0,
      });
    }
    const delivered = trade.milestones.filter((m) => m.status === "Delivered");
    if (buyer && delivered.some((m) => now <= m.reviewDeadline)) {
      actions.push({
        title: `${delivered.length} part${delivered.length === 1 ? "" : "s"} waiting for your review`,
        description: `Approve each delivery or let the review window close. “${trade.title}”.`,
        href,
        cta: "Review deliveries",
        icon: "check",
        priority: 1,
      });
    }
    if (seller && delivered.some((m) => now > m.reviewDeadline)) {
      actions.push({
        title: "A review window has ended",
        description: `The buyer didn't respond in time, so you can claim the payment for “${trade.title}”.`,
        href,
        cta: "Claim payment",
        icon: "clock",
        priority: 2,
      });
    }
    if (buyer && trade.milestones.some((m) => m.status === "Pending" && now > m.deadline)) {
      actions.push({
        title: "A deadline was missed",
        description: `You can reclaim the funds for that part of “${trade.title}”.`,
        href,
        cta: "Reclaim funds",
        icon: "alert",
        priority: 3,
      });
    }
    if (seller && trade.status === "Created") {
      actions.push({
        title: "Waiting for the buyer to fund",
        description: `Send the payment link for “${trade.title}” so work can begin.`,
        href,
        cta: "Share payment link",
        icon: "shield",
        priority: 4,
      });
    }
  }
  return (
    actions.sort((a, b) => a.priority - b.priority)[0] ?? {
      title: "Create your first trade",
      description: "Paste a chat or describe the deal. TradeSure drafts the parts, amounts and dates for you.",
      href: "/new",
      cta: "Start a trade",
      icon: "plus",
      priority: 9,
    }
  );
}

const ACTION_ICONS = { wallet: Wallet, check: CheckCircle, clock: Clock, alert: AlertCircle, shield: Shield, plus: Plus } as const;

const FIRST_STEPS = [
  { n: "01", title: "Create a trade", body: "Paste the chat or type the deal. We draft the parts, amounts and dates." },
  { n: "02", title: "Share the link", body: "Your client reviews the terms and locks USDC in escrow." },
  { n: "03", title: "Deliver, get paid", body: "Submit proof for each part. Approved parts pay out right away." },
] as const;

/** The calm, connected-only home screen. Shown instead of the marketing page once a wallet is connected. */
export function TradingWorkspace() {
  const wallet = useWallet();
  const program = useProgram();
  const [data, setData] = useState<{ selling: Trade[]; buying: Trade[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasProfile, setHasProfile] = useState<boolean | null>(null);

  useEffect(() => {
    const key = wallet.publicKey;
    if (!key) {
      setData(null);
      return;
    }
    let alive = true;
    setData(null);
    setError(null);
    Promise.all([fetchTradesBy(program, "seller", key), fetchTradesBy(program, "buyer", key)])
      .then(([selling, buying]) => {
        if (alive) setData({ selling, buying });
      })
      .catch((cause: unknown) => {
        if (alive) setError(explainError(cause));
      });
    return () => {
      alive = false;
    };
  }, [program, wallet.publicKey]);

  // A first-time seller is one click away from a profile; show that nudge only
  // when the chain confirms there isn't one, never while the read is pending.
  useEffect(() => {
    const key = wallet.publicKey;
    if (!key) {
      setHasProfile(null);
      return;
    }
    let alive = true;
    fetchProfile(program, key)
      .then((profile) => alive && setHasProfile(Boolean(profile)))
      .catch(() => alive && setHasProfile(null));
    return () => {
      alive = false;
    };
  }, [program, wallet.publicKey]);

  const address = wallet.publicKey?.toBase58() ?? "";
  const trades = useMemo(() => {
    if (!data) return [];
    return [...data.selling, ...data.buying].sort((a, b) => b.createdAt - a.createdAt);
  }, [data]);

  const escrowAmount = trades.reduce((sum, trade) => (trade.status === "Funded" ? sum + trade.totalAmount : sum), 0n);
  const inEscrow = trades.filter((trade) => trade.status === "Funded").length;
  const needsReview = trades.filter((trade) => trade.milestones.some((m) => m.status === "Delivered")).length;
  const completed = trades.filter((trade) => trade.status === "Completed").length;
  const settled = trades.reduce((sum, t) => sum + t.milestones.filter((m) => SETTLED.includes(m.status)).length, 0);
  const totalMilestones = trades.reduce((sum, t) => sum + t.milestones.length, 0);
  const recent = trades.slice(0, 3);
  const action = data ? nextActionFor(trades, wallet.publicKey, Date.now()) : null;
  const ActionIcon = action ? ACTION_ICONS[action.icon] : Plus;

  return (
    <main className="mx-auto w-full max-w-[1240px] px-4 pb-28 pt-6 sm:px-6 sm:pt-9 lg:pb-16 lg:px-9">
      {/* Next action: one clear starting point instead of a generic welcome banner. */}
      <section className="relative isolate overflow-hidden rounded-[1.75rem] bg-[#123c2f] p-6 text-white shadow-[0_24px_64px_-36px_rgba(10,54,39,0.75)] sm:p-9">
        <div className="pointer-events-none absolute -right-16 -top-32 -z-10 h-80 w-80 rounded-full bg-[#b9df8b]/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-[-9rem] right-[28%] -z-10 h-64 w-64 rounded-full bg-[#43a57a]/20 blur-3xl" />
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.17em] text-[#d0ecb4]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#a8d779] shadow-[0_0_12px_#a8d779]" /> Your workspace <span className="font-sans font-normal normal-case tracking-normal text-white/55">· {shortAddr(address, 4)}</span>
            </p>
            <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              {action ? action.title : "Good to see you."}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-white/65 sm:text-base">
              {action ? action.description : "Your trades and their next steps will appear here."}
            </p>
          </div>
          {action && (
            <Link href={action.href}>
              <Button size="lg" className="gap-2">
                {action.cta} <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          )}
        </div>
        {action && (
          <div className="mt-6 flex items-center gap-2 border-t border-white/15 pt-4 text-xs text-white/55">
            <ActionIcon className="h-4 w-4 text-[#c3e8a0]" />
            <span>TradeSure keeps the rules; you stay in control of every signature.</span>
          </div>
        )}
      </section>

      {hasProfile === false && address && (
        <Link
          href={`/profile/${address}`}
          className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-marigold/30 bg-marigold-100/70 px-4 py-3.5 transition hover:border-marigold/60"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-marigold/20 text-[#7a4f08]" aria-hidden>
            <Shield className="h-[18px] w-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink">Add your seller profile</span>
            <span className="block text-xs text-muted">Buyers can check who they&rsquo;re paying. It&rsquo;s stored on Solana.</span>
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-forest">
            Set up profile <ArrowRight className="h-4 w-4" />
          </span>
        </Link>
      )}

      {/* Metrics first, then the list. One glance tells you where things stand. */}
      <section className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 [&>div]:border-white/80 [&>div]:bg-white/85 [&>div]:shadow-[0_8px_30px_-25px_rgba(23,49,37,0.45)]" aria-label="Trade summary">
        <Stat label="In escrow" value={formatUsdc(escrowAmount)} sub={inEscrow ? `${inEscrow} active ${inEscrow === 1 ? "deal" : "deals"}` : "Nothing locked right now"} />
        <Stat label="Needs review" value={needsReview} sub={needsReview ? "Parts waiting on a decision" : "You're all caught up"} />
        <Stat label="Completed" value={completed} sub="Deals fully delivered" progress={totalMilestones ? (settled / totalMilestones) * 100 : 0} />
        <Stat label="Total trades" value={trades.length} sub="Buying and selling" />
      </section>

      {/* Shortcuts */}
      <section className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          { href: "/new", title: "New trade", note: "From a chat or from scratch", icon: Plus },
          { href: "/dashboard", title: "My trades", note: "Filter by role and status", icon: List },
          { href: `/profile/${address}`, title: "My profile", note: "Onchain track record", icon: Shield },
        ].map(({ href, title, note, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex items-center gap-3 rounded-2xl border border-white/80 bg-white/80 px-4 py-4 shadow-[0_8px_30px_-25px_rgba(23,49,37,0.45)] transition duration-200 hover:-translate-y-0.5 hover:border-forest/25 hover:bg-white"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-forest-100 text-forest">
              <Icon className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{title}</span>
              <span className="block truncate text-xs text-muted">{note}</span>
            </span>
            <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </section>

      {/* Recent activity */}
      <section className="mt-9">
        <SectionHeader
          title="Recent activity"
          description="The latest deals connected to this wallet."
          action={
            <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:underline">
              See all trades <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />

        {error && (
          <Card className="border-clay/30 bg-clay-100/50">
            <p className="text-sm font-semibold text-clay">Couldn't load your trades</p>
            <p className="mt-1 text-sm text-muted">{error} You can still create trades while the network recovers.</p>
          </Card>
        )}

        {!error && !data && <SkeletonRows rows={3} />}

        {data && recent.length === 0 && (
          <EmptyState
            icon={<Sparkle />}
            title="No trades yet"
            description="Start with a WhatsApp chat. TradeSure drafts the parts, amounts and deadlines so you can focus on the work."
            action={<Link href="/new"><Button>Create your first trade</Button></Link>}
          />
        )}

        {data && recent.length > 0 && (
          <div className="space-y-2">
            {recent.map((trade) => {
              const role = wallet.publicKey && trade.buyer.equals(wallet.publicKey) ? "Buying" : "Selling";
              return (
                <TradeRow
                  key={trade.address.toBase58()}
                  trade={trade}
                  sub={`${role} · Created ${formatDate(trade.createdAt)}`}
                />
              );
            })}
          </div>
        )}

        {data && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card/60 px-4 py-3 text-xs text-muted">
            <Address value={address} chars={4} />
            <span className="hidden sm:inline">·</span>
            <span>{CLUSTER} network</span>
          </div>
        )}
      </section>

      {/* Designed zero state: a short orientation for a fresh wallet. */}
      {data && recent.length === 0 && (
        <section className="mt-5 rounded-2xl border border-line bg-card/60 p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold">New here? Three steps to your first payment</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {FIRST_STEPS.map((step) => (
              <div key={step.n} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forest-100 font-mono text-[11px] font-semibold text-forest">
                  {step.n}
                </span>
                <div>
                  <h3 className="text-sm font-semibold">{step.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{step.body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
