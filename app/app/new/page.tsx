"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import type { AgentResponse } from "@/lib/agent/types";
import { buildCreateTrade } from "@/lib/actions";
import { USDC_MINT } from "@/lib/config";
import { formatUsdc } from "@/lib/format";
import { useChainNow, useProgram, useSellerStats, useTx } from "@/lib/hooks";
import { draftToForm, emptyForm, flagKey, validateForm, type ParsedTrade } from "@/lib/tradeForm";
import { AgentPanel } from "@/components/new/AgentPanel";
import { TradeForm } from "@/components/new/TradeForm";
import { ReviewStep } from "@/components/new/ReviewStep";
import { ShareLink } from "@/components/ShareLink";
import { SellerBadge } from "@/components/SellerBadge";
import { useConnectWallet } from "@/components/ConnectWalletProvider";
import { ArrowRight, CheckCircle } from "@/components/Icons";
import { Button, Card, PageHeading, PageShell, Stepper } from "@/components/ui";

type Step = "edit" | "review" | "done";
const STEPS = ["Draft terms", "Review", "Share link"];
const stepIndex: Record<Step, number> = { edit: 0, review: 1, done: 2 };

export default function NewTradePage() {
  const wallet = useWallet();
  const { open, authenticated } = useConnectWallet();
  const program = useProgram();
  const now = useChainNow(5000);
  const { run, pending } = useTx();
  const { stats } = useSellerStats(wallet.publicKey);

  const [form, setForm] = useState(emptyForm);
  const [step, setStep] = useState<Step>("edit");
  const [showErrors, setShowErrors] = useState(false);
  const [agent, setAgent] = useState<AgentResponse | null>(null);
  const [created, setCreated] = useState<{ address: string; parsed: ParsedTrade } | null>(null);

  const { errors, parsed } = useMemo(() => validateForm(form, wallet.publicKey, now), [form, wallet.publicKey, now]);
  const flagged = useMemo(() => new Set((agent?.draft.flags ?? []).filter((f) => f.severity !== "info").map((f) => flagKey(f.field))), [agent]);
  const openFlags = (agent?.draft.flags ?? []).filter((f) => f.severity !== "info").length;

  // Trade drafting and creation are wallet features. Keep the entire surface
  // behind the verified wallet session instead of exposing a partial form.
  if (!authenticated) {
    return (
      <PageShell narrow>
        <Card className="overflow-hidden border-forest/15 bg-gradient-to-br from-card via-card to-forest-100/45 text-center sm:p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-forest text-paper"><CheckCircle className="h-6 w-6" /></span>
          <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-forest">Wallet required</p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">Create a trade</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">Connect and verify your Solana wallet to draft terms, create escrow agreements, and manage your trades.</p>
          <Button className="mt-5" onClick={open}>Connect wallet to continue</Button>
        </Card>
      </PageShell>
    );
  }

  function onDraft(r: AgentResponse) {
    setAgent(r);
    setForm((f) => draftToForm(r.draft, f));
    setShowErrors(true);
  }

  async function sign() {
    if (!parsed || !wallet.publicKey) return;
    let tradeAddress = "";
    const sig = await run("create", "Trade created", async () => {
      const { trade, ixs } = await buildCreateTrade(program, {
        seller: wallet.publicKey!,
        buyer: parsed.buyer,
        mint: USDC_MINT,
        title: parsed.title,
        milestones: parsed.milestones,
        reviewWindow: parsed.reviewWindow,
      });
      tradeAddress = trade.toBase58();
      return ixs;
    });
    if (sig) {
      setCreated({ address: tradeAddress, parsed });
      setStep("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  const toReview = () => {
    setShowErrors(true);
    if (parsed) {
      setStep("review");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };
  const backToEdit = () => {
    setStep("edit");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /** Stepper stays visible across all three states so the user always knows where they are. */
  const progress = (
    <div className="mb-6 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-card">
      <Stepper steps={STEPS} current={stepIndex[step]} />
      <p className="mt-2.5 border-t border-line/70 pt-2.5 text-xs text-muted">
        {step === "edit" && "Nothing is signed yet — edit freely. The assistant only drafts."}
        {step === "review" && "This is exactly what the buyer will see. Signing writes it to Solana."}
        {step === "done" && "The trade exists onchain. Share the link so the buyer can fund it."}
      </p>
    </div>
  );

  if (step === "done" && created) {
    return (
      <PageShell narrow>
        {progress}
        <Card className="text-center sm:p-8">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-forest-100 text-forest">
            <CheckCircle className="h-8 w-8" />
          </span>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Trade created</h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            Send this link to your buyer. They&rsquo;ll see the terms and fund the escrow from their phone.
          </p>
          <div className="mt-6 text-left">
            <ShareLink trade={created.address} title={created.parsed.title} total={formatUsdc(created.parsed.total)} />
          </div>
          <div className="mt-6 flex flex-col gap-2 border-t border-line pt-5 sm:flex-row">
            <Link href={`/trade/${created.address}`} className="flex-1">
              <Button variant="secondary" className="w-full">Open trade page</Button>
            </Link>
            <Link href="/dashboard" className="flex-1">
              <Button className="w-full gap-2">See my trades <ArrowRight className="h-4 w-4" /></Button>
            </Link>
          </div>
        </Card>
      </PageShell>
    );
  }

  if (step === "review" && parsed) {
    return (
      <PageShell>
        {progress}
        <ReviewStep
          trade={parsed}
          openFlags={openFlags}
          onBack={backToEdit}
          onSign={authenticated ? sign : open}
          signing={pending === "create"}
          connected={authenticated}
        />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeading title="New trade" description="Let the assistant draft it, or fill the terms yourself. Nothing is signed until you review it.">
        {wallet.publicKey && <SellerBadge stats={stats} wallet={wallet.publicKey.toBase58()} you />}
      </PageHeading>
      {progress}
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <AgentPanel onDraft={onDraft} />
        </div>
        <TradeForm
          form={form}
          setForm={setForm}
          errors={errors}
          showErrors={showErrors}
          flagged={flagged}
          suggestedBuyer={agent?.suggested_buyer_wallet ?? null}
          onReview={toReview}
        />
      </div>
    </PageShell>
  );
}
