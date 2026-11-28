"use client";

import { useState } from "react";
import { evidenceHref, explorerTx } from "@/lib/config";
import { hashFile, verifyRemote } from "@/lib/evidence";
import { toHex } from "@/lib/format";
import type { DeliveryInfo } from "@/lib/types";

/** Shows the delivered file and lets anyone recompute its hash against the one stored onchain. */
export function Evidence({ onchainHash, delivery }: { onchainHash: Uint8Array; delivery?: DeliveryInfo }) {
  const expected = toHex(onchainHash);
  const [state, setState] = useState<"idle" | "checking" | "match" | "mismatch" | "unreachable">("idle");
  const href = delivery?.uri ? evidenceHref(delivery.uri) : null;

  async function check() {
    if (!href) return;
    setState("checking");
    const ok = await verifyRemote(href, expected);
    setState(ok === null ? "unreachable" : ok ? "match" : "mismatch");
  }
  async function checkLocal(f: File | undefined) {
    if (!f) return;
    setState("checking");
    const { hex } = await hashFile(f);
    setState(hex === expected ? "match" : "mismatch");
  }

  return (
    <div className="mt-3 rounded-2xl border border-line bg-paper/60 p-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {href ? (
          <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-forest underline">
            Open delivered file ↗
          </a>
        ) : (
          <span className="text-muted">Evidence link not found in history</span>
        )}
        {delivery && (
          <a href={explorerTx(delivery.signature)} target="_blank" rel="noreferrer" className="text-xs text-muted underline">
            delivery tx
          </a>
        )}
        <span className="ml-auto flex items-center gap-2">
          {href && state !== "unreachable" && (
            <button onClick={check} className="text-xs font-semibold text-ink underline">
              Verify file
            </button>
          )}
          {state === "unreachable" && (
            <label className="cursor-pointer text-xs font-semibold underline">
              Verify a downloaded copy
              <input type="file" className="hidden" onChange={(e) => checkLocal(e.target.files?.[0])} />
            </label>
          )}
        </span>
      </div>
      <p className="mt-1 break-all font-mono text-[11px] text-muted">sha256 {expected}</p>
      {state === "checking" && <p className="mt-1 text-xs text-muted">Checking…</p>}
      {state === "match" && <p className="mt-1 text-xs font-semibold text-forest">✓ Matches the fingerprint stored onchain</p>}
      {state === "mismatch" && <p className="mt-1 text-xs font-semibold text-clay">✗ Does not match: this file was changed after delivery</p>}
      {state === "unreachable" && <p className="mt-1 text-xs text-muted">Couldn&rsquo;t download the file here. Download it and pick it to check.</p>}
    </div>
  );
}
