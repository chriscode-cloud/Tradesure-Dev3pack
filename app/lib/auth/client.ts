import type {
  ChallengeResponse,
  LogoutResponse,
  SessionResponse,
  VerifyResponse,
} from "./shared";

async function post<T>(url: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok) throw new Error(data?.error ?? `Request failed (${response.status}).`);
  return data as T;
}

/** The browser only signs text issued by the server; it never creates a session itself. */
export const authApi = {
  challenge: (address: string) => post<ChallengeResponse>("/api/auth/challenge", { address }),
  verify: (message: string, signature: number[]) => post<VerifyResponse>("/api/auth/verify", { message, signature }),
  logout: () => post<LogoutResponse>("/api/auth/logout", {}),
  async session(): Promise<SessionResponse> {
    try {
      const response = await fetch("/api/auth/session", { cache: "no-store" });
      if (!response.ok) return { authenticated: false, address: null };
      return (await response.json()) as SessionResponse;
    } catch {
      return { authenticated: false, address: null };
    }
  },
};
