import assert from "node:assert/strict";
import test from "node:test";
import { sha256, verifyRemote } from "../lib/evidence";
import { toHex } from "../lib/format";

const ABC_HASH = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

test("sha256 hashes bytes with the standard digest", async () => {
  const bytes = new TextEncoder().encode("abc");
  assert.equal(toHex(await sha256(bytes.buffer as ArrayBuffer)), ABC_HASH);
});

test("remote verification compares the downloaded bytes, not the URL", async () => {
  const original = globalThis.fetch;
  const body = new TextEncoder().encode("abc");
  globalThis.fetch = (async () => new Response(body as unknown as BodyInit, { status: 200 })) as typeof fetch;
  try {
    assert.equal(await verifyRemote("https://example.com/proof.pdf", ABC_HASH), true);
    assert.equal(await verifyRemote("https://example.com/proof.pdf", "0".repeat(64)), false);
  } finally {
    globalThis.fetch = original;
  }
});

test("unreachable evidence reports unknown rather than a false mismatch", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("offline");
  }) as typeof fetch;
  try {
    assert.equal(await verifyRemote("https://example.com/proof.pdf", ABC_HASH), null);
  } finally {
    globalThis.fetch = original;
  }
});
