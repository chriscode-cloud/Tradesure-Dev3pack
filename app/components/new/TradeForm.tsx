"use client";

import { MAX_MILESTONES } from "@/lib/config";
import { formatUsdc, parseUsdc, toLocalInput } from "@/lib/format";
import type { ReviewUnit, TradeFormState } from "@/lib/tradeForm";
import { Button, Card, FieldError, Input, Label } from "@/components/ui";
import { ArrowRight, Plus, Trash } from "@/components/Icons";

interface Props {
  form: TradeFormState;
  setForm: (f: TradeFormState) => void;
  errors: Record<string, string>;
  showErrors: boolean;
  flagged: Set<string>;
  suggestedBuyer: string | null;
  onReview: () => void;
}

function SectionNumber({ n }: { n: number }) {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-forest-100 font-mono text-xs font-semibold text-forest" aria-hidden>
      {n}
    </span>
  );
}

export function TradeForm({ form, setForm, errors, showErrors, flagged, suggestedBuyer, onReview }: Props) {
  const err = (k: string) => (showErrors ? errors[k] : undefined);
  const set = <K extends keyof TradeFormState>(k: K, v: TradeFormState[K]) => setForm({ ...form, [k]: v });
  const setMs = (i: number, patch: Partial<TradeFormState["milestones"][number]>) =>
    set("milestones", form.milestones.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  const total = form.milestones.reduce((acc, m) => acc + (parseUsdc(m.amount) ?? 0n), 0n);

  return (
    <Card className="space-y-7">
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-tight">Trade terms</h2>
        <p className="mt-1 text-sm text-muted">Three short sections. Everything here is editable.</p>
      </div>

      {/* 1 — Basics */}
      <section className="space-y-4">
        <div className="flex items-center gap-2.5 border-b border-line/70 pb-2.5">
          <SectionNumber n={1} />
          <h3 className="text-sm font-semibold">The basics</h3>
        </div>
        <div>
          <Label htmlFor="title" hint="Shown to the buyer">
            What is this trade for?
          </Label>
          <Input id="title" value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Logo design for Ama's Bakery" invalid={!!err("title")} flagged={flagged.has("title")} maxLength={64} />
          <FieldError>{err("title")}</FieldError>
        </div>
        <div>
          <Label htmlFor="buyer" hint="Their Solana wallet">
            Who is buying?
          </Label>
          <Input id="buyer" value={form.buyer} onChange={(e) => set("buyer", e.target.value.trim())} placeholder="Buyer's wallet address" className="font-mono" invalid={!!err("buyer")} flagged={flagged.has("buyer_wallet")} spellCheck={false} autoComplete="off" />
          {suggestedBuyer && form.buyer !== suggestedBuyer && (
            <button type="button" onClick={() => set("buyer", suggestedBuyer)} className="mt-1.5 text-left text-xs font-medium text-forest underline decoration-forest/30 underline-offset-2 hover:decoration-forest">
              Use the address found in the chat ({suggestedBuyer.slice(0, 6)}…) — confirm it with the buyer first
            </button>
          )}
          <FieldError>{err("buyer")}</FieldError>
        </div>
      </section>

      {/* 2 — Payment parts */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-2.5">
          <div className="flex items-center gap-2.5">
            <SectionNumber n={2} />
            <h3 className="text-sm font-semibold">Payment parts</h3>
          </div>
          <span className="text-xs text-muted">Up to {MAX_MILESTONES}</span>
        </div>
        <div className="space-y-3">
          {form.milestones.map((m, i) => (
            <div key={i} className="rounded-2xl border border-line bg-paper/50 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted">
                  <span className="rounded-md bg-card px-1.5 py-0.5 font-mono text-forest">{String(i + 1).padStart(2, "0")}</span>
                  Part {i + 1}
                </span>
                {form.milestones.length > 1 && (
                  <button type="button" onClick={() => set("milestones", form.milestones.filter((_, j) => j !== i))} className="inline-flex items-center gap-1 text-xs font-medium text-clay hover:underline" aria-label={`Remove part ${i + 1}`}>
                    <Trash className="h-3.5 w-3.5" /> Remove
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-[1.4fr_0.8fr]">
                <div>
                  <Input value={m.label} onChange={(e) => setMs(i, { label: e.target.value })} placeholder="What's delivered (e.g. Initial concepts)" maxLength={32} flagged={flagged.has(`milestones.${i}.description`)} aria-label={`Part ${i + 1} description`} />
                </div>
                <div className="relative">
                  <Input
                    value={m.amount}
                    onChange={(e) => setMs(i, { amount: e.target.value.replace(/[^\d.]/g, "") })}
                    placeholder="0.00"
                    inputMode="decimal"
                    className="pr-14 text-right font-mono"
                    invalid={!!err(`milestones.${i}.amount`)}
                    flagged={flagged.has(`milestones.${i}.amount`)}
                    aria-label={`Part ${i + 1} amount in USDC`}
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted">USDC</span>
                </div>
              </div>
              <FieldError>{err(`milestones.${i}.amount`)}</FieldError>
              <div className="mt-3">
                <Label hint="If not delivered by then, the buyer can take this part back">Deliver by</Label>
                <Input type="datetime-local" value={m.deadline} onChange={(e) => setMs(i, { deadline: e.target.value })} invalid={!!err(`milestones.${i}.deadline`)} flagged={flagged.has(`milestones.${i}.deadline`)} />
                <FieldError>{err(`milestones.${i}.deadline`)}</FieldError>
              </div>
            </div>
          ))}
        </div>
        {form.milestones.length < MAX_MILESTONES && (
          <button
            type="button"
            onClick={() => {
              const last = form.milestones[form.milestones.length - 1];
              const base = last?.deadline ? new Date(last.deadline) : new Date();
              base.setDate(base.getDate() + 7);
              set("milestones", [...form.milestones, { label: "", amount: "", deadline: toLocalInput(base) }]);
            }}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line py-3 text-sm font-medium text-forest transition hover:border-forest hover:bg-forest-100/30"
          >
            <Plus className="h-4 w-4" /> Add a part
          </button>
        )}
        <FieldError>{err("milestones")}</FieldError>
        <div className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3.5 ${flagged.has("total_amount") ? "border border-marigold/40 bg-marigold-100/60" : "bg-forest"}`}>
          <span className={`text-sm font-medium ${flagged.has("total_amount") ? "text-[#7a4f08]" : "text-paper/80"}`}>Total the buyer pays into escrow</span>
          <span className={`font-mono text-xl font-semibold tabular ${flagged.has("total_amount") ? "text-[#7a4f08]" : "text-paper"}`}>{formatUsdc(total)} USDC</span>
        </div>
      </section>

      {/* 3 — Review window */}
      <section className="space-y-3">
        <div className="flex items-center gap-2.5 border-b border-line/70 pb-2.5">
          <SectionNumber n={3} />
          <h3 className="text-sm font-semibold">Review window</h3>
        </div>
        <p className="text-xs leading-relaxed text-muted">How long the buyer has to approve each delivery. After that, you can claim the payment automatically.</p>
        <div className="flex gap-2">
          <Input value={form.reviewValue} onChange={(e) => set("reviewValue", e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className="w-24 font-mono" invalid={!!err("review")} flagged={flagged.has("review_window_hours")} aria-label="Review time" />
          <select
            value={form.reviewUnit}
            onChange={(e) => set("reviewUnit", e.target.value as ReviewUnit)}
            className="h-11 flex-1 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-forest focus:ring-2 focus:ring-forest/15"
            aria-label="Review time unit"
          >
            <option value="minutes">minutes</option>
            <option value="hours">hours</option>
            <option value="days">days</option>
          </select>
        </div>
        <FieldError>{err("review")}</FieldError>
      </section>

      <div className="border-t border-line pt-5">
        <Button size="lg" className="w-full gap-2" onClick={onReview}>
          Review terms <ArrowRight className="h-4 w-4" />
        </Button>
        <p className="mt-2.5 text-center text-xs text-muted">You&rsquo;ll see a final summary before anything is signed.</p>
      </div>
    </Card>
  );
}
