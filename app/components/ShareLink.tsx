"use client";

import { useState } from "react";
import { copyText } from "@/lib/clipboard";
import { appOrigin } from "@/lib/config";
import { Button } from "./ui";

export function payUrl(trade: string) {
  return `${appOrigin()}/pay/${trade}`;
}

export function ShareLink({ trade, title, total }: { trade: string; title: string; total: string }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const url = payUrl(trade);
  const message = `Hi! Here are the terms for "${title}" (${total} USDC). Your payment is held in escrow and only released when you approve each delivery. Review and fund here: ${url}`;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-xl border border-line bg-paper/60 px-3 py-2">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted" title={url}>{url}</span>
        <button
          type="button"
          className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${copyState === "failed" ? "bg-clay-100 text-clay" : "bg-forest-100 text-forest hover:bg-forest/15"}`}
          onClick={async () => {
            const ok = await copyText(url);
            setCopyState(ok ? "copied" : "failed");
            setTimeout(() => setCopyState("idle"), 1600);
          }}
          title={copyState === "failed" ? "Couldn't copy — long-press the link and copy it manually" : undefined}
        >
          {copyState === "copied" ? "Copied ✓" : copyState === "failed" ? "Copy failed" : "Copy link"}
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
