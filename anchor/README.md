# TradeSure Anchor program

One program, two accounts (`Trade`, `SellerStats`), one vault per trade (the
associated token account of the Trade PDA), and 11 instructions. All token
accounts are `InterfaceAccount`s, so both SPL Token and Token-2022 mints work.
There is no arbitrator and no dispute flow: delivered parts are either approved
by the buyer or released automatically when the review window ends.

> **Deployment required:** the on-chain program still running on devnet is the
> old version with arbitrator accounts and `resolve_dispute`. The backend team
> must rebuild and redeploy this program, then publish the matching IDL before
> the app can use the new instruction set.

## Toolchain

Use Anchor CLI **0.29.x** with `anchor-lang`/`anchor-spl` **0.29.0**. Newer
Anchor CLIs use a different IDL-build path and fail with `IDL doesn't exist`
against these crates. Build through the repo-local CLI if installed:

```bash
export PATH="$HOME/.anchor029/bin:$HOME/.cargo/bin:$PATH"
NO_DNA=1 anchor build
```

`cargo check --workspace` works with any recent Rust toolchain and is a useful
fast check when the Anchor CLI is unavailable.

## Build and deploy (devnet)

The deploy wallet is `~/.config/solana/id.json` (`EncaB42…yAEy`). The public
devnet RPC faucet is closed (HTTP 410) and `devnet-pow` cannot bootstrap a zero
balance, so fund this wallet once from https://faucet.solana.com before
deploying. Then:

```bash
cd anchor
NO_DNA=1 anchor build
NO_DNA=1 anchor deploy --provider.cluster devnet
```

`Anchor.toml` and `declare_id!` are synced to
`target/deploy/tradesure-keypair.json` (`J9Nx1JbAyiJQxbzdKqTHnDHFLgith2dqfYV72oSwioTT`).
If you deploy with a different keypair, run `anchor keys sync` and rebuild.

## Frontend wiring (already done)

`app/idl/tradesure.json` keeps the hand-written IDL v0 shape that the frontend
uses (explicit discriminators and `writable`/`signer` flags). Its `address` and
`app/.env`'s `NEXT_PUBLIC_PROGRAM_ID` are both set to the program ID above, so
the placeholder banner is gone. Do **not** overwrite it with
`target/idl/tradesure.json` unless you also migrate the client to Anchor's
generated IDL shape. The IDL mirrors the arbitrator-free Rust program:
11 instructions, 8 events and errors 6000–6018.

## IDL compatibility notes (where the spec and `app/idl/tradesure.json` differ)

The Rust code follows the hand-written IDL, because the frontend was written
against it:

- **Cancellation is two-step in the IDL/frontend**: `request_cancel` (either
  party) followed by `accept_cancel` (the other party), with a `CancelRequested`
  event, a `cancel_requested_by` field on `Trade`, and a `CancelNotRequested`
  error. The written spec instead describes a single `mutual_cancel`. Both are
  implemented: the two IDL instructions are the ones the app calls, and
  `mutual_cancel` is an additional atomic two-signer variant for spec parity.
  Both the program and the app IDL now expose 11 instructions.
- **IDL-only fields**: `Trade.cancel_requested_by`, `Milestone.label` and
  `MilestoneInput.label` (`[u8; 32]`, zero-padded UTF-8 from the client's
  `labelToBytes`) are stored even though the spec's struct listing omits them.
- **IDL-only errors/events**: `CancelNotRequested` (6017), `VaultNotEmpty`
  (6018) and `CancelRequested` are implemented, in that exact code/event order.
- **Cancel outcome**: `accept_cancel` / `mutual_cancel` refund every pending
  milestone, increment `refunds`, set status `Cancelled` and emit
  `TradeCancelled` (not `TradeCompleted`), matching the UI's "Trade cancelled
  and refunded" flow rather than spec section 4.2's "Completed after all
  settled" rule.
- **On-time stat**: `submit_delivery` has no `seller_stats` account in the IDL,
  so `milestones_on_time` is incremented when a delivered milestone is released
  (`delivered_at <= deadline`, always true by the delivery rule).
- **`evidence_uri`** is never stored on-chain; it is emitted only in
  `DeliverySubmitted`, as the spec requires and the IDL's event shape expects.
- **No arbitrator/dispute state**: `Trade` has no `arbitrator` field,
  `Milestone` has no `seller_bps`, `SellerStats` has no `disputes` counter, and
  `raise_dispute` / `resolve_dispute` are not part of the program or IDL.

Everything else (instruction names/argument order, account names/order/mutability,
account struct field order, event field order, error names/order/codes and
PDA seeds) matches `app/idl/tradesure.json` exactly.
