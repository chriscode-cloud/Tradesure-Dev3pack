"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { explorerTx } from "@/lib/config";

type Kind = "success" | "error" | "info";
interface ToastItem {
  id: number;
  kind: Kind;
  title: string;
  detail?: string;
  signature?: string;
}

const Ctx = createContext<(t: Omit<ToastItem, "id">) => void>(() => {});

export function useToast() {
  return useContext(Ctx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((t: Omit<ToastItem, "id">) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs, { ...t, id }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), t.kind === "error" ? 9000 : 6000);
  }, []);

  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 lg:bottom-4">
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto w-full max-w-md rounded-2xl border px-4 py-3 shadow-lg ${
              t.kind === "error"
                ? "border-clay/30 bg-clay-100 text-clay"
                : t.kind === "success"
                  ? "border-forest/20 bg-forest-100 text-forest"
                  : "border-line bg-card text-ink"
            }`}
          >
            <p className="text-sm font-semibold">{t.title}</p>
            {t.detail && <p className="mt-0.5 text-sm opacity-90">{t.detail}</p>}
            {t.signature && (
              <a href={explorerTx(t.signature)} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-medium underline">
                View on Solana Explorer ↗
              </a>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
