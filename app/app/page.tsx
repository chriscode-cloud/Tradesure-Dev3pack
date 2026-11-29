"use client";

import Link from "next/link";
import { ProfileLookup } from "@/components/ProfileLookup";
import { BrandLink } from "@/components/Brand";
import { FooterNav } from "@/components/FooterNav";
import { TradingWorkspace } from "@/components/TradingWorkspace";
import { ArrowRight, Check, CheckCircle, Clock, List, Lock, Plus, Shield, Sparkle, User, Wallet } from "@/components/Icons";
import { Button } from "@/components/ui";
import { useConnectWallet } from "@/components/ConnectWalletProvider";

const STEPS = [
  {
    n: "01",
    title: "Paste the deal",
    body: "Drop in the WhatsApp chat or type it in one line. The assistant drafts the parts, amounts and dates, and flags anything that doesn't add up.",
    icon: Sparkle,
  },
  {
    n: "02",
    title: "Buyer funds escrow",
    body: "Share one link. Your client reviews the terms on their phone and locks SPL USDC in a program-owned PDA.",
    icon: Lock,
  },
  {
    n: "03",
    title: "Deliver, get paid",
    body: "Submit proof for each part. Approved parts pay out instantly; if the buyer goes quiet, you're paid automatically when review time ends.",
    icon: Shield,
  },
];

const GUARANTEES = [
  {
    who: "For sellers",
    id: "for-sellers",
    note: "Get paid even when the buyer goes quiet.",
    lines: ["Money is locked before you start", "Silence can't block payment", "Every paid trade builds your record"],
    icon: Shield,
  },
  {
    who: "For buyers",
    id: "for-buyers",
    note: "Funds move only when the rules are met.",
    lines: ["Pay only for delivered work", "Missed deadline? Take it back", "Agree to cancel at any time"],
    icon: Lock,
  },
];

const ACTIVITY = [
  {
    title: "Brand identity",
    note: "From Studio Nord · 10:24",
    amount: "+250.00",
    status: "Paid",
    tone: "bg-forest-100 text-forest",
    amountTone: "text-forest",
    icon: Wallet,
    iconTone: "bg-forest-100 text-forest",
  },
  {
    title: "Landing page",
    note: "To Amos · 09:10",
    amount: "−120.00",
    status: "Escrow",
    tone: "bg-sky-100 text-sky",
    amountTone: "text-ink",
    icon: Lock,
    iconTone: "bg-sky-100 text-sky",
  },
  {
    title: "Logo concepts",
    note: "From Ama’s Bakery · Yesterday",
    amount: "+80.00",
    status: "Review",
    tone: "bg-marigold-100 text-[#8a5a0b]",
    amountTone: "text-forest",
    icon: Clock,
    iconTone: "bg-marigold-100 text-[#8a5a0b]",
  },
];

const ACTIONS = [
  { label: "New", icon: Plus },
  { label: "Fund", icon: Wallet },
  { label: "Release", icon: Shield },
  { label: "Profile", icon: User },
];

const TRUST_POINTS = ["AI-drafted terms", "SPL USDC escrow", "Onchain record"];

