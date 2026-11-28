/** Auth values safe to import from both server routes and client components. */

export const SESSION_COOKIE = "tradesure_session";
export const CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_MESSAGE_LENGTH = 4096;
export const SIGNATURE_LENGTH = 64;

export type ChallengeResponse = { message: string; expiresAt: string };
export type VerifyResponse = { authenticated: true; address: string };
export type SessionResponse = { authenticated: boolean; address: string | null };
export type LogoutResponse = { ok: true };
