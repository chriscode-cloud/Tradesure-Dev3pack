"use client";

import { useState } from "react";
import { draftWithBackend } from "@/lib/agent/backend";
import { draftLocally } from "@/lib/agent/local";
import type { AgentResponse, Flag } from "@/lib/agent/types";
import { Button, Notice } from "@/components/ui";

const EXAMPLES = [
  "[28/11, 10:02] Ama: Can you do the bakery logo for $100? Half now for concepts by Friday, rest for final files.\n[28/11, 10:05] Kwame: Deal. I'll send the invoice. Final files Monday 14 Dec.",
  "50% now, rest when 20 units arrive by Friday. 20 crates at 6 USDC each = 100 USDC.",
  "Website build, 300 USDC, pay when it's ready",
];

const SEV_STYLE: Record<Flag["severity"], string> = {
  error: "border-clay/30 bg-clay-100/70 text-clay",
  warning: "border-marigold/40 bg-marigold-100/70 text-[#7a4f08]",
  info: "border-line bg-paper-2/60 text-muted",
};
const SEV_ICON: Record<Flag["severity"], string> = { error: "!", warning: "?", info: "i" };

export function AgentPanel({ onDraft }: { onDraft: (r: AgentResponse) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AgentResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [source, setSource] = useState<"ai" | "local" | null>(null);

  async function run() {
    setError(null);
    setLoading(true);
    setSource(null);
    try {
      const ctx = {
        nowMs: Date.now(),
        tzOffsetMin: new Date().getTimezoneOffset(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      };

      // Try the backend Gemini agent first; fall back to local parser
      let response = await draftWithBackend(text, ctx);
      if (response) {
        setSource("ai");
      } else {
        response = draftLocally(text, ctx);
        setSource("local");
      }

      setResult(response);
      onDraft(response);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const flags = result?.draft.flags ?? [];

  return (
    <div className="rounded-3xl bg-forest p-5 text-paper sm:p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-semibold">Trade assistant</h2>
        <span className="rounded-full bg-paper/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-paper/70">
          Drafts only · never signs
        </span>
      </div>
      <p className="mt-1 text-sm text-paper/70">Paste the WhatsApp chat or describe the deal in a sentence. Edit anything it gets wrong.</p>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={7}
        placeholder="e.g. 50% now, rest when 20 units arrive by Friday"
        className="mt-4 w-full resize-y rounded-2xl border border-paper/15 bg-paper/5 p-3.5 text-sm leading-relaxed text-paper outline-none placeholder:text-paper/40 focus:border-marigold"
      />

      <div className="mt-2 flex flex-wrap gap-1.5">
        {EXAMPLES.map((ex, i) => (
          <button key={i} type="button" onClick={() => setText(ex)} className="rounded-full border border-paper/15 px-2.5 py-1 text-xs text-paper/70 hover:border-marigold hover:text-paper">
            Example {i + 1}
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-end gap-2">
        {source === "local" && !loading && (
          <span className="text-xs text-paper/50">AI offline · used local parser</span>
        )}
        {source === "ai" && !loading && (
          <span className="text-xs text-paper/50">✦ Gemini AI</span>
        )}
        <Button variant="accent" onClick={run} disabled={!text.trim() || loading}>
          {loading ? "Thinking…" : "Draft trade"}
        </Button>
      </div>

      {error && (
        <div className="mt-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {result && (
        <div className="mt-5 space-y-2" aria-live="polite">
          <p className="text-xs font-semibold uppercase tracking-wider text-paper/60">
            {flags.length ? `${flags.length} thing${flags.length === 1 ? "" : "s"} to check` : "No problems found"} · draft copied to the form
          </p>
          {flags.map((f, i) => (
            <div key={i} className={`flex gap-2.5 rounded-2xl border px-3 py-2.5 text-sm ${SEV_STYLE[f.severity]}`}>
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-current/10 text-xs font-bold">{SEV_ICON[f.severity]}</span>
              <div>
                <p>{f.message}</p>
                {f.source_quote && <p className="mt-0.5 text-xs italic opacity-80">&ldquo;{f.source_quote}&rdquo;</p>}
              </div>
            </div>
          ))}
          {result.draft.assumptions.map((a, i) => (
            <p key={i} className="text-xs text-paper/60">
              Assumed: {a}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
