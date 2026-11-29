"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { WalletReadyState, type WalletName } from "@solana/wallet-adapter-base";
import { useWallet, type Wallet } from "@solana/wallet-adapter-react";
import { authApi } from "@/lib/auth/client";

type ConnectWalletContextValue = {
  open: () => void;
  /** Backend session for this exact wallet — never derived from local state alone. */
  authenticated: boolean;
  signOut: () => Promise<void>;
  signingOut: boolean;
};

const ConnectWalletContext = createContext<ConnectWalletContextValue | null>(null);

export function useConnectWallet() {
  const value = useContext(ConnectWalletContext);
  if (!value) throw new Error("useConnectWallet must be used inside ConnectWalletProvider");
  return value;
}

const FEATURED = [
  "Phantom",
  "MetaMask",
  "Solflare",
  "Backpack",
  "Coinbase Wallet",
  "Trust Wallet",
  "Torus",
  "TokenPocket",
];
const isReady = (entry: Wallet) =>
  entry.readyState === WalletReadyState.Installed || entry.readyState === WalletReadyState.Loadable;

type PhantomProvider = {
  isPhantom?: boolean;
  publicKey?: { toString(): string };
  connect?: () => Promise<{ publicKey: { toString(): string } }>;
  signMessage?: (message: Uint8Array) => Promise<{ signature: Uint8Array | number[] | string }>;
};

function getPhantomProvider(): PhantomProvider | null {
  if (typeof window === "undefined") return null;
  const provider = (window as Window & { phantom?: { solana?: PhantomProvider } }).phantom?.solana;
  return provider?.isPhantom ? provider : null;
}

/**
 * Phantom often registers as a Wallet Standard wallet whose account omits the
 * `solana:signMessage` feature. The adapter then hides `signMessage`, although
 * Phantom's injected provider still supports it. Use that provider directly so
 * Sign-In with Solana keeps working.
 */
function phantomSigner(expectedAddress: string): ((message: Uint8Array) => Promise<Uint8Array>) | null {
  const phantom = getPhantomProvider();
  if (!phantom || typeof phantom.signMessage !== "function") return null;
  const current = phantom.publicKey?.toString();
  if (current && current !== expectedAddress) return null;
  return async (message) => {
    const { signature } = await phantom.signMessage!(message);
    if (signature instanceof Uint8Array) return signature;
    if (Array.isArray(signature)) return Uint8Array.from(signature);
    throw new Error("Phantom returned an unexpected signature format. Update Phantom and try again.");
  };
}

/** Official Solana logomark: three stacked parallelograms in the brand gradient. */
function SolanaMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 397.7 311.7" className={className} aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="solana-mark-a" x1="56.8" y1="266" x2="338.3" y2="380.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#9945FF" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
        <linearGradient id="solana-mark-b" x1="-0.3" y1="32" x2="281.2" y2="146.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#9945FF" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
        <linearGradient id="solana-mark-c" x1="28.3" y1="149" x2="309.7" y2="263.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#9945FF" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
      </defs>
      <path
        d="M64.6 237.9c2.4-2.4 5.7-3.8 9.2-3.8h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1l62.7-62.7z"
        fill="url(#solana-mark-a)"
      />
      <path
        d="M64.6 3.8C67 1.4 70.3 0 73.8 0h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1L64.6 3.8z"
        fill="url(#solana-mark-b)"
      />
      <path
        d="M333.1 120.1c-2.4-2.4-5.7-3.8-9.2-3.8H6.5c-5.8 0-8.7 7-4.6 11.1l62.7 62.7c2.4 2.4 5.7 3.8 9.2 3.8h317.4c5.8 0 8.7-7 4.6-11.1l-62.7-62.7z"
        fill="url(#solana-mark-c)"
      />
    </svg>
  );
}

/**
 * Two-step wallet connection plus Web3 wallet authentication:
 * Get started → choose wallet → Continue → Sign in with Solana.
 */
