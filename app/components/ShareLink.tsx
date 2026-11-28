"use client";

import { useState } from "react";
import { appOrigin } from "@/lib/config";
import { Button } from "./ui";

export function payUrl(trade: string) {
  return `${appOrigin()}/pay/${trade}`;
}

export function ShareLink({ trade, title, total }: { trade: string; title: string; total: string }) {
  const [copied, setCopied] = useState(false);
  const url = payUrl(trade);
  const message = `Hi! Here are the terms for "${title}" (${total} USDC). Your payment is held in escrow and only released when you approve each delivery. Review and fund here: ${url}`;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-xl border border-line bg-paper/60 px-3 py-2">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted" title={url}>{url}</span>
        <button
          type="button"
          className="shrink-0 rounded-full bg-forest-100 px-3 py-1.5 text-xs font-semibold text-forest transition hover:bg-forest/15"
          onClick={() => {
            navigator.clipboard?.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied ✓" : "Copy link"}
        </button>
      </div>
      <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className="block">
        <Button variant="accent" size="lg" className="w-full">
          Share on WhatsApp
        </Button>
      </a>
    </div>
  );
}
