# TradeSure

An AI-assisted trade assurance and milestone-based non-custodial escrow platform built on **Solana** using **Anchor (`v1.2.2`)** and a **Next.js** web application.

**Program ID (Anchor 1.2.2):** `BuBeVqDQXJVdFVrC1WGYvXpfLPrkqerQVYPVFG8kZ4Bt`

---

## Repository Structure

```text
├── app/          # Next.js frontend (Wallet Adapter, Anchor client, trade & profile UI)
├── tradesure/    # Anchor 1.2.2 Solana smart contract, IDL, and LiteSVM tests
├── anchor/       # Legacy Anchor 0.29 reference program
└── TradeSure — Build Pack (SRS, Architecture & Specs).md
```

---

## Core Escrow Flow

TradeSure enforces all financial rules on-chain across 12 Anchor instructions (supporting both classic **SPL Token** and **Token-2022** mints):

1. **`create_trade`** — Seller initializes a `Trade` PDA (1–3 milestones), its Associated Token Account `vault`, and a `SellerStats` PDA.
2. **`fund_trade`** — Buyer deposits the full `total_amount` into the PDA-controlled `vault` (`Funded`).
3. **`submit_delivery`** — Seller submits delivery evidence (`evidence_hash` + `evidence_uri`) for a milestone before its deadline (`Delivered`).
4. **`approve_milestone`** — Buyer approves a delivered milestone, releasing funds from `vault` to the seller (`Released`).
5. **`claim_after_timeout`** — Seller claims milestone funds if the buyer does not respond before `review_deadline`.
6. **`refund_after_deadline`** — Buyer reclaims milestone funds if the seller misses the milestone deadline (`Refunded`).
7. **Cancel Flows**:
   - `cancel_trade` — Seller cancels an unfunded `Created` trade and closes the vault.
   - `request_cancel` / `accept_cancel` — Two-step mutual cancellation on a `Funded` trade.
   - `mutual_cancel` — Atomic two-signer mutual cancellation.
8. **`close_trade`** — Seller closes a `Completed` trade and empty `vault` to reclaim rent.
9. **`upsert_profile`** — Creates or updates an on-chain `UserProfile` PDA (`name`, `bio`, `avatar`).

---

## Quick Start

### 1. Smart Contract (`tradesure/`)

```bash
cd tradesure
anchor build
cargo test
```

> See [`tradesure/README.md`](./tradesure/README.md) for full account layouts, PDA seeds, error codes, and Windows build notes.

### 2. Frontend (`app/`)

```bash
cd app
npm install
```

Create `app/.env.local`:

```env
NEXT_PUBLIC_CLUSTER=devnet
NEXT_PUBLIC_RPC_URL=https://api.devnet.solana.com
NEXT_PUBLIC_PROGRAM_ID=BuBeVqDQXJVdFVrC1WGYvXpfLPrkqerQVYPVFG8kZ4Bt
NEXT_PUBLIC_USDC_MINT=4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU
NEXT_PUBLIC_IPFS_GATEWAY=https://gateway.pinata.cloud/ipfs/
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