export function ConnectWalletProvider({ children }: { children: ReactNode }) {
  const { wallets, wallet, select, connect, disconnect, connected, publicKey, signMessage } = useWallet();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"intro" | "wallets" | "authenticate">("intro");
  const [selected, setSelected] = useState<WalletName | null>(null);
  const [pending, setPending] = useState<WalletName | null>(null);
  const [signing, setSigning] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionAddress, setSessionAddress] = useState<string | null>(null);
  const attempted = useRef<WalletName | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  // The server owns the session. On load we ask it who is signed in instead of
  // trusting any value kept in the browser.
  useEffect(() => {
    let alive = true;
    authApi.session().then((session) => {
      if (alive) setSessionAddress(session.authenticated ? session.address : null);
    });
    return () => {
      alive = false;
    };
  }, []);

  const invalidateSession = useCallback(async () => {
    setSessionAddress(null);
    try {
      await authApi.logout();
    } catch {
      // Local state is cleared either way; a failed request can't keep a stale session.
    }
  }, []);

  const signOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await invalidateSession();
      disconnect();
    } finally {
      setSigningOut(false);
    }
  }, [disconnect, invalidateSession, signingOut]);

  const walletAddress = publicKey?.toBase58() ?? null;
  const authenticated = Boolean(walletAddress && sessionAddress === walletAddress);

  const sorted = useMemo(() => {
    const rank = (entry: Wallet) => {
      if (!isReady(entry)) return 3;
      if (FEATURED.includes(entry.adapter.name)) return 0;
      return 1;
    };
    return [...wallets].sort((a, b) => rank(a) - rank(b) || a.adapter.name.localeCompare(b.adapter.name));
  }, [wallets]);

  const openModal = useCallback(() => {
    attempted.current = null;
    // A connected wallet without a server session goes straight to signing.
    setStep(walletAddress && sessionAddress !== walletAddress ? "authenticate" : "intro");
    setSelected(null);
    setPending(null);
    setSigning(false);
    setError(null);
    setOpen(true);
  }, [walletAddress, sessionAddress]);

  // Disconnecting (from our menu or the wallet app) returns the dialog to the
  // connection step. It must never leave the user staring at a sign-in prompt
  // for a wallet that is no longer connected.
  useEffect(() => {
    if (!open || connected) return;
    attempted.current = null;
    setStep("intro");
    setSelected(null);
    setPending(null);
    setSigning(false);
    setError(null);
  }, [connected, open]);

  const closeModal = useCallback(() => {
    setOpen(false);
    setPending(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeModal();
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input, [tabindex]:not([tabindex="-1"])'),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    // Focus the dialog when it opens so keyboard users start inside it.
    requestAnimationFrame(() => dialogRef.current?.focus());
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, closeModal]);

  const wasConnected = useRef(connected);
  useEffect(() => {
    // Disconnecting from the wallet app (not just our menu) also ends the server session.
    if (wasConnected.current && !connected && sessionAddress) void invalidateSession();
    wasConnected.current = connected;
  }, [connected, sessionAddress, invalidateSession]);

  // `select()` only swaps the active adapter. Wait for that adapter to be in
  // place before asking it to connect, then move to the signature step.
  useEffect(() => {
    if (!pending || !wallet || wallet.adapter.name !== pending) return;
    if (connected) {
      attempted.current = null;
      setPending(null);
      // A restored server session means no new signature is needed.
      if (walletAddress && sessionAddress === walletAddress) {
        setOpen(false);
      } else {
        setStep("authenticate");
      }
      return;
    }
    if (attempted.current === pending) return;
    attempted.current = pending;
    setError(null);
    connect()
      .then(() => setStep("authenticate"))
      .catch((cause: unknown) => {
        setError(
          cause instanceof Error && cause.message
            ? cause.message
            : `Couldn't connect to ${pending}. Approve the request in your wallet and try again.`,
        );
        attempted.current = null;
      })
      .finally(() => setPending(null));
  }, [pending, wallet, connected, connect, walletAddress, sessionAddress]);

  const continueConnect = async () => {
    if (!selected || pending) return;
    setPending(selected);
    setError(null);
    const entry = wallets.find((item) => item.adapter.name === selected);
    try {
      // Phantom's Wallet Standard adapter can silently fail to open the
      // extension. Ask Phantom's injected provider directly so the user
      // always gets the extension prompt, then select the adapter to sync.
      if (selected === "Phantom") {
        const phantom = getPhantomProvider();
        if (!phantom || typeof phantom.connect !== "function") {
          throw new Error("Phantom isn't detected. Unlock the extension and refresh this page.");
        }
        await phantom.connect();
      } else if (entry && !connected) {
        // Waiting for WalletProvider to swap adapters can leave connect()
        // pointed at the old adapter, so connect the chosen one directly.
        await entry.adapter.connect();
      }
      select(selected);
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message
          ? cause.message
          : `Couldn't open ${selected}. Approve the request in your wallet and try again.`,
      );
      setPending(null);
    }
  };

  const signIn = async () => {
    if (!publicKey) {
      setError("Connect a wallet first, then approve the signature request.");
      return;
    }
    const address = publicKey.toBase58();
    // Wallet Standard can hide signMessage even when Phantom's injected
    // provider supports it. Fall back to that provider before giving up.
    const fallbackSigner = signMessage ? null : phantomSigner(address);
    if (!signMessage && !fallbackSigner) {
      setError(
        `${wallet?.adapter.name ?? "This wallet"} can't sign messages. Update your wallet extension or choose one that supports Sign-In with Solana.`,
      );
      return;
    }
    setSigning(true);
    setError(null);
    try {
      // 1. Ask the backend for the message and nonce. The browser cannot alter it.
      const challenge = await authApi.challenge(address);
      // 2. Prove wallet ownership by signing the server-issued message.
      const messageBytes = new TextEncoder().encode(challenge.message);
      const signature = signMessage ? await signMessage(messageBytes) : await fallbackSigner!(messageBytes);
      // 3. The backend verifies the signature and sets the session cookie.
      //    Only its response makes this app treat the user as authenticated.
      const session = await authApi.verify(challenge.message, Array.from(signature));
      setSessionAddress(session.address);
      setOpen(false);
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Sign-in was cancelled. Approve the message in your wallet to continue.",
      );
    } finally {
      setSigning(false);
    }
  };

  return (
    <ConnectWalletContext.Provider value={{ open: openModal, authenticated, signOut, signingOut }}>
      {children}
      {open && typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
            role="presentation"
            onClick={closeModal}
          >
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="connect-wallet-title"
              tabIndex={-1}
              className="relative w-full max-w-[400px] overflow-hidden rounded-[10px] bg-[#10141f] text-white shadow-[0_8px_20px_rgba(0,0,0,0.6)] outline-none"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close"
                className="absolute right-3 top-3 z-10 rounded-full p-2 text-white/60 transition hover:bg-white/10 hover:text-white"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="currentColor">
                  <path d="M14 12.461 8.3 6.772l5.234-5.233L12.006 0 6.772 5.234 1.54 0 0 1.539l5.234 5.233L0 12.006l1.539 1.528L6.772 8.3l5.69 5.7L14 12.461z" />
                </svg>
              </button>

              {step === "intro" ? (
                <div className="px-8 pb-8 pt-14 text-center">
                  <SolanaMark className="mx-auto h-14 w-16" />
                  <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#14F195]">
                    Web3 wallet authentication
                  </p>
                  <h2 id="connect-wallet-title" className="mt-1 text-2xl font-medium leading-9">
                    {walletAddress ? "Sign in with Solana" : "Connect a wallet"}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-white/60">
                    {walletAddress
                      ? "Verify that you own your wallet with a message signature. TradeSure never asks for your seed phrase."
                      : "Choose a wallet, then approve one message to verify ownership. TradeSure never asks for your seed phrase."}
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep("wallets")}
                    className="mt-7 w-full rounded-md bg-gradient-to-r from-[#9945FF] to-[#14F195] px-4 py-3 text-sm font-semibold text-[#10141f] transition hover:opacity-90"
                  >
                    Get started
                  </button>
                  <p className="mt-4 text-xs text-white/40">No transaction. No gas fees.</p>
                </div>
              ) : step === "wallets" ? (
                <div className="px-6 pb-6 pt-14">
                  <h2 id="connect-wallet-title" className="text-center text-xl font-medium leading-8">
                    Choose a wallet to continue
                  </h2>
                  <p className="mt-1 text-center text-xs text-white/50">Detected wallets are shown first.</p>

                  <div className="mt-5 max-h-[46vh] space-y-2 overflow-y-auto pr-1">
                    {sorted.map((entry) => {
                      const name = entry.adapter.name;
                      const ready = isReady(entry);
                      const chosen = selected === name;
                      const content = (
                        <>
                          {entry.adapter.icon ? (
                            // Wallet Standard icons are small remote images.
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={entry.adapter.icon} alt="" className="h-9 w-9 shrink-0 rounded-lg" />
                          ) : (
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-sm font-bold">
                              {name.slice(0, 1)}
                            </span>
                          )}
                          <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                              ready ? "bg-[#14F195]/15 text-[#14F195]" : "bg-white/10 text-white/50"
                            }`}
                          >
                            {ready ? (FEATURED.includes(name) ? "Popular" : "Detected") : "Install"}
                          </span>
                        </>
                      );
                      const classes = `flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition ${
                        chosen ? "border-[#14F195] bg-white/10" : "border-white/10 hover:bg-white/5"
                      }`;

                      return ready ? (
                        <button key={name} type="button" onClick={() => setSelected(name)} className={classes}>
                          {content}
                        </button>
                      ) : (
                        <a
                          key={name}
                          href={entry.adapter.url || "https://solana.com/wallets"}
                          target="_blank"
                          rel="noreferrer"
                          className={classes}
                        >
                          {content}
                        </a>
                      );
                    })}
                  </div>

                  {error && <p className="mt-4 text-center text-xs text-[#ff8a8a]">{error}</p>}

                  <button
                    type="button"
                    onClick={continueConnect}
                    disabled={!selected || pending !== null}
                    className="mt-5 w-full rounded-md bg-gradient-to-r from-[#9945FF] to-[#14F195] px-4 py-3 text-sm font-semibold text-[#10141f] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {pending ? `Open ${pending} to approve…` : "Continue"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep("intro");
                      setError(null);
                    }}
                    className="mt-3 w-full text-center text-xs text-white/50 underline underline-offset-2 hover:text-white"
                  >
                    Back
                  </button>
                </div>
              ) : (
                <div className="px-8 pb-8 pt-14 text-center">
                  <SolanaMark className="mx-auto h-12 w-14" />
                  <h2 id="connect-wallet-title" className="mt-4 text-2xl font-medium leading-9">
                    Sign in with Solana
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-white/60">
                    Approve one message in <span className="font-medium text-white">{wallet?.adapter.name}</span>. Our server verifies it before your account unlocks.
                  </p>
                  {publicKey && (
                    <p className="mt-4 break-all rounded-lg border border-white/10 bg-white/5 px-3 py-2 font-mono text-[11px] text-white/70">
                      {publicKey.toBase58()}
                    </p>
                  )}
                  {error && <p className="mt-4 text-xs text-[#ff8a8a]">{error}</p>}
                  <button
                    type="button"
                    onClick={signIn}
                    disabled={signing}
                    className="mt-6 w-full rounded-md bg-gradient-to-r from-[#9945FF] to-[#14F195] px-4 py-3 text-sm font-semibold text-[#10141f] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {signing ? "Waiting for your signature…" : "Sign message"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStep("wallets");
                      setError(null);
                    }}
                    disabled={signing}
                    className="mt-3 text-xs text-white/50 underline underline-offset-2 hover:text-white disabled:opacity-40"
                  >
                    Use a different wallet
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </ConnectWalletContext.Provider>
  );
}
