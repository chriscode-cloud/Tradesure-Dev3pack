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
          className={`h-11 min-w-0 flex-1 rounded-full border bg-paper/10 px-4 font-mono text-sm text-paper outline-none transition placeholder:text-paper/60 focus:ring-2 ${error ? "border-clay-100 ring-clay-100/40" : "border-paper/25 focus:border-paper/60 focus:ring-paper/20"}`}
          aria-label="Seller wallet address"
          aria-invalid={error}
        />
        <button className="h-11 shrink-0 rounded-full bg-paper px-5 text-sm font-semibold text-forest transition hover:bg-white active:translate-y-px">View</button>
      </div>
      {error && <p className="mt-2 text-xs font-medium text-clay-100">Enter a valid Solana wallet address.</p>}
    </form>
  );
}
