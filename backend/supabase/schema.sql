-- TradeSure Supabase Schema
-- Run this in the Supabase SQL Editor to create the required tables.

create extension if not exists "pgcrypto";

create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  buyer_wallet text not null,
  seller_wallet text not null,
  title text not null,
  description text not null,
  amount numeric not null check (amount > 0),
  token_mint text not null,
  delivery_deadline timestamptz not null,
  delivery_requirements text not null,
  acceptance_conditions text not null,
  status text not null default 'DRAFT' check (
    status in (
      'DRAFT',
      'CREATED',
      'FUNDED',
      'DELIVERED',
      'COMPLETED',
      'CANCELLED',
      'REFUNDED'
    )
  ),
  on_chain_trade_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_trades_buyer_wallet on public.trades (buyer_wallet);
create index if not exists idx_trades_seller_wallet on public.trades (seller_wallet);
create index if not exists idx_trades_status on public.trades (status);
create index if not exists idx_trades_on_chain_trade_id on public.trades (on_chain_trade_id);

create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_trades_updated_at on public.trades;
create trigger trg_trades_updated_at
before update on public.trades
for each row
execute function public.set_updated_at();

create table if not exists public.agent_reviews (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid references public.trades (id) on delete cascade,
  agent_type text not null check (agent_type in ('DEAL', 'RISK', 'PAYMENT')),
  result jsonb not null,
  risk_level text check (risk_level in ('LOW', 'MEDIUM', 'HIGH')),
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_reviews_trade_id on public.agent_reviews (trade_id);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  trade_id uuid not null references public.trades (id) on delete cascade,
  transaction_signature text not null unique,
  transaction_type text not null check (
    transaction_type in (
      'CREATE_TRADE',
      'FUND_TRADE',
      'SUBMIT_DELIVERY',
      'APPROVE_MILESTONE',
      'CLAIM_AFTER_TIMEOUT',
      'REFUND_AFTER_DEADLINE',
      'CANCEL_TRADE',
      'REQUEST_CANCEL',
      'ACCEPT_CANCEL',
      'CLOSE_TRADE'
    )
  ),
  status text not null check (status in ('PENDING', 'CONFIRMED', 'FAILED')),
  created_at timestamptz not null default now()
);

create index if not exists idx_transactions_trade_id on public.transactions (trade_id);
create index if not exists idx_transactions_signature on public.transactions (transaction_signature);
