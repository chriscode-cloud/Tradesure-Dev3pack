"use client";

import { buildReminder } from "@/lib/agent/local";
import { formatDate, formatUsdc } from "@/lib/format";
import type { Milestone, Trade } from "@/lib/types";

/** Drafts a polite WhatsApp nudge locally and opens WhatsApp. It never sends by itself. */
export function ReminderButton({ trade, m, role }: { trade: Trade; m: Milestone; role: "seller" | "buyer" }) {
  const audience = role === "seller" ? "buyer" : "seller";
  const situation =
    m.status === "Delivered" ? "has been delivered and is waiting for your review" : audience === "seller" ? "is coming due" : "is coming up";
  const deadline = formatDate(m.status === "Delivered" ? m.reviewDeadline : m.deadline);

  function go() {
    const message = buildReminder({
      title: trade.title,
      part: m.index + 1,
      label: m.label || `Part ${m.index + 1}`,
      amount: formatUsdc(m.amount),
      deadline,
      audience,
      situation,
    });
    const link = `${window.location.origin}/trade/${trade.address.toBase58()}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(`${message}\n${link}`)}`, "_blank", "noopener");
  }

  return (
    <button onClick={go} className="mt-3 text-xs font-semibold text-muted underline hover:text-ink">
      {`Draft a WhatsApp reminder to the ${audience}`}
    </button>
  );
}
