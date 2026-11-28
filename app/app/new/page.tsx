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
import { Card, PageHeading, PageShell } from "@/components/ui";

type Step = "edit" | "review" | "done";

export default function NewTradePage() {
  const wallet = useWallet();
  const { open } = useConnectWallet();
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
        arbitrator: parsed.arbitrator,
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
    }
  }

  if (step === "done" && created) {
    return (
      <PageShell narrow>
        <Card className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-forest-100 text-2xl text-forest">✓</div>
          <h1 className="font-display text-3xl font-semibold">Trade created</h1>
          <p className="mt-2 text-muted">Send this link to your buyer. They&rsquo;ll see the terms and fund the escrow from their phone.</p>
          <div className="mt-6 text-left">
            <ShareLink trade={created.address} title={created.parsed.title} total={formatUsdc(created.parsed.total)} />
          </div>
          <Link href={`/trade/${created.address}`} className="mt-4 inline-block text-sm font-semibold text-forest underline">
            Open trade page →
          </Link>
        </Card>
      </PageShell>
    );
  }

  if (step === "review" && parsed) {
    return (
      <PageShell>
        <ReviewStep
          trade={parsed}
          openFlags={(agent?.draft.flags ?? []).filter((f) => f.severity !== "info").length}
          onBack={() => setStep("edit")}
          onSign={wallet.connected ? sign : open}
          signing={pending === "create"}
          connected={wallet.connected}
        />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeading title="New trade" description="Let the assistant draft it, or fill the terms yourself. Nothing is signed until you review it.">
        {wallet.publicKey && <SellerBadge stats={stats} wallet={wallet.publicKey.toBase58()} you />}
      </PageHeading>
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
          onReview={() => {
            setShowErrors(true);
            if (parsed) {
              setStep("review");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          }}
        />
      </div>
    </PageShell>
  );
}
