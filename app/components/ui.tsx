"use client";

import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { copyText } from "@/lib/clipboard";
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
  return <div className={`rounded-2xl border border-line bg-card p-5 shadow-card transition-colors hover:border-forest/20 sm:p-6 ${className}`}>{children}</div>;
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

export function Textarea({ invalid, className = "", ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return (
    <textarea
      {...rest}
      className={`min-h-24 w-full rounded-xl border bg-white/90 px-3.5 py-2.5 text-sm text-ink shadow-sm outline-none transition placeholder:text-muted/70 focus:ring-2 ${
        invalid ? "border-clay focus:ring-clay/20" : "border-line focus:border-forest focus:ring-forest/15"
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
  Released: "bg-forest-100 text-forest",
  Refunded: "bg-marigold-100 text-[#8a5a0b]",
};
const MS_STATUS_TEXT: Record<MilestoneStatus, string> = {
  Pending: "Not delivered yet",
  Delivered: "Delivered (in review)",
  Released: "Paid to seller",
  Refunded: "Refunded to buyer",
};

const BADGE_BASE = "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ring-black/[0.03]";

export function TradeBadge({ status }: { status: TradeStatus }) {
  return <StatusPill status={status} kind="trade" />;
}
export function MilestoneBadge({ status }: { status: MilestoneStatus }) {
  return <StatusPill status={status} kind="milestone" />;
}

export function Address({ value, chars = 4, link = true, label }: { value: string; chars?: number; link?: boolean; label?: string }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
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
        onClick={async () => {
          const ok = await copyText(value);
          setCopyState(ok ? "copied" : "failed");
          setTimeout(() => setCopyState("idle"), 1400);
        }}
        className={`rounded px-1 font-sans text-xs transition hover:bg-paper-2 ${copyState === "copied" ? "text-forest" : copyState === "failed" ? "text-clay" : "text-muted hover:text-ink"}`}
        aria-label="Copy address"
        title={copyState === "copied" ? "Copied" : copyState === "failed" ? "Couldn't copy — select and copy manually" : "Copy address"}
      >
        {copyState === "copied" ? "✓" : copyState === "failed" ? "✗" : "copy"}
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

export function Stat({ label, value, sub, progress }: { label: string; value: ReactNode; sub?: ReactNode; progress?: number }) {
  return (
    <div className="rounded-2xl border border-line bg-card px-4 py-4 shadow-card">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1.5 font-display text-[1.75rem] font-semibold leading-none tabular">{value}</p>
      {sub && <p className="mt-1.5 text-xs text-muted">{sub}</p>}
      {progress !== undefined && (
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-paper-2" aria-hidden>
          <div className="h-full rounded-full bg-forest" style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </div>
      )}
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

/* ------------------------------------------------------------------ *
 * Shared presentational primitives.
 * One status vocabulary everywhere: label + dot + colour, never colour
 * alone. Money uses tabular mono figures; progress always has a count.
 * ------------------------------------------------------------------ */

const STATUS_DOT: Record<string, string> = {
  Created: "bg-marigold",
  Funded: "bg-sky",
  Completed: "bg-forest",
  Cancelled: "bg-muted",
  Pending: "bg-muted",
  Delivered: "bg-sky",
  Released: "bg-forest",
  Refunded: "bg-marigold",
};

export function StatusPill({
  status,
  kind = "trade",
  className = "",
}: {
  status: TradeStatus | MilestoneStatus;
  kind?: "trade" | "milestone";
  className?: string;
}) {
  const style = kind === "trade" ? TRADE_STATUS_STYLE[status as TradeStatus] : MS_STATUS_STYLE[status as MilestoneStatus];
  const text = kind === "trade" ? TRADE_STATUS_TEXT[status as TradeStatus] : MS_STATUS_TEXT[status as MilestoneStatus];
  return (
    <span className={`${BADGE_BASE} ${style} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status] ?? "bg-muted"}`} aria-hidden />
      {text}
    </span>
  );
}

export function MilestoneProgress({ settled, total, label = "Milestones settled" }: { settled: number; total: number; label?: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((settled / total) * 100)) : 0;
  return (
    <div className="w-full">
      <div className="flex items-center justify-between gap-3 text-[11px] font-medium text-muted">
        <span>{label}</span>
        <span className="font-mono tabular text-ink">{settled}/{total}</span>
      </div>
      <div
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-paper-2"
        role="progressbar"
        aria-label={`${label}: ${settled} of ${total}`}
        aria-valuenow={settled}
        aria-valuemin={0}
        aria-valuemax={total}
      >
        <div className="h-full rounded-full bg-forest transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function SectionHeader({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-100 text-forest" aria-hidden>
        {icon ?? <SparkleIcon />}
      </span>
      <h3 className="font-display text-xl font-semibold">{title}</h3>
      {description && <p className="max-w-md text-sm leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </Card>
  );
}

function SparkleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.8L12 18l-1.7-5.5L4.8 10.7 10.3 9 12 3.5Z" />
    </svg>
  );
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-2xl border border-line bg-card px-4 py-4">
          <div className="skeleton h-9 w-9 rounded-xl" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="skeleton h-3 w-1/3 rounded-full" />
            <div className="skeleton h-2.5 w-2/3 rounded-full" />
          </div>
          <div className="skeleton hidden h-3 w-20 rounded-full sm:block" />
          <div className="skeleton h-6 w-24 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-2" aria-label="Progress">
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-semibold ${
                done ? "bg-forest text-paper" : active ? "bg-forest-100 text-forest ring-2 ring-forest/20" : "bg-paper-2 text-muted"
              }`}
              aria-current={active ? "step" : undefined}
            >
              {done ? <CheckIcon /> : i + 1}
            </span>
            <span className={`text-xs font-semibold ${active ? "text-ink" : done ? "text-forest" : "text-muted"}`}>{label}</span>
            {i < steps.length - 1 && <span className={`ml-1 h-px w-6 ${done ? "bg-forest/40" : "bg-line"}`} aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}
