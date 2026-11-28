"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { WalletReadyState, type WalletName } from "@solana/wallet-adapter-base";
import { useWallet, type Wallet } from "@solana/wallet-adapter-react";

type ConnectWalletContextValue = { open: () => void };

const ConnectWalletContext = createContext<ConnectWalletContextValue | null>(null);

export function useConnectWallet() {
  const value = useContext(ConnectWalletContext);
  if (!value) throw new Error("useConnectWallet must be used inside ConnectWalletProvider");
  return value;
}

const FEATURED = ["Phantom", "Solflare"];
const isReady = (entry: Wallet) =>
  entry.readyState === WalletReadyState.Installed || entry.readyState === WalletReadyState.Loadable;

/**
 * Two-step wallet connection: an intro screen with "Get started", then the
 * wallet list with an explicit "Continue" button that sends the connect
 * request to the chosen wallet. Styled after the Solana Wallet Adapter modal.
 */
export function ConnectWalletProvider({ children }: { children: ReactNode }) {
  const { wallets, wallet, select, connect, connected } = useWallet();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"intro" | "wallets">("intro");
  const [selected, setSelected] = useState<WalletName | null>(null);
  const [pending, setPending] = useState<WalletName | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attempted = useRef<WalletName | null>(null);

  const sorted = useMemo(() => {
    const rank = (entry: Wallet) => {
      if (!isReady(entry)) return 3;
      if (FEATURED.includes(entry.adapter.name)) return 0;
      return 1;
    };
    return [...wallets].sort((a, b) => rank(a) - rank(b) || a.adapter.name.localeCompare(b.adapter.name));
  }, [wallets]);

  const openModal = useCallback(() => {
    setStep("intro");
    setSelected(null);
    setPending(null);
    setError(null);
    setOpen(true);
  }, []);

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
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, closeModal]);

  // `select()` only swaps the active adapter. Wait for that adapter to be in
  // place before asking it to connect, then let the wallet prompt the user.
  useEffect(() => {
    if (!pending || !wallet || wallet.adapter.name !== pending) return;
    if (connected) {
      attempted.current = null;
      setPending(null);
      setOpen(false);
      return;
    }
    if (attempted.current === pending) return;
    attempted.current = pending;
    setError(null);
    connect()
      .then(() => {
        setOpen(false);
      })
      .catch((cause: unknown) => {
        setError(
          cause instanceof Error && cause.message
            ? cause.message
            : `Couldn't connect to ${pending}. Approve the request in your wallet and try again.`,
        );
        attempted.current = null;
      })
      .finally(() => setPending(null));
  }, [pending, wallet, connected, connect]);

  const continueConnect = () => {
    if (!selected || pending) return;
    setPending(selected);
    select(selected);
  };

  return (
    <ConnectWalletContext.Provider value={{ open: openModal }}>
      {children}
      {open && typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
            role="presentation"
            onClick={closeModal}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="connect-wallet-title"
              className="relative w-full max-w-[400px] overflow-hidden rounded-[10px] bg-[#10141f] text-white shadow-[0_8px_20px_rgba(0,0,0,0.6)]"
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
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#9945FF] to-[#14F195] text-2xl font-bold text-[#10141f]">
                    T
                  </div>
                  <h2 id="connect-wallet-title" className="mt-5 text-2xl font-medium leading-9">
                    Connect your wallet
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-white/60">
                    TradeSure uses your Solana wallet to sign trades. Your keys never leave the wallet.
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep("wallets")}
                    className="mt-7 w-full rounded-md bg-gradient-to-r from-[#9945FF] to-[#14F195] px-4 py-3 text-sm font-semibold text-[#10141f] transition hover:opacity-90"
                  >
                    Get started
                  </button>
                  <p className="mt-4 text-xs text-white/40">Takes a few seconds. No account or password.</p>
                </div>
              ) : (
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
                            {ready ? "Detected" : "Install"}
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
              )}
            </div>
          </div>,
          document.body,
        )}
    </ConnectWalletContext.Provider>
  );
}