/** A mobile-banking style view of the same escrow data, used as the hero preview. */
function BankingPreview() {
  return (
    <div className="relative mx-auto w-full max-w-[23rem]">
      <div className="rounded-[2.5rem] border border-line bg-[#14231c] p-2 shadow-lift">
        <div className="overflow-hidden rounded-[2rem] bg-paper">
          {/* Faux status bar keeps the preview unmistakably phone-first. */}
          <div className="flex items-center justify-between px-5 pb-1 pt-3 font-mono text-[10px] font-semibold text-ink">
            <span>9:41</span>
            <span className="flex items-center gap-1" aria-hidden>
              <span className="h-1.5 w-1.5 rounded-full bg-forest" />
              <span className="h-1.5 w-3 rounded-full bg-forest" />
              <span className="h-1.5 w-4 rounded-full border border-forest/40" />
            </span>
          </div>

          <div className="px-4 pb-4">
            <div className="relative isolate overflow-hidden rounded-[1.5rem] bg-forest p-4 text-paper">
              <div className="pointer-events-none absolute -right-12 -top-16 -z-10 h-48 w-48 rounded-full border border-paper/10 bg-paper/[0.04] blur-xl" />
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-paper/60">Total balance</p>
                <span className="rounded-full bg-paper/10 px-2 py-0.5 text-[10px] font-semibold text-paper/80">All trades</span>
              </div>
              <p className="mt-2 font-display text-[2rem] font-semibold leading-none tabular">
                12,480.00 <span className="font-sans text-xs font-medium text-paper/60">USDC</span>
              </p>
              <div className="mt-3 flex items-center gap-2">
                <span className="rounded-full bg-lime-100 px-2 py-0.5 text-[10px] font-semibold text-lime">+8.2%</span>
                <span className="text-[11px] text-paper/60">settled this month</span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2">
              {ACTIONS.map(({ label, icon: Icon }) => (
                <div key={label} className="flex flex-col items-center gap-1.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl border border-line bg-card text-forest shadow-sm">
                    <Icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="text-[10px] font-semibold text-muted">{label}</span>
                </div>
              ))}
            </div>

            <div className="mt-5 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold">Recent activity</h3>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-forest">See all <ArrowRight className="h-3 w-3" /></span>
            </div>
            <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Today</p>

            <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-card">
              {ACTIVITY.map(({ title, note, amount, status, tone, amountTone, icon: Icon, iconTone }) => (
                <li key={title} className="flex items-center gap-2.5 px-3 py-2.5">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconTone}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">{title}</span>
                    <span className="block truncate text-[10px] text-muted">{note}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className={`block font-mono text-[13px] font-semibold tabular ${amountTone}`}>{amount}</span>
                    <span className={`mt-0.5 inline-block rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${tone}`}>{status}</span>
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-4 flex items-center justify-around border-t border-line pt-3">
              {[
                { label: "Home", icon: Sparkle, active: true },
                { label: "Trades", icon: List, active: false },
                { label: "New", icon: Plus, active: false },
                { label: "Profile", icon: User, active: false },
              ].map(({ label, icon: Icon, active }) => (
                <span key={label} className={`flex flex-col items-center gap-0.5 ${active ? "text-forest" : "text-muted/60"}`}>
                  <Icon className="h-4 w-4" />
                  <span className="text-[9px] font-semibold">{label}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="absolute -left-20 top-28 hidden w-48 rounded-2xl border border-line bg-card p-4 shadow-lift lg:block">
        <p className="flex items-center gap-2 text-xs font-semibold text-muted"><Wallet className="h-4 w-4 text-forest" /> Non-custodial</p>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">Funds sit in a program PDA, never with TradeSure.</p>
      </div>
      <div className="absolute -bottom-4 right-0 hidden items-center gap-2 rounded-full border border-line bg-card px-3.5 py-2 text-xs font-semibold shadow-card lg:inline-flex">
        <CheckCircle className="h-4 w-4 text-forest" /> Terms enforced by code
      </div>
    </div>
  );
}

export default function Home() {
  const { authenticated } = useConnectWallet();

  // Signed-in users land straight in their trading workspace; everyone else
  // sees the marketing page.
  if (authenticated) return <TradingWorkspace />;

  return (
    <main className="overflow-hidden">
      {/* Hero: mobile-banking style preview, stacked on phones and paired with the copy on laptop. */}
      <section className="border-b border-line bg-paper">
        <div className="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-16 lg:grid lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-14 lg:pb-24">
          <div className="text-center lg:text-left">
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3.5 py-1.5 text-xs font-semibold text-muted shadow-card">
              <Sparkle className="h-3.5 w-3.5 text-forest" />
              AI-drafted terms, onchain enforcement
            </p>
            <h1 className="mx-auto mt-7 max-w-2xl font-display text-[2.5rem] font-semibold leading-[1.08] tracking-[-0.035em] sm:text-5xl lg:mx-0 lg:text-[3.5rem]">
              Turn a chat deal into
              <span className="block text-forest">a paid agreement.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-pretty text-base leading-relaxed text-muted sm:text-lg lg:mx-0">
              TradeSure reads the deal, drafts fair milestones, and locks USDC in escrow. Proof goes in; payment goes out. No chasing, no awkward follow-ups.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
              <Link href="/new">
                <Button size="lg" className="gap-2">Create a trade <ArrowRight className="h-4 w-4" /></Button>
              </Link>
              <Link href="#how-it-works">
                <Button size="lg" variant="secondary">See how it works</Button>
              </Link>
            </div>
            <ul className="mx-auto mt-7 flex max-w-2xl flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-muted lg:mx-0 lg:justify-start">
              {TRUST_POINTS.map((point) => (
                <li key={point} className="inline-flex items-center gap-1.5">
                  <CheckCircle className="h-4 w-4 text-forest" />
                  {point}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-14 lg:mt-0">
            <BankingPreview />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="border-b border-line bg-card/40 scroll-mt-20">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">From chat to paid in three steps</h2>
            <p className="max-w-sm text-sm leading-relaxed text-muted">The agreement remembers the rules so you don&rsquo;t have to ask twice.</p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {STEPS.map((step) => (
              <article key={step.n} className="rounded-2xl border border-line bg-card p-6 shadow-card transition-colors hover:border-forest/25">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-forest-100 text-forest"><step.icon className="h-5 w-5" /></span>
                  <span className="font-mono text-xs text-muted">{step.n}</span>
                </div>
                <h3 className="mt-5 font-display text-xl font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Guarantees + lookup */}
      <section id="guarantees" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20">
        <div className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
          <div className="grid gap-4 sm:grid-cols-2">
            {GUARANTEES.map((g) => (
              <article id={g.id} key={g.who} className="scroll-mt-24 rounded-2xl border border-line bg-card p-6 shadow-card">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest-100 text-forest"><g.icon className="h-[18px] w-[18px]" /></span>
                  <h3 className="font-display text-xl font-semibold">{g.who}</h3>
                </div>
                <p className="mt-3 text-sm text-muted">{g.note}</p>
                <ul className="mt-4 space-y-3 border-t border-line pt-4">
                  {g.lines.map((line) => (
                    <li key={line} className="flex gap-2.5 text-sm">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
                      {line}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
          <div id="check-seller" className="scroll-mt-24 rounded-2xl bg-forest p-6 text-paper shadow-card">
            <h3 className="font-display text-xl font-semibold">Check a seller</h3>
            <p className="mt-1 text-sm leading-relaxed text-paper/75">Every completed trade is recorded on Solana. Paste a wallet to see its verified history.</p>
            <ProfileLookup />
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <div className="flex flex-col items-start gap-6 rounded-2xl border border-line bg-card p-8 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-10">
          <h2 className="max-w-xl font-display text-2xl font-semibold tracking-tight sm:text-3xl">Turn the next &ldquo;I&rsquo;ll pay you after&rdquo; into a real agreement.</h2>
          <Link href="/new"><Button size="lg" className="shrink-0 gap-2">Create a trade <ArrowRight className="h-4 w-4" /></Button></Link>
        </div>
      </section>

      <footer className="border-t border-line bg-card/60">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1fr_auto]">
          <div>
            <BrandLink />
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">Milestone escrow for small businesses. Built on Solana with SPL USDC.</p>
          </div>
          <FooterNav />
        </div>
        <div className="border-t border-line px-4 py-4 text-center text-xs text-muted">
          Escrow reduces payment risk; it can&rsquo;t judge work quality on its own.
        </div>
      </footer>
    </main>
  );
}
