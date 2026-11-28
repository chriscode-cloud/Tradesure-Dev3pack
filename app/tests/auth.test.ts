import assert from "node:assert/strict";
import { generateKeyPairSync, sign as signEd25519 } from "node:crypto";
import test from "node:test";
import { PublicKey } from "@solana/web3.js";
import { rateLimit } from "../lib/auth/rateLimit";
import {
  consumeChallenge,
  createSessionToken,
  issueChallenge,
  revokeSession,
  sessionCookieOptions,
  verifySessionToken,
  verifySignature,
} from "../lib/auth/server";

process.env.AUTH_SECRET = "mvp-test-secret-at-least-32-characters-long";

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const rawPublicKey = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
const address = new PublicKey(rawPublicKey).toBase58();

test("a server-issued challenge is single-use and rejects edits", () => {
  const { message } = issueChallenge(address, "https://app.tradesure.test");
  assert.match(message, /app\.tradesure\.test wants you to sign in/);
  assert.match(message, new RegExp(`\\n${address}\\n`));
  assert.match(message, /Nonce: /);

  assert.equal(consumeChallenge(message.replace("Version: 1", "Version: 2")), null);
  assert.equal(consumeChallenge(message)?.address, address);
  assert.equal(consumeChallenge(message), null);
});

test("challenge nonces are alphanumeric so Phantom can display the SIWS prompt", () => {
  for (let i = 0; i < 20; i++) {
    const { message } = issueChallenge(address, "https://app.tradesure.test");
    const nonce = /^Nonce: (.+)$/m.exec(message)?.[1];
    assert.ok(nonce);
    assert.match(nonce, /^[A-Za-z0-9]{8,}$/);
    const signature = Array.from(signEd25519(null, Buffer.from(message, "utf8"), privateKey));
    assert.equal(verifySignature(address, message, signature), true);
    assert.equal(consumeChallenge(message)?.address, address);
    assert.equal(consumeChallenge(message), null);
  }
});

test("signatures are verified against the exact message and address", () => {
  const { message } = issueChallenge(address, "https://app.tradesure.test");
  const signature = Array.from(signEd25519(null, Buffer.from(message, "utf8"), privateKey));
  assert.equal(verifySignature(address, message, signature), true);
  assert.equal(verifySignature(address, `${message} `, signature), false);
  assert.equal(verifySignature(address, message, signature.slice(0, 63)), false);
  assert.equal(verifySignature(address, message, signature.map((b, i) => (i === 0 ? b ^ 1 : b))), false);
});

test("session tokens are signed, expiry-bound and revocable", () => {
  const token = createSessionToken(address);
  const session = verifySessionToken(token);
  assert.ok(session);
  assert.equal(session.address, address);

  const [data, sig] = token.split(".");
  assert.equal(verifySessionToken(`${data}.${sig.slice(0, -1)}${sig.at(-1) === "A" ? "B" : "A"}`), null);
  assert.equal(verifySessionToken(`${Buffer.from("{}").toString("base64url")}.${sig}`), null);

  revokeSession(session);
  assert.equal(verifySessionToken(token), null);
});

test("session cookies are HTTP-only and same-site", () => {
  const options = sessionCookieOptions();
  assert.equal(options.httpOnly, true);
  assert.equal(options.sameSite, "lax");
  assert.equal(options.path, "/");
  assert.ok(options.maxAge > 0);
});

test("challenge requests are rate limited per client and recover after the window", () => {
  const key = `test:${Date.now()}`;
  const now = 1_000_000;
  for (let i = 0; i < 3; i++) assert.equal(rateLimit(key, 3, 60_000, now + i).allowed, true);
  const blocked = rateLimit(key, 3, 60_000, now + 3);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfter > 0);
  assert.equal(rateLimit(key, 3, 60_000, now + 61_000).allowed, true);
});
