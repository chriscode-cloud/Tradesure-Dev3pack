/**
 * Server-only auth helpers. Never import this file from a client component:
 * it owns the session secret, the one-time challenge store and cookie signing.
 */
import { createHash, createHmac, createPublicKey, randomBytes, randomUUID, timingSafeEqual, verify as verifyEd25519 } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import type { NextRequest } from "next/server";
import { CLUSTER } from "@/lib/config";
import {
  CHALLENGE_TTL_MS,
  MAX_MESSAGE_LENGTH,
  SESSION_TTL_MS,
  SIGNATURE_LENGTH,
} from "./shared";

type Challenge = { address: string; message: string; expiresAt: number; consumed: boolean };
type Session = { v: 1; address: string; jti: string; iat: number; exp: number };
type AuthStore = { challenges: Map<string, Challenge>; revoked: Set<string> };

// Keep state on globalThis so it survives Next.js dev hot reloads. A real
// multi-instance deployment should swap these two collections for a shared
// store (Redis/DB); the signed cookie itself stays stateless.
const globalForAuth = globalThis as typeof globalThis & { __tradesureAuth?: AuthStore };
const store = globalForAuth.__tradesureAuth ?? (globalForAuth.__tradesureAuth = { challenges: new Map(), revoked: new Set() });

function appUrl(): URL {
  const configured = process.env.AUTH_APP_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  try {
    const url = new URL(configured);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("unsupported protocol");
    return url;
  } catch {
    return new URL("http://localhost:3000");
  }
}

function configuredOrigins(): Set<string> {
  const allowed = new Set([appUrl().origin]);
  for (const value of (process.env.AUTH_ALLOWED_ORIGINS ?? "").split(",")) {
    try {
      const extra = new URL(value.trim());
      if (extra.protocol === "http:" || extra.protocol === "https:") allowed.add(extra.origin);
    } catch {
      // Ignore blank or malformed entries.
    }
  }
  return allowed;
}

/**
 * The origin this request is allowed to sign in from, or null.
 * A browser always sends Origin === the request URL's origin for same-origin
 * calls, so accepting that origin makes the app work on any host/port without
 * requiring AUTH_APP_URL to be updated. Only a separate frontend origin needs
 * to be listed in AUTH_ALLOWED_ORIGINS.
 */
function hostOrigin(request: NextRequest): string | null {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return null;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  const protocol = forwardedProto || new URL(request.url).protocol.replace(":", "");
  try {
    return new URL(`${protocol}://${host.split(",")[0].trim()}`).origin;
  } catch {
    return null;
  }
}

export function requestOrigin(request: NextRequest): string | null {
  const header = request.headers.get("origin");
  if (!header) return appUrl().origin; // Non-browser callers (health checks, scripts).
  let origin: string;
  try {
    origin = new URL(header).origin;
  } catch {
    return null;
  }
  const allowed = configuredOrigins();
  // A same-origin browser POST sends Origin matching the Host it called. Next
  // may normalise request.url, so check the actual host headers as well.
  for (const candidate of [new URL(request.url).origin, hostOrigin(request)]) {
    if (candidate) allowed.add(candidate);
  }
  return allowed.has(origin) ? origin : null;
}

export function isAllowedOrigin(request: NextRequest): boolean {
  return requestOrigin(request) !== null;
}

export function originError(request: NextRequest): string {
  return `Unexpected origin (${request.headers.get("origin") ?? "unknown"}). Set AUTH_APP_URL or AUTH_ALLOWED_ORIGINS to include it.`;
}

let warnedAboutSecret = false;
function secret(): Buffer {
  const value = process.env.AUTH_SECRET?.trim();
  if (value && value.length >= 32) return createHash("sha256").update(value).digest();
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be set to at least 32 characters in production");
  }
  if (!warnedAboutSecret) {
    console.warn("[auth] AUTH_SECRET is missing or short; using a local development secret. Do not deploy like this.");
    warnedAboutSecret = true;
  }
  return createHash("sha256").update("tradesure-local-development-secret-not-for-production").digest();
}

