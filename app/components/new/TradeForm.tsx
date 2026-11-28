"use client";

import { MAX_MILESTONES } from "@/lib/config";
import { formatUsdc, parseUsdc, toLocalInput } from "@/lib/format";
import type { ReviewUnit, TradeFormState } from "@/lib/tradeForm";
import { Button, Card, FieldError, Input, Label } from "@/components/ui";

interface Props {
  form: TradeFormState;
  setForm: (f: TradeFormState) => void;
  errors: Record<string, string>;
  showErrors: boolean;
  flagged: Set<string>;
  suggestedBuyer: string | null;
  onReview: () => void;
}

export function TradeForm({ form, setForm, errors, showErrors, flagged, suggestedBuyer, onReview }: Props) {
  const err = (k: string) => (showErrors ? errors[k] : undefined);
  const set = <K extends keyof TradeFormState>(k: K, v: TradeFormState[K]) => setForm({ ...form, [k]: v });
  const setMs = (i: number, patch: Partial<TradeFormState["milestones"][number]>) =>
    set(
      "milestones",
      form.milestones.map((m, j) => (j === i ? { ...m, ...patch } : m)),
    );
  const total = form.milestones.reduce((acc, m) => acc + (parseUsdc(m.amount) ?? 0n), 0n);

  return (
    <Card className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-semibold">Trade terms</h2>
        <p className="text-sm text-muted">Everything here is editable. Nothing is signed until you review it.</p>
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
          Buyer
        </Label>
        <Input id="buyer" value={form.buyer} onChange={(e) => set("buyer", e.target.value.trim())} placeholder="Buyer's wallet address" className="font-mono" invalid={!!err("buyer")} flagged={flagged.has("buyer_wallet")} spellCheck={false} autoComplete="off" />
        {suggestedBuyer && form.buyer !== suggestedBuyer && (
          <button type="button" onClick={() => set("buyer", suggestedBuyer)} className="mt-1.5 text-xs font-medium text-forest underline">
            Use address found in the chat ({suggestedBuyer.slice(0, 6)}…), but confirm it with the buyer first
          </button>
        )}
        <FieldError>{err("buyer")}</FieldError>
      </div>

      <div>
        <div className="mb-2 flex items-baseline justify-between">
          <p className="text-sm font-medium">Payment parts</p>
          <p className="text-xs text-muted">Up to {MAX_MILESTONES}</p>
        </div>
        <div className="space-y-3">
          {form.milestones.map((m, i) => (
            <div key={i} className="rounded-2xl border border-line bg-paper/50 p-3.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">Part {i + 1}</span>
                {form.milestones.length > 1 && (
                  <button type="button" onClick={() => set("milestones", form.milestones.filter((_, j) => j !== i))} className="text-xs text-clay hover:underline">
                    Remove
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
                <Input
                  type="datetime-local"
                  value={m.deadline}
                  onChange={(e) => setMs(i, { deadline: e.target.value })}
                  invalid={!!err(`milestones.${i}.deadline`)}
                  flagged={flagged.has(`milestones.${i}.deadline`)}
                />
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
            className="mt-3 w-full rounded-2xl border border-dashed border-line py-3 text-sm font-medium text-forest hover:border-forest"
          >
            + Add a part
          </button>
        )}
        <FieldError>{err("milestones")}</FieldError>
        <div className={`mt-4 flex items-center justify-between rounded-2xl px-4 py-3 ${flagged.has("total_amount") ? "bg-marigold-100" : "bg-paper-2"}`}>
          <span className="text-sm font-medium">Total the buyer pays into escrow</span>
          <span className="font-mono text-lg font-semibold tabular">{formatUsdc(total)} USDC</span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label hint="After each delivery">Review time</Label>
          <div className="flex gap-2">
            <Input value={form.reviewValue} onChange={(e) => set("reviewValue", e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className="w-24 font-mono" invalid={!!err("review")} flagged={flagged.has("review_window_hours")} aria-label="Review time" />
            <select
              value={form.reviewUnit}
              onChange={(e) => set("reviewUnit", e.target.value as ReviewUnit)}
              className="h-11 flex-1 rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-forest"
              aria-label="Review time unit"
            >
              <option value="minutes">minutes</option>
              <option value="hours">hours</option>
              <option value="days">days</option>
            </select>
          </div>
          <FieldError>{err("review")}</FieldError>
        </div>
        <div>
          <Label htmlFor="arb" hint="Settles disagreements">
            Arbitrator
          </Label>
          <Input id="arb" value={form.arbitrator} onChange={(e) => set("arbitrator", e.target.value.trim())} placeholder="Arbitrator wallet" className="font-mono" invalid={!!err("arbitrator")} spellCheck={false} />
          <FieldError>{err("arbitrator")}</FieldError>
        </div>
      </div>

      <Button size="lg" className="w-full" onClick={onReview}>
        Review terms
      </Button>
    </Card>
  );
}
