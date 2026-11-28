import { LABEL_BYTES, USDC_DECIMALS } from "./config";

const UNIT = BigInt(10 ** USDC_DECIMALS);

/** 100_500_000n -> "100.50" */
export function formatUsdc(base: bigint, decimals = 2): string {
  const negative = base < 0n;
  const abs = negative ? -base : base;
  const whole = abs / UNIT;
  const frac = abs % UNIT;
  const fracStr = frac.toString().padStart(USDC_DECIMALS, "0").slice(0, decimals);
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}${wholeStr}${decimals > 0 ? "." + fracStr : ""}`;
}

/** "100.5" -> 100_500_000n. Returns null for anything that is not a plain positive decimal. */
export function parseUsdc(input: string | number): bigint | null {
  const s = String(input).trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  if (frac.length > USDC_DECIMALS) return null;
  return BigInt(whole) * UNIT + BigInt(frac.padEnd(USDC_DECIMALS, "0"));
}

export function shortAddr(addr: string, chars = 4) {
  return addr.length <= chars * 2 + 1 ? addr : `${addr.slice(0, chars)}…${addr.slice(-chars)}`;
}

export function formatDate(unix: number) {
  return new Date(unix * 1000).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} second${s === 1 ? "" : "s"}`;
  const m = Math.round(s / 60);
  if (s < 3600) return `${m} minute${m === 1 ? "" : "s"}`;
  const h = Math.round(s / 3600);
  if (s < 86400 * 2) return `${h} hour${h === 1 ? "" : "s"}`;
  const d = Math.round(s / 86400);
  return `${d} day${d === 1 ? "" : "s"}`;
}

/** Compact countdown: "2d 4h", "3h 12m", "4m 09s" */
export function formatCountdown(seconds: number): string {
  if (seconds <= 0) return "now";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

export function utf8Length(s: string) {
  return new TextEncoder().encode(s).length;
}

/** Encode a label into a fixed 32-byte zero-padded array, truncating on a character boundary. */
export function labelToBytes(label: string): number[] {
  const out = new Uint8Array(LABEL_BYTES);
  let used = 0;
  const enc = new TextEncoder();
  for (const ch of label.trim()) {
    const b = enc.encode(ch);
    if (used + b.length > LABEL_BYTES) break;
    out.set(b, used);
    used += b.length;
  }
  return Array.from(out);
}

export function bytesToLabel(bytes: ArrayLike<number>): string {
  const arr = Uint8Array.from(bytes as ArrayLike<number>);
  let end = arr.indexOf(0);
  if (end === -1) end = arr.length;
  return new TextDecoder().decode(arr.slice(0, end));
}

export function toHex(bytes: ArrayLike<number>) {
  return Array.from(bytes as ArrayLike<number>, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function isZeroBytes(bytes: ArrayLike<number>) {
  return Array.from(bytes as ArrayLike<number>).every((b) => b === 0);
}

/** Date -> value for <input type="datetime-local"> in the user's local time */
export function toLocalInput(date: Date) {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromLocalInput(value: string): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
}
