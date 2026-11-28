"use client";

import Link from "next/link";
import { ProfileLookup } from "@/components/ProfileLookup";
import { BrandLink } from "@/components/Brand";
import { FooterNav } from "@/components/FooterNav";
import { TradingWorkspace } from "@/components/TradingWorkspace";
import { ArrowRight, Check, CheckCircle, Clock, Lock, Shield, Sparkle, Wallet } from "@/components/Icons";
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

const MILESTONES = [
  { label: "Initial concepts", amount: "50.00", status: "Paid to seller", tone: "bg-forest-100 text-forest" },
  { label: "Final files", amount: "50.00", status: "Delivered · in review", tone: "bg-sky-100 text-sky" },
];

const TRUST_POINTS = ["SPL USDC", "Program-owned PDA", "Onchain record"];

export default function Home() {
  const { authenticated } = useConnectWallet();

  // Signed-in users land straight in their trading workspace; everyone else
  // sees the marketing page.
  if (authenticated) return <TradingWorkspace />;

  return (
    <main className="overflow-hidden">
      {/* Hero: clear statement, one primary action, no decorative noise. */}
      <section className="border-b border-line bg-paper">
        <div className="mx-auto max-w-6xl px-4 pt-14 text-center sm:px-6 sm:pt-20">
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3.5 py-1.5 text-xs font-semibold text-muted shadow-card">
            <Wallet className="h-3.5 w-3.5 text-forest" />
            SPL USDC escrow on Solana
          </p>
          <h1 className="mx-auto mt-7 max-w-4xl font-display text-[2.6rem] font-semibold leading-[1.08] tracking-[-0.035em] sm:text-6xl lg:text-[4.25rem]">
            Deliver with confidence.
            <br />
            <span className="text-forest">Get paid with proof.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-pretty text-base leading-relaxed text-muted sm:text-lg">
            &ldquo;I&rsquo;ll pay you after&rdquo; costs small businesses every day. TradeSure turns a chat deal into an onchain agreement that pays out by rules neither side can break.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href="/new">
              <Button size="lg" className="gap-2">Create a trade <ArrowRight className="h-4 w-4" /></Button>
            </Link>
            <Link href="#how-it-works">
              <Button size="lg" variant="secondary">See how it works</Button>
            </Link>
          </div>
          <ul className="mx-auto mt-7 flex max-w-2xl flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-muted">
            {TRUST_POINTS.map((point) => (
              <li key={point} className="inline-flex items-center gap-1.5">
                <CheckCircle className="h-4 w-4 text-forest" />
                {point}
              </li>
            ))}
          </ul>
        </div>

        {/* Product preview: a calm, real-looking trade card rather than a toy mockup. */}
        <div className="relative mx-auto mt-14 max-w-6xl px-4 pb-20 sm:px-6 sm:pb-24">
          <div className="mx-auto max-w-[23rem]">
            <div className="absolute -left-24 top-20 hidden w-52 rounded-2xl border border-line bg-card p-4 shadow-lift lg:block">
              <p className="flex items-center gap-2 text-xs font-semibold text-muted"><Lock className="h-4 w-4 text-forest" /> In escrow</p>
              <p className="mt-2 font-mono text-xl font-semibold tabular">100.00 <span className="text-xs font-medium text-muted">USDC</span></p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">Held in a program-owned PDA</p>
            </div>
            <div className="absolute -right-24 top-44 hidden w-56 rounded-2xl border border-line bg-card p-4 shadow-lift lg:block">
              <p className="flex items-center gap-2 text-xs font-semibold text-muted"><Clock className="h-4 w-4 text-forest" /> Auto-release</p>
              <p className="mt-2 font-display text-2xl font-semibold text-forest">72h</p>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">Silence can&rsquo;t block payment</p>
            </div>

            <div className="relative rounded-[1.75rem] border border-line bg-card p-5 shadow-lift sm:p-6">
              <div className="mb-5 flex items-center justify-between border-b border-line pb-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-forest text-paper"><Check className="h-4 w-4" /></span>
                  <span className="font-display text-base font-semibold">TradeSure</span>
                </div>
                <span className="rounded-full bg-forest-100 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-forest">Live preview</span>
              </div>
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-display text-xl font-semibold leading-snug">Logo design for Ama&rsquo;s Bakery</h2>
                <span className="shrink-0 rounded-full bg-sky-100 px-2 py-1 text-[10px] font-semibold text-sky">In escrow</span>
              </div>
              <p className="mt-3 font-mono text-2xl font-semibold tabular">100.00 <span className="text-xs font-medium text-muted">USDC</span></p>
              <div className="mt-3 flex items-center justify-between text-[11px] font-medium text-muted">
                <span>50% settled</span><span>Part 2 of 2</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-2">
                <div className="h-full w-1/2 rounded-full bg-forest" />
              </div>
              <div className="dotted-rule my-5" />
              <ol className="space-y-3.5">
                {MILESTONES.map((m, i) => (
                  <li key={m.label} className="flex gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest-100 font-mono text-[11px] font-semibold text-forest">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-semibold">{m.label}</p>
                        <p className="font-mono text-sm tabular">{m.amount}</p>
                      </div>
                      <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${m.tone}`}>{m.status}</span>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="dotted-rule my-5" />
              <p className="flex gap-2.5 rounded-2xl bg-paper/70 p-3 text-xs leading-relaxed text-muted">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-forest" />
                If the buyer doesn&rsquo;t approve within <strong className="font-semibold text-ink">72 hours</strong>, the seller is paid automatically.
              </p>
              <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                <span>Non-custodial</span><span>SPL USDC · PDA escrow</span>
              </div>
            </div>
            <div className="absolute -bottom-3 left-1/2 hidden -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-line bg-card px-3.5 py-2 text-xs font-semibold shadow-card sm:inline-flex">
              <CheckCircle className="h-4 w-4 text-forest" />
              Terms enforced by code, not promises
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="border-b border-line bg-card/40 scroll-mt-20">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">From chat to paid in three steps</h2>
            <p className="max-w-sm text-sm leading-relaxed text-muted">No invoices to chase, no awkward follow-ups. The agreement does the remembering.</p>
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
        <div className="grid gap-4 md:grid-cols-3">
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
