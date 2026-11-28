"use client";

import { useState } from "react";
import { buildApprove, buildClaim, buildDispute, buildRefund, buildSubmitDelivery } from "@/lib/actions";
import { formatCountdown, formatDate, formatUsdc, isZeroBytes } from "@/lib/format";
import { useProgram, useTx } from "@/lib/hooks";
import { milestoneView } from "@/lib/rules";
import type { DeliveryInfo, Milestone, Role, Trade } from "@/lib/types";
import { Button, MilestoneBadge } from "@/components/ui";
import { DeliveryForm } from "./DeliveryForm";
import { Evidence } from "./Evidence";
import { ReminderButton } from "./ReminderButton";

export function MilestoneCard({ trade, m, role, now, delivery }: { trade: Trade; m: Milestone; role: Role; now: number; delivery?: DeliveryInfo }) {
  const program = useProgram();
  const { run, pending } = useTx();
  const [delivering, setDelivering] = useState(false);
  const [confirmDispute, setConfirmDispute] = useState(false);
  const view = milestoneView(trade, m, role, now);
  const key = (a: string) => `${a}-${m.index}`;
  const busy = (a: string) => pending === key(a);
  const remaining = view.countdownTo ? view.countdownTo - now : 0;

  return (
    <article className="rounded-3xl border border-line bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Part {m.index + 1}</p>
          <h3 className="mt-0.5 font-display text-xl font-semibold">{m.label || `Part ${m.index + 1}`}</h3>
        </div>
        <p className="font-mono text-xl font-semibold tabular">{formatUsdc(m.amount)}</p>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <MilestoneBadge status={m.status} />
        <span className="text-xs text-muted">Due {formatDate(m.deadline)}</span>
      </div>

      <p className="mt-3 text-sm">{view.headline}</p>

      {view.countdownTo && remaining > 0 && (
        <div className="mt-3 flex items-center gap-3 rounded-2xl bg-paper-2 px-4 py-2.5">
          <span className="text-xs font-medium text-muted">{view.countdownLabel}</span>
          <span className="ml-auto font-mono text-lg font-semibold tabular">{formatCountdown(remaining)}</span>
        </div>
      )}

      {m.status === "Resolved" && (
        <p className="mt-2 text-sm text-muted">
          Seller received {formatUsdc((m.amount * BigInt(m.sellerBps)) / 10000n)} · buyer received {formatUsdc(m.amount - (m.amount * BigInt(m.sellerBps)) / 10000n)}
        </p>
      )}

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
          <div className="mt-4 flex flex-wrap gap-2">
            {view.actions.includes("deliver") && <Button onClick={() => setDelivering(true)}>Submit delivery</Button>}
            {view.actions.includes("approve") && (
              <Button loading={busy("approve")} onClick={() => run(key("approve"), `Part ${m.index + 1} paid to seller`, () => buildApprove(program, trade, m.index))}>
                Approve &amp; pay {formatUsdc(m.amount)}
              </Button>
            )}
            {view.actions.includes("claim") && (
              <Button loading={busy("claim")} onClick={() => run(key("claim"), "Payment claimed", () => buildClaim(program, trade, m.index))}>
                Claim payment
              </Button>
            )}
            {view.actions.includes("refund") && (
              <Button loading={busy("refund")} onClick={() => run(key("refund"), "Funds returned to you", () => buildRefund(program, trade, m.index))}>
                Reclaim {formatUsdc(m.amount)} USDC
              </Button>
            )}
            {view.actions.includes("dispute") &&
              (confirmDispute ? (
                <div className="w-full rounded-2xl border border-clay/30 bg-clay-100/60 p-3 text-sm">
                  <p className="text-clay">This freezes {formatUsdc(m.amount)} USDC until the arbitrator decides. Message the seller first if you can.</p>
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setConfirmDispute(false)}>
                      Back
                    </Button>
                    <Button size="sm" variant="danger" loading={busy("dispute")} onClick={() => run(key("dispute"), "Dispute raised", () => buildDispute(program, trade, m.index))}>
                      Raise dispute
                    </Button>
                  </div>
                </div>
              ) : (
                <Button variant="danger" onClick={() => setConfirmDispute(true)}>
                  Raise a dispute
                </Button>
              ))}
          </div>
        )
      )}

      {(role === "seller" || role === "buyer") && trade.status === "Funded" && (m.status === "Pending" || m.status === "Delivered") && (
        <ReminderButton trade={trade} m={m} role={role} />
      )}
    </article>
  );
}
