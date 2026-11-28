"use client";

import { useState } from "react";
import { MAX_URI_BYTES } from "@/lib/config";
import { MAX_EVIDENCE_BYTES, hashFile } from "@/lib/evidence";
import { utf8Length } from "@/lib/format";
import { Button, FieldError, Input, Label } from "@/components/ui";

/** The file is hashed in the browser; the seller then pastes a link to the file. */
export function DeliveryForm({ onSubmit, busy, onCancel }: { onSubmit: (hash: Uint8Array, uri: string) => void; busy: boolean; onCancel: () => void }) {
  const [hash, setHash] = useState<{ hash: Uint8Array; hex: string } | null>(null);
  const [uri, setUri] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function pick(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (f.size > MAX_EVIDENCE_BYTES) return setError("File must be under 20 MB.");
    setHash(await hashFile(f));
    setUri("");
  }

  const uriTooLong = utf8Length(uri) > MAX_URI_BYTES;
  const ready = hash && uri.trim() && !uriTooLong;

  return (
    <div className="mt-4 space-y-3 rounded-2xl border border-line bg-paper/60 p-4">
      <div>
        <Label hint="Photo, PDF, design file… up to 20 MB">Proof of delivery</Label>
        <input
          type="file"
          onChange={(e) => pick(e.target.files?.[0])}
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-forest file:px-4 file:py-2 file:text-sm file:font-semibold file:text-paper"
        />
      </div>
      {hash && (
        <p className="break-all rounded-xl bg-white px-3 py-2 font-mono text-[11px] text-muted">
          SHA-256 {hash.hex}
          <span className="mt-0.5 block font-sans text-xs">This fingerprint goes onchain so anyone can check the file wasn&rsquo;t changed.</span>
        </p>
      )}
      <div>
        <Label hint={`Max ${MAX_URI_BYTES} characters`}>Link to the file</Label>
        <Input value={uri} onChange={(e) => setUri(e.target.value.trim())} placeholder="https://drive.google.com/… or ipfs://…" invalid={uriTooLong} />
        {hash && !uri.trim() && <p className="mt-1 text-xs text-muted">Hash is ready. Paste a link to this file.</p>}
        <FieldError>{uriTooLong ? "Link is too long. Use a shortened link." : undefined}</FieldError>
      </div>
      {error && <FieldError>{error}</FieldError>}
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" className="flex-1" disabled={!ready} loading={busy} onClick={() => hash && onSubmit(hash.hash, uri.trim())}>
          Submit delivery
        </Button>
      </div>
    </div>
  );
}
