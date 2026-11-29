import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "../config/env.js";
import type {
  AgentReviewRecord,
  AgentType,
  RiskLevel,
  TradeRecord,
  TradeStatus,
  TransactionRecord,
  TransactionStatus,
  TransactionType,
} from "../types/index.js";

export class ServiceUnavailableError extends Error {
  readonly statusCode = 503;
  constructor(message: string) {
    super(message);
    this.name = "ServiceUnavailableError";
  }
}

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!env.isSupabaseConfigured) {
    throw new ServiceUnavailableError(
      "Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.",
    );
  }
  if (!client) {
    client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

export interface CreateTradeInput {
  buyer_wallet: string;
  seller_wallet: string;
  title: string;
  description: string;
  amount: number;
  token_mint: string;
  delivery_deadline: string;
  delivery_requirements: string;
  acceptance_conditions: string;
  on_chain_trade_id?: string | null;
}

export interface UpdateTradeMetadataInput {
  title?: string;
  description?: string;
  delivery_deadline?: string;
  delivery_requirements?: string;
  acceptance_conditions?: string;
}

export async function insertTrade(input: CreateTradeInput): Promise<TradeRecord> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("trades")
    .insert({
      ...input,
      status: "DRAFT",
      on_chain_trade_id: input.on_chain_trade_id ?? null,
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to create trade: ${error.message}`);
  return data as TradeRecord;
}

export async function listTrades(filters?: {
  wallet?: string;
  status?: TradeStatus;
  limit?: number;
}): Promise<TradeRecord[]> {
  const supabase = getSupabase();
  let query = supabase
    .from("trades")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(filters?.limit ?? 50);

  if (filters?.status) {
    query = query.eq("status", filters.status);
  }
  if (filters?.wallet) {
    query = query.or(
      `buyer_wallet.eq.${filters.wallet},seller_wallet.eq.${filters.wallet}`,
    );
  }

  const { data, error } = await query;
  if (error) throw new Error(`Failed to list trades: ${error.message}`);
  return (data ?? []) as TradeRecord[];
}

export async function getTradeById(id: string): Promise<TradeRecord | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("trades")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Failed to fetch trade: ${error.message}`);
  return (data as TradeRecord | null) ?? null;
}

export async function updateTradeMetadata(
  id: string,
  updates: UpdateTradeMetadataInput,
): Promise<TradeRecord | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("trades")
    .update(updates)
    .eq("id", id)
    .select("*")
    .maybeSingle();

  if (error) throw new Error(`Failed to update trade: ${error.message}`);
  return (data as TradeRecord | null) ?? null;
}

export async function updateTradeVerifiedState(
  id: string,
  status: TradeStatus,
  onChainTradeId?: string,
): Promise<TradeRecord> {
  const supabase = getSupabase();
  const patch: Record<string, unknown> = { status };
  if (onChainTradeId !== undefined) {
    patch.on_chain_trade_id = onChainTradeId;
  }

  const { data, error } = await supabase
    .from("trades")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();

  if (error) throw new Error(`Failed to update verified trade state: ${error.message}`);
  return data as TradeRecord;
}

export async function insertAgentReview(input: {
  trade_id?: string | null;
  agent_type: AgentType;
  result: Record<string, unknown>;
  risk_level?: RiskLevel | null;
}): Promise<AgentReviewRecord> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("agent_reviews")
    .insert({
      trade_id: input.trade_id ?? null,
      agent_type: input.agent_type,
      result: input.result,
      risk_level: input.risk_level ?? null,
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to save agent review: ${error.message}`);
  return data as AgentReviewRecord;
}

export async function getTradeReviews(tradeId: string): Promise<AgentReviewRecord[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("agent_reviews")
    .select("*")
    .eq("trade_id", tradeId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to fetch agent reviews: ${error.message}`);
  return (data ?? []) as AgentReviewRecord[];
}

export async function upsertTransactionRecord(input: {
  trade_id: string;
  transaction_signature: string;
  transaction_type: TransactionType;
  status: TransactionStatus;
}): Promise<TransactionRecord> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("transactions")
    .upsert(input, { onConflict: "transaction_signature" })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to record transaction: ${error.message}`);
  return data as TransactionRecord;
}

export async function getTradeTransactions(
  tradeId: string,
): Promise<TransactionRecord[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("transactions")
    .select("*")
    .eq("trade_id", tradeId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Failed to fetch transactions: ${error.message}`);
  return (data ?? []) as TransactionRecord[];
}
