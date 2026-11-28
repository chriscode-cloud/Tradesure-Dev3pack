import type { AgentContext, Draft, DraftMilestone, LineItem } from "./types";

/**
 * The browser's built-in rules extractor. It is deliberately conservative:
 * anything unclear stays null and the validator turns it into a flag.
 */

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Local wall-clock helpers: work in "local ms" then convert back to UTC with the offset. */
function localParts(ctx: AgentContext) {
  const local = new Date(ctx.nowMs - ctx.tzOffsetMin * 60_000);
  return { y: local.getUTCFullYear(), m: local.getUTCMonth(), d: local.getUTCDate(), dow: local.getUTCDay() };
}
function atLocal(ctx: AgentContext, y: number, m: number, d: number, hour = 17) {
  return new Date(Date.UTC(y, m, d, hour, 0) + ctx.tzOffsetMin * 60_000);
}

interface Found {
  at: number;
  date: Date;
  text: string;
}

function findDates(text: string, ctx: AgentContext): Found[] {
  const out: Found[] = [];
  const t = text.toLowerCase();
  const { y, m, d, dow } = localParts(ctx);

  for (const mm of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})(?:[t ](\d{2}):(\d{2}))?/g)) {
    out.push({ at: mm.index!, date: atLocal(ctx, +mm[1], +mm[2] - 1, +mm[3], mm[4] ? +mm[4] : 17), text: mm[0] });
  }
  // "14 dec", "14th december", "dec 14"
  for (const mm of t.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/g)) {
    const mon = MONTHS.indexOf(mm[2]);
    let yr = y;
    if (atLocal(ctx, yr, mon, +mm[1]).getTime() < ctx.nowMs - 86400_000) yr++;
    out.push({ at: mm.index!, date: atLocal(ctx, yr, mon, +mm[1]), text: mm[0] });
  }
  for (const mm of t.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})(?:st|nd|rd|th)?\b/g)) {
    const mon = MONTHS.indexOf(mm[1]);
    let yr = y;
    if (atLocal(ctx, yr, mon, +mm[2]).getTime() < ctx.nowMs - 86400_000) yr++;
    out.push({ at: mm.index!, date: atLocal(ctx, yr, mon, +mm[2]), text: mm[0] });
  }
  // weekdays, optionally "next friday"
  for (const mm of t.matchAll(/\b(next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g)) {
    const target = WEEKDAYS.indexOf(mm[2]);
    let delta = (target - dow + 7) % 7;
    if (delta === 0) delta = 7;
    if (mm[1]) delta += delta < 7 ? 7 : 0;
    out.push({ at: mm.index!, date: atLocal(ctx, y, m, d + delta), text: mm[0] });
  }
  for (const mm of t.matchAll(/\btomorrow\b/g)) out.push({ at: mm.index!, date: atLocal(ctx, y, m, d + 1), text: mm[0] });
  for (const mm of t.matchAll(/\bin\s+(\d{1,2})\s+(day|week)s?\b/g)) {
    const days = +mm[1] * (mm[2] === "week" ? 7 : 1);
    out.push({ at: mm.index!, date: atLocal(ctx, y, m, d + days), text: mm[0] });
  }
  // de-duplicate overlapping matches (e.g. "dec 14" and "14 dec" can't both start at the same place)
  return out
    .sort((a, b) => a.at - b.at)
    .filter((f, i, arr) => i === 0 || f.at !== arr[i - 1].at);
}

const MONEY = /(?:\$|usdc\s*|usd\s*|ghs\s*|gh₵\s*|₵\s*)(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(?:usdc|usd|dollars?|bucks|cedis?|ghs)\b/gi;

function findAmounts(text: string): { at: number; value: number }[] {
  return [...text.matchAll(MONEY)].map((m) => ({ at: m.index!, value: Number((m[1] ?? m[2]).replace(/,/g, "")) })).filter((a) => a.value > 0);
}

function findLineItems(text: string): LineItem[] {
  const items: LineItem[] = [];
  const re = /(\d+)\s+([a-z][a-z\s-]{1,30}?)\s+(?:at|@|for)\s+\$?(\d+(?:\.\d+)?)\s*(?:usdc|usd|dollars?)?\s*(?:each|per|\/)/gi;
  for (const m of text.matchAll(re)) items.push({ quantity: +m[1], description: m[2].trim(), unit_price: +m[3], stated_total: null });
  return items;
}

export function basicExtract(text: string, ctx: AgentContext): Draft {
  const firstLine = text
    .split(/\n/)
    .map((l) => l.replace(/^\[?[\d/:,\s]+\]?\s*-?\s*[^:]{0,30}:\s*/, "").trim())
    .find((l) => l.length > 3) ?? "";
  const amounts = findAmounts(text);
  const total = amounts.length ? Math.max(...amounts.map((a) => a.value)) : null;
  const pcts = [...text.matchAll(/(\d{1,3})\s?%/g)].map((m) => +m[1]).filter((p) => p > 0 && p <= 100);
  const mentionsRest = /\b(rest|remaining|balance|remainder)\b/i.test(text);
  const dates = findDates(text, ctx);

  let shares: number[];
  if (pcts.length >= 2) shares = pcts.slice(0, 3);
  else if (pcts.length === 1 && mentionsRest) shares = [pcts[0], 100 - pcts[0]];
  else if (pcts.length === 1) shares = [pcts[0]];
  else shares = Array(Math.min(3, Math.max(1, dates.length))).fill(100 / Math.min(3, Math.max(1, dates.length)));

  const milestones: DraftMilestone[] = shares.map((share, i) => {
    let amount: number | null = null;
    if (total !== null) {
      amount = Math.round((total * share) / 100 * 100) / 100;
      if (i === shares.length - 1 && shares.reduce((a, b) => a + b, 0) === 100) {
        const before = shares.slice(0, -1).reduce((a, s) => a + Math.round((total * s) / 100 * 100) / 100, 0);
        amount = Math.round((total - before) * 100) / 100;
      }
    }
    const date = dates[i] ?? (shares.length === 1 ? dates[dates.length - 1] : undefined);
    return {
      description: shares.length === 1 ? "Full delivery" : i === 0 ? "First part" : i === shares.length - 1 ? "Final delivery" : `Part ${i + 1}`,
      amount,
      deadline: date ? date.date.toISOString() : null,
    };
  });

  const extraDates = dates.slice(milestones.length);
  const dateFlags: Draft["flags"] = extraDates.length
    ? [
        {
          severity: "warning",
          field: `milestones[${milestones.length - 1}].deadline`,
          message: `More dates are mentioned than there are parts (${dates.map((d) => `"${d.text}"`).join(", ")}). Check which date applies.`,
          source_quote: extraDates[0].text,
        },
      ]
    : [];

  const reviewMatch = text.match(/(\d{1,3})\s*(hour|hr|day)s?\s+(?:to\s+)?(?:review|check|approve)/i);
  const review = reviewMatch ? +reviewMatch[1] * (/day/i.test(reviewMatch[2]) ? 24 : 1) : null;

  return {
    title: firstLine.slice(0, 60) || "Trade agreement",
    currency: "USDC",
    total_amount: total,
    milestones,
    review_window_hours: review,
    buyer_wallet: null,
    line_items: findLineItems(text),
    flags: [
      ...dateFlags,
      {
        severity: "info",
        field: "title",
        message: "The built-in parser filled this draft. Check every field carefully.",
      },
    ],
    assumptions: ctx.timeZone ? [`Times are in your time zone (${ctx.timeZone}); unspecified times set to 17:00.`] : ["Unspecified times set to 17:00."],
  };
}
