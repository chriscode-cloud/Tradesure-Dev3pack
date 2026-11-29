"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAnchorWallet, useConnection, useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey, TransactionInstruction } from "@solana/web3.js";
import { useToast } from "@/components/Toast";
import { explainError, sendIxs } from "./actions";
import { fetchProfile, fetchStats, fetchTrade, fetchTradesBy, getProgram, parsePubkey, profilePda, statsPda } from "./program";
import { deliveriesFrom, fetchTimeline } from "./timeline";
import type { SellerStats, TimelineEvent, Trade, UserProfile } from "./types";

export function useProgram() {
  const { connection } = useConnection();
  const wallet = useAnchorWallet();
  return useMemo(() => getProgram(connection, wallet), [connection, wallet]);
}

/**
 * Seconds "now", corrected by the chain clock so countdowns match what the program will accept.
 */
export function useChainNow(tickMs = 1000) {
  const { connection } = useConnection();
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const slot = await connection.getSlot("confirmed");
        const t = await connection.getBlockTime(slot);
        if (alive && t) setOffset(t - Math.floor(Date.now() / 1000));
      } catch {
        /* fall back to local clock */
      }
    })();
    return () => {
      alive = false;
    };
  }, [connection]);
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  return now + offset;
}

/** Loads a trade, its timeline and the seller's stats, and keeps them live via onAccountChange. */
export function useTrade(address: string) {
  const { connection } = useConnection();
  const program = useProgram();
  const pda = useMemo(() => parsePubkey(address), [address]);
  const [trade, setTrade] = useState<Trade | null>(null);
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [stats, setStats] = useState<SellerStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const programRef = useRef(program);
  programRef.current = program;

  const refresh = useCallback(async () => {
    if (!pda) {
      setError("This link is not a valid trade address.");
      setLoading(false);
      return;
    }
    try {
      const [t, ev] = await Promise.all([fetchTrade(programRef.current, pda), fetchTimeline(connection, pda).catch(() => [])]);
      setTrade(t);
      setMissing(!t);
      setEvents(ev);
      if (t) setStats(await fetchStats(programRef.current, t.seller).catch(() => null));
      setError(null);
    } catch (e) {
      setError(explainError(e));
    } finally {
      setLoading(false);
    }
  }, [pda, connection]);

  useEffect(() => {
    refresh();
    if (!pda) return;
    const id = connection.onAccountChange(pda, () => refresh(), { commitment: "confirmed" });
    return () => {
      connection.removeAccountChangeListener(id);
    };
  }, [pda, connection, refresh]);

  const deliveries = useMemo(() => deliveriesFrom(events), [events]);
  return { trade, events, deliveries, stats, loading, error, missing, refresh };
}

export function useSellerStats(wallet: PublicKey | null) {
  const program = useProgram();
  const [stats, setStats] = useState<SellerStats | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!wallet) return setStats(null);
    let alive = true;
    setLoading(true);
    fetchStats(program, wallet)
      .then((s) => alive && setStats(s))
      .catch(() => alive && setStats(null))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [program, wallet]);
  return { stats, loading };
}

/**
 * Reads a wallet's TradeSure profile from the program itself:
 * UserProfile at ["profile", owner], SellerStats at ["stats", seller] and
 * every Trade where it is the seller. A missing account is a valid empty
 * state, not a read failure.
 */
export function useProfile(wallet: string) {
  const { connection } = useConnection();
  const program = useProgram();
  const pda = useMemo(() => parsePubkey(wallet), [wallet]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [stats, setStats] = useState<SellerStats | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const programRef = useRef(program);
  const request = useRef(0);
  programRef.current = program;

  const refresh = useCallback(async () => {
    const id = ++request.current;
    if (!pda) {
      setError("That isn't a valid wallet address.");
      setLoading(false);
      return;
    }
    setRefreshing(true);
    try {
      const [profileResult, statsResult, tradesResult] = await Promise.allSettled([
        fetchProfile(programRef.current, pda),
        fetchStats(programRef.current, pda),
        fetchTradesBy(programRef.current, "seller", pda),
      ]);
      if (id !== request.current) return;
      setProfile(profileResult.status === "fulfilled" ? profileResult.value : null);
      setStats(statsResult.status === "fulfilled" ? statsResult.value : null);
      setTrades(tradesResult.status === "fulfilled" ? tradesResult.value : []);
      const failures = [profileResult, statsResult, tradesResult]
        .filter((r): r is PromiseRejectedResult => r.status === "rejected")
        .map((r) => explainError(r.reason));
      setError(failures.length ? failures.join(" ") : null);
      setFetchedAt(Date.now());
    } finally {
      if (id === request.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [pda]);

  useEffect(() => {
    setProfile(null);
    setStats(null);
    setTrades([]);
    setError(null);
    setFetchedAt(null);
    setLoading(true);
    void refresh();
    return () => {
      // Ignore responses for a wallet the user has navigated away from.
      request.current += 1;
    };
  }, [refresh]);

  // Profile saves and trade/milestone changes both mutate one of these PDAs.
  useEffect(() => {
    if (!pda) return;
    const listen = () => void refresh();
    const ids = [
      connection.onAccountChange(profilePda(pda), listen, { commitment: "confirmed" }),
      connection.onAccountChange(statsPda(pda), listen, { commitment: "confirmed" }),
    ];
    return () => {
      ids.forEach((id) => connection.removeAccountChangeListener(id));
    };
  }, [connection, pda, refresh]);

  return { profile, stats, trades, loading, refreshing, error, fetchedAt, refresh };
}

/** Wraps "build instructions → sign in wallet → confirm → toast" with a pending flag. */
export function useTx() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const toast = useToast();
  const [pending, setPending] = useState<string | null>(null);

  const run = useCallback(
    async (key: string, successTitle: string, build: () => Promise<TransactionInstruction[]>) => {
      setPending(key);
      try {
        const ixs = await build();
        const { signature } = await sendIxs(connection, wallet, ixs);
        toast({ kind: "success", title: successTitle, signature });
        return signature;
      } catch (e) {
        console.error("TradeSure transaction failed", e);
        toast({ kind: "error", title: "Not completed", detail: explainError(e) });
        return null;
      } finally {
        setPending(null);
      }
    },
    [connection, wallet, toast],
  );
  return { run, pending };
}
