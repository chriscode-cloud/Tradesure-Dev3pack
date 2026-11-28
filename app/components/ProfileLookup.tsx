"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { parsePubkey } from "@/lib/program";

export function ProfileLookup() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  return (
    <form
      className="mt-5"
      onSubmit={(e) => {
        e.preventDefault();
        const key = parsePubkey(value);
        if (!key) return setError(true);
        router.push(`/profile/${key.toBase58()}`);
      }}
    >
      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(false);
          }}
          placeholder="Seller wallet address"
          className={`h-11 min-w-0 flex-1 rounded-full border border-paper/15 bg-paper/10 px-4 font-mono text-sm text-paper outline-none transition placeholder:text-paper/50 focus:border-marigold focus:ring-2 focus:ring-marigold/40 ${error ? "border-red-300 ring-2 ring-red-300/60" : ""}`}
          aria-label="Seller wallet address"
          aria-invalid={error}
        />
        <button className="h-11 shrink-0 rounded-full bg-marigold px-5 text-sm font-semibold text-ink transition hover:brightness-105 active:translate-y-px">View</button>
      </div>
      {error && <p className="mt-2 text-xs font-medium text-red-200">Enter a valid Solana wallet address.</p>}
    </form>
  );
}
