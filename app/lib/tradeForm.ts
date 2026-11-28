import type { PublicKey } from "@solana/web3.js";
import type { Draft } from "./agent/types";
import { DEFAULT_ARBITRATOR, MAX_MILESTONES, MAX_TITLE_BYTES, MIN_REVIEW_WINDOW } from "./config";
import { fromLocalInput, parseUsdc, toLocalInput, utf8Length } from "./format";
import { parsePubkey } from "./program";
import type { MilestoneDraft } from "./actions";

export type ReviewUnit = "minutes" | "hours" | "days";
export const UNIT_SECONDS: Record<ReviewUnit, number> = { minutes: 60, hours: 3600, days: 86400 };

export interface MilestoneForm {
  label: string;
  amount: string;
  deadline: string; // datetime-local value
}

export interface TradeFormState {
  title: string;
  buyer: string;
  arbitrator: string;
  reviewValue: string;
  reviewUnit: ReviewUnit;
  milestones: MilestoneForm[];
}

export function emptyForm(): TradeFormState {
  const inAWeek = new Date(Date.now() + 7 * 86400_000);
  inAWeek.setHours(17, 0, 0, 0);
  return {
    title: "",
    buyer: "",
    arbitrator: DEFAULT_ARBITRATOR,
    reviewValue: "72",
    reviewUnit: "hours",
    milestones: [{ label: "", amount: "", deadline: toLocalInput(inAWeek) }],
  };
}

export function draftToForm(draft: Draft, current: TradeFormState): TradeFormState {
  const hours = draft.review_window_hours ?? 72;
  const review: Pick<TradeFormState, "reviewValue" | "reviewUnit"> =
    hours < 1 ? { reviewValue: String(Math.max(1, Math.round(hours * 60))), reviewUnit: "minutes" } : hours % 24 === 0 && hours >= 48 ? { reviewValue: String(hours / 24), reviewUnit: "days" } : { reviewValue: String(hours), reviewUnit: "hours" };
  return {
    ...current,
    title: draft.title,
    ...review,
    milestones: (draft.milestones.length ? draft.milestones : [{ description: "", amount: null, deadline: null }]).slice(0, MAX_MILESTONES).map((m) => ({
      label: m.description.slice(0, 32),
      amount: m.amount !== null ? String(m.amount) : "",
      deadline: m.deadline && Number.isFinite(Date.parse(m.deadline)) ? toLocalInput(new Date(m.deadline)) : "",
    })),
  };
}

export interface ParsedTrade {
  title: string;
  buyer: PublicKey;
  arbitrator: PublicKey;
  reviewWindow: number;
  milestones: MilestoneDraft[];
  total: bigint;
}

/** Mirrors the program's create_trade checks (spec §4.2 #1) so errors show before the wallet opens. */
export function validateForm(f: TradeFormState, seller: PublicKey | null, nowSec: number): { errors: Record<string, string>; parsed: ParsedTrade | null } {
  const errors: Record<string, string> = {};
  const title = f.title.trim();
  if (!title) errors.title = "Give the trade a name the buyer will recognise.";
  else if (utf8Length(title) > MAX_TITLE_BYTES) errors.title = `Keep it under ${MAX_TITLE_BYTES} characters.`;

  const buyer = parsePubkey(f.buyer);
  if (!f.buyer.trim()) errors.buyer = "Ask the buyer for their Solana wallet address.";
  else if (!buyer) errors.buyer = "That isn't a valid Solana address.";

  const arbitrator = parsePubkey(f.arbitrator);
  if (!arbitrator) errors.arbitrator = "Enter the arbitrator's wallet address.";

  if (seller && buyer && seller.equals(buyer)) errors.buyer = "The buyer must be a different wallet from yours.";
  if (seller && arbitrator && seller.equals(arbitrator)) errors.arbitrator = "The arbitrator can't be you.";
  if (buyer && arbitrator && buyer.equals(arbitrator)) errors.arbitrator = "The arbitrator can't be the buyer.";

  const rv = Number(f.reviewValue);
  const reviewWindow = Math.round(rv * UNIT_SECONDS[f.reviewUnit]);
  if (!Number.isFinite(rv) || rv <= 0) errors.review = "Enter how long the buyer has to check each delivery.";
  else if (reviewWindow < MIN_REVIEW_WINDOW) errors.review = "At least 1 minute.";

  if (f.milestones.length < 1 || f.milestones.length > MAX_MILESTONES) errors.milestones = "Use 1 to 3 parts.";
  const milestones: MilestoneDraft[] = [];
  let prev = nowSec;
  let total = 0n;
  f.milestones.forEach((m, i) => {
    const amount = parseUsdc(m.amount);
    if (amount === null || amount <= 0n) errors[`milestones.${i}.amount`] = "Enter an amount above 0 (up to 6 decimals).";
    const deadline = fromLocalInput(m.deadline);
    if (deadline === null) errors[`milestones.${i}.deadline`] = "Pick a delivery deadline.";
    else if (deadline <= nowSec + 60) errors[`milestones.${i}.deadline`] = "Deadline must be in the future.";
    else if (deadline <= prev && i > 0) errors[`milestones.${i}.deadline`] = `Must be after part ${i}'s deadline.`;
    if (deadline !== null) prev = Math.max(prev, deadline);
    if (amount && amount > 0n && deadline) {
      total += amount;
      milestones.push({ label: m.label.trim() || `Part ${i + 1}`, amount, deadline });
    }
  });

  const ok = Object.keys(errors).length === 0 && buyer && arbitrator;
  return { errors, parsed: ok ? { title, buyer: buyer!, arbitrator: arbitrator!, reviewWindow, milestones, total } : null };
}

/** Map agent flag fields ("milestones[1].deadline") to form keys ("milestones.1.deadline"). */
export function flagKey(field: string) {
  return field.replace(/\[(\d+)\]/g, ".$1");
}
