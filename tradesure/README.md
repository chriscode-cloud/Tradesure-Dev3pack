# TradeSure — Solana Milestone Escrow Program

An AI-assisted trade assurance and milestone-based blockchain escrow smart contract built on Solana using the [Anchor framework](https://www.anchor-lang.com) (`v1.2.2`), supporting both classic SPL Token and Token-2022 mints.

**Program ID:** `BuBeVqDQXJVdFVrC1WGYvXpfLPrkqerQVYPVFG8kZ4Bt`

---

## Overview

TradeSure connects sellers and buyers through milestone-based trade agreements and non-custodial token escrow:

1. **Create Trade (`create_trade`)** — Seller initializes a `Trade` PDA (1–3 milestones), its Associated Token Account `vault`, and `SellerStats` PDA.
2. **Fund Trade (`fund_trade`)** — Buyer deposits the full `total_amount` into the PDA-controlled `vault` (`Funded`).
3. **Submit Delivery (`submit_delivery`)** — Seller submits delivery evidence (`evidence_hash` + `evidence_uri`) for a milestone before its deadline (`Delivered`).
4. **Approve Milestone (`approve_milestone`)** — Buyer approves a delivered milestone, transferring funds from `vault` to the seller (`Released`).
5. **Claim After Timeout (`claim_after_timeout`)** — If the buyer does not respond before `review_deadline`, the seller can claim the milestone payment.
6. **Refund After Deadline (`refund_after_deadline`)** — If the seller misses a milestone deadline, the buyer can reclaim those funds (`Refunded`).
7. **Cancel Flows**:
   - `cancel_trade` — Seller cancels an unfunded `Created` trade and closes the vault.
   - `request_cancel` / `accept_cancel` — Two-step mutual cancellation on a `Funded` trade (refunds pending milestones to the buyer).
   - `mutual_cancel` — Atomic two-signer mutual cancellation.
8. **Close Trade (`close_trade`)** — Seller closes a `Completed` trade and empty `vault` to reclaim rent.
9. **User Profiles (`upsert_profile`)** — On-chain `UserProfile` PDA (`name`, `bio`, `avatar`).

> All financial rules (signer checks, milestone deadlines, review windows, mint/owner validation, and PDA-signed escrow transfers) are enforced on-chain independently of off-chain AI agents.

---

## Toolchain

| Tool | Version |
|---|---|
| Rust | 1.100.1 (workspace pinned to `1.89.0` via `rust-toolchain.toml`) |
| Solana / Agave CLI | 4.3.2 |
| Anchor CLI | 1.2.2 |
| Node.js | 22.19.0 |
| npm | 11.8.0 |

---

## Project Structure

```text
tradesure/
├── Anchor.toml                        # Workspace config (localnet & devnet)
├── Cargo.toml                         # Workspace Cargo manifest
├── package.json                       # TypeScript & LiteSVM test dependencies
├── tsconfig.json                      # TypeScript compiler config
├── rust-toolchain.toml                # Pinned Rust 1.89.0 toolchain
├── security.json                      # Security contact metadata
├── migrations/
│   └── deploy.ts                      # Anchor deployment script
├── tests/
│   └── tradesure.ts                   # LiteSVM TypeScript integration & security tests
└── programs/
    └── tradesure/
        ├── Cargo.toml                 # Program crate (anchor-lang, anchor-spl)
        └── src/
            ├── lib.rs                 # Program entry point, 12 instructions & account contexts
            ├── constants.rs           # Limits (MAX_MILESTONES, MIN_REVIEW_WINDOW, etc.)
            ├── error.rs               # Custom TradesureError enum (6000..=6021)
            └── state.rs               # Trade, Milestone, SellerStats, UserProfile & events
```

---

## PDA Architecture

| Account | Seeds | Authority / Notes |
|---|---|---|
| `Trade` | `[b"trade", seller.key().as_ref(), &trade_id.to_le_bytes()]` | Program-derived; owns the `vault` ATA |
| `vault` | Associated Token Account of `(mint, trade)` | Controlled exclusively by `Trade` PDA |
| `SellerStats` | `[b"stats", seller.key().as_ref()]` | Tracks created/completed trades, releases, refunds, volume |
| `UserProfile` | `[b"profile", owner.key().as_ref()]` | Public wallet profile (`name`, `bio`, `avatar`) |

---

## Build, Test & Deploy

### Build SBF Binary & IDL

```bash
cd tradesure
cargo check
anchor build
```

`anchor build` outputs:
- SBF binary: `target/deploy/tradesure.so`
- IDL: `target/idl/tradesure.json`
- TypeScript types: `target/types/tradesure.ts`

### Run Tests (In-Process LiteSVM)

```bash
cd tradesure
npm install
npx ts-mocha -p ./tsconfig.json -t 1000000 tests/**/*.ts
```

### Devnet Deployment

```bash
solana config set --url devnet
solana airdrop 2 --url devnet
anchor build
anchor deploy --provider.cluster devnet
```

### Frontend Integration

The frontend (`../frontend/app`) reads `idl/tradesure.json` and `NEXT_PUBLIC_PROGRAM_ID` (`BuBeVqDQXJVdFVrC1WGYvXpfLPrkqerQVYPVFG8kZ4Bt`). After any contract rebuild, copy `target/idl/tradesure.json` to `../frontend/app/idl/tradesure.json`.

---

## Security

> [!WARNING]
> This program has **not** been audited. Do not deploy to mainnet without a professional security review.

Security contact metadata is stored in [`security.json`](./security.json).

---

## License

MIT
