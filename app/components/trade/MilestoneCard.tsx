"use client";

import { useState } from "react";
import { buildApprove, buildClaim, buildRefund, buildSubmitDelivery } from "@/lib/actions";
import { formatCountdown, formatDate, formatUsdc, isZeroBytes } from "@/lib/format";
import { useProgram, useTx } from "@/lib/hooks";
import { milestoneView } from "@/lib/rules";
import type { DeliveryInfo, Milestone, Role, Trade } from "@/lib/types";
import { ArrowRight, CheckCircle, Clock, Shield } from "@/components/Icons";
import { Button, MilestoneBadge } from "@/components/ui";
import { DeliveryForm } from "./DeliveryForm";
import { Evidence } from "./Evidence";
import { ReminderButton } from "./ReminderButton";

export function MilestoneCard({ trade, m, role, now, delivery }: { trade: Trade; m: Milestone; role: Role; now: number; delivery?: DeliveryInfo }) {
  const program = useProgram();
  const { run, pending } = useTx();
  const [delivering, setDelivering] = useState(false);
  const view = milestoneView(trade, m, role, now);
  const key = (a: string) => `${a}-${m.index}`;
  const busy = (a: string) => pending === key(a);
  const remaining = view.countdownTo ? view.countdownTo - now : 0;
  const settled = m.status === "Released" || m.status === "Refunded";

  return (
    <article className={`rounded-2xl border bg-card shadow-card transition-colors ${settled ? "border-line/70" : "border-forest/20"}`}>
      {/* Part header: always visible, money beside status. */}
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-semibold ${settled ? "bg-forest-100 text-forest" : "bg-paper-2 text-muted"}`} aria-hidden>
            {String(m.index + 1).padStart(2, "0")}
          </span>
          <div className="min-w-0">
            <h3 className="truncate font-display text-lg font-semibold">{m.label || `Part ${m.index + 1}`}</h3>
            <p className="mt-0.5 text-xs text-muted">Due {formatDate(m.deadline)}</p>
          </div>
        </div>
        <div className="text-right">
          <p className="font-mono text-lg font-semibold tabular">{formatUsdc(m.amount)}</p>
          <p className="text-[11px] text-muted">USDC</p>
        </div>
      </div>

      {/* Status + what happens next. */}
      <div className="flex flex-wrap items-center gap-2 border-t border-line/70 bg-paper/40 px-4 py-3 sm:px-5">
        <MilestoneBadge status={m.status} />
        <span className={`text-sm ${settled ? "text-muted" : "font-medium text-ink"}`}>{view.headline}</span>
      </div>

      <div className="space-y-3 p-4 sm:p-5">
        {view.countdownTo && remaining > 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-line bg-paper/70 px-3.5 py-2.5">
            <Clock className="h-4 w-4 shrink-0 text-forest" />
            <span className="text-xs font-medium text-muted">{view.countdownLabel}</span>
            <span className="ml-auto font-mono text-base font-semibold tabular">{formatCountdown(remaining)}</span>
          </div>
        )}

        {/* Progressive detail: evidence appears only when it exists. */}
        {!isZeroBytes(m.evidenceHash) && <Evidence onchainHash={m.evidenceHash} delivery={delivery} />}

        {delivering ? (
          <DeliveryForm
            busy={busy("deliver")}
            onCancel={() => setDelivering(false)}
            onSubmit={async (hash, uri) => {
              const sig = await run(key("deliver"), "Delivery submitted", () => buildSubmitDelivery(program, trade, m.index, hash, uri));
              if (sig) setDelivering(false);
            }}
          />
        ) : (
          view.actions.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t border-line/70 pt-3">
              {view.actions.includes("deliver") && (
                <Button onClick={() => setDelivering(true)} className="gap-2">
                  Submit delivery <ArrowRight className="h-4 w-4" />
                </Button>
              )}
              {view.actions.includes("approve") && (
                <Button loading={busy("approve")} onClick={() => run(key("approve"), `Part ${m.index + 1} paid to seller`, () => buildApprove(program, trade, m.index))} className="gap-2">
                  <CheckCircle className="h-4 w-4" /> Approve &amp; pay {formatUsdc(m.amount)}
                </Button>
              )}
              {view.actions.includes("claim") && (
                <Button loading={busy("claim")} onClick={() => run(key("claim"), "Payment claimed", () => buildClaim(program, trade, m.index))} className="gap-2">
                  Claim payment <ArrowRight className="h-4 w-4" />
                </Button>
              )}
              {view.actions.includes("refund") && (
                <Button variant="secondary" loading={busy("refund")} onClick={() => run(key("refund"), "Funds returned to you", () => buildRefund(program, trade, m.index))} className="gap-2">
                  <Shield className="h-4 w-4" /> Reclaim {formatUsdc(m.amount)} USDC
                </Button>
              )}
            </div>
          )
        )}

        {(role === "seller" || role === "buyer") && trade.status === "Funded" && (m.status === "Pending" || m.status === "Delivered") && (
          <ReminderButton trade={trade} m={m} role={role} />
        )}
      </div>
    </article>
  );
}
