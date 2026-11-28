import { toHex } from "./format";

export const MAX_EVIDENCE_BYTES = 20 * 1024 * 1024;

export async function sha256(data: ArrayBuffer): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", data));
}

/** Hash in the browser before sharing a link (spec §5.2), so the onchain hash proves exactly what was delivered. */
export async function hashFile(file: File): Promise<{ hash: Uint8Array; hex: string }> {
  const hash = await sha256(await file.arrayBuffer());
  return { hash, hex: toHex(hash) };
}

/** Downloads the evidence and recomputes its hash. Returns null if the file can't be fetched (e.g. CORS). */
export async function verifyRemote(href: string, expectedHex: string): Promise<boolean | null> {
  try {
    const res = await fetch(href);
    if (!res.ok) return null;
    const hex = toHex(await sha256(await res.arrayBuffer()));
    return hex === expectedHex;
  } catch {
    return null;
  }
}
