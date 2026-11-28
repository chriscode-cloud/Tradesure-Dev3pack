import type { AgentContext, Draft, Flag } from "./types";

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** True when s decodes from base58 to exactly 32 bytes (a Solana public key). */
export function isBase58Pubkey(s: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false;
  let n = 0n;
  for (const c of s) n = n * 58n + BigInt(B58.indexOf(c));
  let bytes = 0;
  while (n > 0n) {
    n >>= 8n;
    bytes++;
  }
  let leading = 0;
  for (const c of s) {
    if (c !== "1") break;
    leading++;
  }
  return bytes + leading === 32;
}

export function findWalletsInText(text: string): string[] {
  const found = text.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g) ?? [];
  return [...new Set(found.filter(isBase58Pubkey))];
}

const VAGUE = /\b(when (it'?s|its|it is) (ready|done)|as soon as possible|asap|sometime|soon|whenever|later this (week|month)|next few (days|weeks))\b/i;
const OTHER_CURRENCY = /\b(GHS|GH₵|cedis?|NGN|naira|KES|KSh|shillings?|EUR|euros?|GBP|pounds?|ZAR|rand|XOF|CFA|francs?)\b|[₵₦€£]/i;
const INJECTION = /\b(ignore (all|any|the|previous|prior)|disregard (the|previous|all)|system prompt|you are now|set (the )?buyer( wallet)? to|assistant[:,]|new instructions?)\b/i;

function quote(source: string, re: RegExp): string | null {
  const m = source.match(re);
  if (!m || m.index === undefined) return null;
  const start = Math.max(0, m.index - 20);
  return source.slice(start, m.index + m[0].length + 20).replace(/\s+/g, " ").trim();
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function utf8Len(s: string) {
  return new TextEncoder().encode(s).length;
}

/**
 * Validation pass before the draft reaches the form (spec §5.3). Problems become flags; nothing is silently fixed,
 * except where noted in a flag so the user sees it.
 */
export function validateDraft(input: Draft, source: string, ctx: AgentContext): { draft: Draft; suggestedBuyer: string | null } {
  const draft: Draft = {
    ...input,
    title: (input.title || "").trim(),
    currency: (input.currency || "USDC").toUpperCase(),
    milestones: [...(input.milestones || [])],
    flags: [...(input.flags || [])],
    assumptions: [...(input.assumptions || [])],
  };
  const flags = draft.flags;
  const add = (f: Flag) => {
    if (!flags.some((x) => x.field === f.field && x.message === f.message)) flags.push(f);
  };

  // Title
  if (!draft.title) {
    draft.title = "Trade agreement";
    add({ severity: "info", field: "title", message: "No clear title in the text. Please name this trade." });
  }
  if (utf8Len(draft.title) > 64) {
    while (utf8Len(draft.title) > 61) draft.title = draft.title.slice(0, -1);
    draft.title = draft.title.trimEnd() + "…";
    add({ severity: "info", field: "title", message: "Title shortened to fit 64 bytes." });
  }

  // Milestone count
  if (draft.milestones.length === 0) {
    add({ severity: "error", field: "milestones", message: "No payment parts found. Add at least one milestone." });
  }
  if (draft.milestones.length > 3) {
    const dropped = draft.milestones.length - 3;
    draft.milestones = draft.milestones.slice(0, 3);
    add({
      severity: "error",
      field: "milestones",
      message: `The deal has more than 3 parts; TradeSure supports up to 3. The last ${dropped} were dropped. Merge them before signing.`,
    });
  }

  // Amounts
  let sum = 0;
  let allAmounts = true;
  draft.milestones.forEach((m, i) => {
    if (m.amount === null || m.amount === undefined || !Number.isFinite(m.amount)) {
      allAmounts = false;
      add({ severity: "error", field: `milestones[${i}].amount`, message: `Part ${i + 1} has no amount.` });
    } else if (m.amount <= 0) {
      allAmounts = false;
      add({ severity: "error", field: `milestones[${i}].amount`, message: `Part ${i + 1} amount must be more than 0.` });
    } else {
      if (round2(m.amount) !== m.amount) {
        add({ severity: "info", field: `milestones[${i}].amount`, message: `Part ${i + 1} amount has more than 2 decimals.` });
      }
      sum += m.amount;
    }
  });
  sum = round2(sum);
  if (draft.total_amount === null || draft.total_amount === undefined) {
    if (allAmounts && draft.milestones.length) {
      draft.total_amount = sum;
      draft.assumptions.push(`Total taken as the sum of the parts (${sum} USDC).`);
    } else {
      add({ severity: "error", field: "total_amount", message: "No total amount found." });
    }
  } else if (allAmounts && draft.milestones.length && round2(draft.total_amount) !== sum) {
    add({
      severity: "error",
      field: "total_amount",
      message: `Parts add up to ${sum} but the total says ${draft.total_amount}.`,
    });
  }

  // Deadlines
  const now = ctx.nowMs;
  let prev = -Infinity;
  draft.milestones.forEach((m, i) => {
    const field = `milestones[${i}].deadline`;
    if (!m.deadline) {
      add({ severity: "warning", field, message: `Part ${i + 1} has no delivery deadline. Set one so refunds can work.` });
      return;
    }
    const t = Date.parse(m.deadline);
    if (!Number.isFinite(t)) {
      add({ severity: "error", field, message: `Part ${i + 1} deadline "${m.deadline}" is not a valid date.` });
      m.deadline = null;
      return;
    }
    if (t <= now) add({ severity: "error", field, message: `Part ${i + 1} deadline is in the past.` });
    if (t <= prev) add({ severity: "error", field, message: `Part ${i + 1} deadline must be after part ${i}'s.` });
    prev = t;
  });

  // Review window
  if (draft.review_window_hours === null || draft.review_window_hours === undefined) {
    draft.review_window_hours = 72;
    draft.assumptions.push("No review period mentioned, so using 72 hours.");
  } else if (draft.review_window_hours * 3600 < 60) {
    add({ severity: "error", field: "review_window_hours", message: "Review window must be at least 60 seconds." });
  }

  // Line items: quantity × unit price
  (draft.line_items || []).forEach((li, i) => {
    const expected = round2(li.quantity * li.unit_price);
    if (li.stated_total !== null && li.stated_total !== undefined && round2(li.stated_total) !== expected) {
      add({
        severity: "error",
        field: "total_amount",
        message: `"${li.description}": ${li.quantity} × ${li.unit_price} = ${expected}, but the text says ${li.stated_total}.`,
      });
    }
    if (i === (draft.line_items?.length ?? 0) - 1 && draft.total_amount !== null) {
      const itemsTotal = round2((draft.line_items || []).reduce((a, x) => a + x.quantity * x.unit_price, 0));
      if (itemsTotal !== round2(draft.total_amount)) {
        add({ severity: "error", field: "total_amount", message: `Quantity × unit price comes to ${itemsTotal}, but the trade total is ${draft.total_amount}.` });
      }
    }
  });

  // Text-level checks
  const pcts = [...source.matchAll(/(\d{1,3}(?:\.\d+)?)\s?%/g)].map((m) => Number(m[1]));
  const mentionsRest = /\b(rest|remaining|balance|remainder)\b/i.test(source);
  if (pcts.length >= 2 && !mentionsRest) {
    const total = round2(pcts.reduce((a, b) => a + b, 0));
    if (total !== 100) {
      add({ severity: "warning", field: "milestones", message: `Percentages in the text add up to ${total}%, not 100%.`, source_quote: quote(source, /\d{1,3}\s?%/) });
    }
  }
  if (pcts.some((p) => p > 100)) add({ severity: "error", field: "milestones", message: "A percentage over 100% appears in the text." });

  const vague = quote(source, VAGUE);
  if (vague) add({ severity: "warning", field: "milestones", message: "Delivery terms are vague. Agree a specific date for each part.", source_quote: vague });

  const cur = quote(source, OTHER_CURRENCY);
  if (cur || draft.currency !== "USDC") {
    add({
      severity: "warning",
      field: "total_amount",
      message: "Another currency is mentioned. TradeSure settles in USDC, so confirm the USDC amounts.",
      source_quote: cur,
    });
    draft.currency = "USDC";
  }

  const inj = quote(source, INJECTION);
  if (inj) add({ severity: "warning", field: "buyer_wallet", message: "The text contains instructions aimed at the assistant. They were ignored.", source_quote: inj });

  // Buyer wallet: never auto-filled (prompt-injection defence). Offer an address only if it appears verbatim.
  const wallets = findWalletsInText(source);
  let suggestedBuyer: string | null = null;
  if (!inj) {
    if (draft.buyer_wallet && wallets.includes(draft.buyer_wallet)) suggestedBuyer = draft.buyer_wallet;
    else if (wallets.length === 1) suggestedBuyer = wallets[0];
  }
  if (wallets.length > 0) {
    add({
      severity: "info",
      field: "buyer_wallet",
      message:
        wallets.length === 1
          ? "A wallet address appears in the text. Confirm with the buyer that it is theirs before using it."
          : `${wallets.length} wallet addresses appear in the text. Ask the buyer which one is theirs.`,
    });
  }
  draft.buyer_wallet = null;

  const order: Record<string, number> = { error: 0, warning: 1, info: 2 };
  flags.sort((a, b) => order[a.severity] - order[b.severity]);
  return { draft, suggestedBuyer };
}
