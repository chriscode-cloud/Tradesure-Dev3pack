import { basicExtract } from "./fallback";
import type { AgentContext, AgentResponse } from "./types";
import { validateDraft } from "./validate";

/**
 * The trade assistant runs entirely in the browser. It turns pasted text into
 * an editable draft using the local rules parser and validator. No API route or
 * secret key is involved.
 */
export function draftLocally(text: string, ctx: AgentContext): AgentResponse {
  if (!text.trim()) throw new Error("Paste the chat or describe the deal first.");
  const raw = basicExtract(text, ctx);
  const { draft, suggestedBuyer } = validateDraft(raw, text, ctx);
  return { draft, suggested_buyer_wallet: suggestedBuyer, source: "basic-parser" };
}

export interface LocalReminder {
  title: string;
  part: number;
  label: string;
  amount: string;
  deadline: string;
  audience: "buyer" | "seller";
  situation: string;
}

/** Short WhatsApp reminder written locally, with no model call. */
export function buildReminder(r: LocalReminder): string {
  return r.audience === "buyer"
    ? `Hi! Quick reminder about "${r.title}": part ${r.part} (${r.label}, ${r.amount} USDC) ${r.situation}. Deadline: ${r.deadline}. You can check it on the TradeSure link. Thanks!`
    : `Hi! Friendly reminder about "${r.title}": part ${r.part} (${r.label}) is due ${r.deadline}. Payment of ${r.amount} USDC is waiting in escrow for you once it's delivered.`;
}
