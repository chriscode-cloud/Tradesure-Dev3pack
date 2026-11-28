"use client";

import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { explorerAddress } from "@/lib/config";
import { shortAddr } from "@/lib/format";
import type { MilestoneStatus, TradeStatus } from "@/lib/types";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "accent";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-forest text-paper shadow-[0_8px_20px_-14px_rgba(15,61,46,0.9)] hover:bg-forest-600 disabled:bg-forest/40",
  accent: "bg-marigold text-ink shadow-[0_8px_20px_-14px_rgba(226,160,54,0.9)] hover:brightness-95 disabled:opacity-50",
  secondary: "border border-line bg-card text-ink hover:border-forest/30 hover:bg-white disabled:opacity-50",
  danger: "border border-clay/40 bg-card text-clay hover:bg-clay-100 disabled:opacity-50",
  ghost: "text-forest hover:bg-forest-100 disabled:opacity-50",
};

export function Button({
  variant = "primary",
  loading,
  className = "",
  children,
  size = "md",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean; size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "h-9 px-3.5 text-sm", md: "h-11 px-5 text-sm", lg: "h-12 px-6 text-base" };
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-all duration-150 active:translate-y-px disabled:translate-y-0 disabled:cursor-not-allowed disabled:shadow-none focus-visible:ring-2 focus-visible:ring-forest/30 focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${sizes[size]} ${VARIANTS[variant]} ${className}`}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return <span className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`} aria-hidden />;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[1.5rem] border border-line/90 bg-card p-5 shadow-card transition-shadow hover:shadow-lift sm:p-6 ${className}`}>{children}</div>;
}

export function Label({ children, htmlFor, hint }: { children: ReactNode; htmlFor?: string; hint?: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline justify-between gap-2 text-sm font-medium text-ink">
      <span>{children}</span>
      {hint && <span className="text-right text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}

export function Input({ invalid, flagged, className = "", ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; flagged?: boolean }) {
  return (
    <input
      {...rest}
      className={`h-11 w-full rounded-xl border bg-white/90 px-3.5 text-sm text-ink shadow-sm outline-none transition placeholder:text-muted/70 focus:ring-2 ${
        invalid ? "border-clay focus:ring-clay/20" : flagged ? "border-marigold bg-marigold-100/40 focus:ring-marigold/30" : "border-line focus:border-forest focus:ring-forest/15"
      } ${className}`}
    />
  );
}

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p className="mt-1 text-xs font-medium text-clay">{children}</p>;
}

const TRADE_STATUS_STYLE: Record<TradeStatus, string> = {
  Created: "bg-marigold-100 text-[#8a5a0b]",
  Funded: "bg-sky-100 text-sky",
  Completed: "bg-forest-100 text-forest",
  Cancelled: "bg-paper-2 text-muted",
};
const TRADE_STATUS_TEXT: Record<TradeStatus, string> = {
  Created: "Awaiting payment",
  Funded: "In escrow",
  Completed: "Completed",
  Cancelled: "Cancelled",
};
const MS_STATUS_STYLE: Record<MilestoneStatus, string> = {
  Pending: "bg-paper-2 text-ink",
  Delivered: "bg-sky-100 text-sky",
  Disputed: "bg-clay-100 text-clay",
  Released: "bg-forest-100 text-forest",
  Refunded: "bg-marigold-100 text-[#8a5a0b]",
  Resolved: "bg-forest-100 text-forest",
};
const MS_STATUS_TEXT: Record<MilestoneStatus, string> = {
  Pending: "Not delivered yet",
  Delivered: "Delivered (in review)",
  Disputed: "Disputed",
  Released: "Paid to seller",
  Refunded: "Refunded to buyer",
  Resolved: "Settled by arbitrator",
};

const BADGE_BASE = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ring-black/[0.03]";

export function TradeBadge({ status }: { status: TradeStatus }) {
  return <span className={`${BADGE_BASE} ${TRADE_STATUS_STYLE[status]}`}>{TRADE_STATUS_TEXT[status]}</span>;
}
export function MilestoneBadge({ status }: { status: MilestoneStatus }) {
  return <span className={`${BADGE_BASE} ${MS_STATUS_STYLE[status]}`}>{MS_STATUS_TEXT[status]}</span>;
}

export function Address({ value, chars = 4, link = true, label }: { value: string; chars?: number; link?: boolean; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[0.8125rem]">
      {label && <span className="font-sans text-xs text-muted">{label}</span>}
      {link ? (
        <a href={explorerAddress(value)} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-2 hover:decoration-forest" title={value}>
          {shortAddr(value, chars)}
        </a>
      ) : (
        <span title={value}>{shortAddr(value, chars)}</span>
      )}
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
        className="rounded px-1 font-sans text-xs text-muted transition hover:bg-paper-2 hover:text-ink"
        aria-label="Copy address"
      >
        {copied ? "✓" : "copy"}
      </button>
    </span>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "error" | "success"; title?: ReactNode; children?: ReactNode }) {
  const tones = {
    info: "border-sky/20 bg-sky-100/60 text-sky",
    warn: "border-marigold/40 bg-marigold-100/70 text-[#7a4f08]",
    error: "border-clay/30 bg-clay-100/70 text-clay",
    success: "border-forest/20 bg-forest-100/70 text-forest",
  };
  return (
    <div className={`rounded-2xl border px-4 py-3 text-sm shadow-sm ${tones[tone]}`}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? "mt-0.5" : ""}>{children}</div>}
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-card px-4 py-3 shadow-card">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

export function PageHeading({ title, description, children }: { title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-5 border-b border-line/70 pb-6">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-muted">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function PageShell({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return <main className={`mx-auto w-full px-4 pb-24 pt-10 sm:px-6 sm:pt-12 ${narrow ? "max-w-xl" : "max-w-6xl"}`}>{children}</main>;
}

export function Loading({ label = "Reading from Solana…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-20 text-muted">
      <Spinner /> <span className="text-sm">{label}</span>
    </div>
  );
}