function sign(data: string): string {
  return createHmac("sha256", secret()).update(data).digest("base64url");
}

export function parseAddress(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    return new PublicKey(value.trim()).toBase58();
  } catch {
    return null;
  }
}

/**
 * The server writes the exact message the wallet signs. The browser never
 * builds sign-in text, so it cannot shorten expiry or change the domain.
 */
export function issueChallenge(address: string, origin: string) {
  const now = Date.now();
  for (const [nonce, entry] of store.challenges) {
    if (entry.consumed || entry.expiresAt <= now) store.challenges.delete(nonce);
  }

  const url = new URL(origin);
  // SIWS (Phantom's ABNF) requires an 8+ character alphanumeric nonce.
  // base64url can contain "-" or "_", which makes Phantom reject the message.
  const nonce = randomBytes(24).toString("hex");
  const issuedAt = new Date(now).toISOString();
  const expiresAt = new Date(now + CHALLENGE_TTL_MS).toISOString();
  const message = [
    `${url.host} wants you to sign in with your Solana account:`,
    address,
    "",
    "Sign in to TradeSure. This proves you own this wallet. It does not send a transaction or cost any fees.",
    "",
    `URI: ${url.origin}`,
    "Version: 1",
    `Chain ID: solana:${CLUSTER}`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
    `Expiration Time: ${expiresAt}`,
  ].join("\n");

  store.challenges.set(nonce, { address, message, expiresAt: now + CHALLENGE_TTL_MS, consumed: false });
  return { message, expiresAt };
}

/** Look up the server-issued challenge and burn it so it cannot be replayed. */
export function consumeChallenge(message: unknown): Challenge | null {
  if (typeof message !== "string" || !message || message.length > MAX_MESSAGE_LENGTH) return null;
  const nonce = /^Nonce: ([^\s]+)$/m.exec(message)?.[1];
  if (!nonce) return null;
  const challenge = store.challenges.get(nonce);
  if (!challenge || challenge.consumed || challenge.expiresAt <= Date.now()) return null;
  if (challenge.message !== message) return null; // Reject any edited message.
  challenge.consumed = true;
  store.challenges.delete(nonce);
  return challenge;
}

export function verifySignature(address: string, message: string, signature: unknown): boolean {
  if (!Array.isArray(signature) || signature.length !== SIGNATURE_LENGTH) return false;
  if (!signature.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 255)) return false;
  try {
    // Ed25519 SPKI wrapper around the raw 32-byte Solana public key.
    const spki = Buffer.concat([
      Buffer.from("302a300506032b6570032100", "hex"),
      new PublicKey(address).toBuffer(),
    ]);
    const key = createPublicKey({ key: spki, format: "der", type: "spki" });
    return verifyEd25519(null, Buffer.from(message, "utf8"), key, Buffer.from(signature as number[]));
  } catch {
    return false;
  }
}

export function createSessionToken(address: string): string {
  const now = Date.now();
  const payload: Session = { v: 1, address, jti: randomUUID(), iat: now, exp: now + SESSION_TTL_MS };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${sign(data)}`;
}

export function verifySessionToken(token: string | undefined | null): Session | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const expected = Buffer.from(sign(parts[0]));
  const actual = Buffer.from(parts[1]);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const session = parsed as Partial<Session>;
  if (
    session.v !== 1 ||
    typeof session.address !== "string" ||
    typeof session.jti !== "string" ||
    typeof session.exp !== "number" ||
    session.exp <= Date.now()
  ) {
    return null;
  }
  if (store.revoked.has(session.jti)) return null;
  return session as Session;
}

export function revokeSession(session: Session): void {
  store.revoked.add(session.jti);
}

export function sessionCookieOptions(maxAgeSeconds = SESSION_TTL_MS / 1000) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: appUrl().protocol === "https:" && process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
