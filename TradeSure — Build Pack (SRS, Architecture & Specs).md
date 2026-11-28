# TradeSure — Build Pack (SRS, Architecture & Specs)

Nov 28, 2026 · @Someone

## 1. Overview

TradeSure is a USDC escrow app for small businesses on Solana: a seller turns a WhatsApp deal into an onchain trade agreement, the buyer funds it, and a custom Rust program releases payment by rules neither side can break. Tagline: *Deliver with confidence. Get paid with proof.*

**Purpose of this pack.** It is the single source of truth for a two-person team building TradeSure for the hackathon: what to build (SRS), how the parts fit (architecture), and the exact program, frontend and AI specs.

**In scope (MVP)**

- A custom Anchor program on Solana devnet holding USDC in escrow per trade
- One to three milestones per trade, each with its own amount and deadline
- Enforced deadlines: auto-release to the seller and auto-refund to the buyer
- A simple dispute flow with an arbitrator both parties see before funding
- A web app with wallet connect, a shareable payment link and a trade timeline
- An AI assistant that turns a chat, invoice or sentence into a draft agreement with flags
- A seller profile built from onchain trade history

**Out of scope (MVP)**

- Fiat on/off-ramps and mobile money (shown as roadmap only)
- Legal-grade dispute resolution, KYC, multi-currency, mobile apps
- Mainnet deployment with real funds

**Glossary**

| Term | Meaning |
| --- | --- |
| Trade | One agreement between a seller and a buyer, with 1–3 milestones |
| Milestone | A portion of the trade amount, released on delivery and approval |
| Escrow vault | A USDC token account owned by the program, not by any person |
| PDA | Program Derived Address: an account address the program controls |
| Review window | Time the buyer has to approve or dispute after delivery |
| Arbitrator | A wallet named at creation that can settle a disputed milestone |
| Auto-release | Seller claims a delivered milestone after the review window passes |
| Auto-refund | Buyer reclaims a milestone the seller did not deliver by its deadline |
| IDL | Interface file Anchor generates; the frontend's contract with the program |

**Team roles**

| Member | Owns |
| --- | --- |
| Person A — Program | Anchor program, tests, devnet deploy, history indexer script |
| Person B — Product | Next.js app, wallet flows, AI assistant, demo video, slides, README |

## 2. Software Requirements Specification (SRS)

The MVP must let a seller and buyer complete, time out, refund or dispute a milestone trade on devnet, with every money movement enforced by the program.

### 2.1 Users

| Actor | Who | Main goals |
| --- | --- | --- |
| Seller | Freelancer, supplier, vendor | Create trades, get paid on time, build a track record |
| Buyer | Business or individual client | Pay only for delivered work, get refunds if not delivered |
| Arbitrator | Wallet both sides agree on (MVP: TradeSure team wallet) | Settle disputed milestones |
| Viewer | Lender, partner, new client | Check a seller's verified trade history |

### 2.2 Functional requirements

Priority: **M** = must have for the demo, **S** = should have, **C** = could have.

| ID | Requirement | Priority |
| --- | --- | --- |
| FR-01 | Users connect a Solana wallet (Phantom, Solflare) on devnet | M |
| FR-02 | Seller creates a trade: buyer wallet, title, 1–3 milestones (amount, delivery deadline), review window, arbitrator | M |
| FR-03 | System generates a shareable payment link per trade (`/pay/<tradePDA>`) | M |
| FR-04 | Buyer views full terms and funds the whole trade in USDC in one transaction | M |
| FR-05 | Funds move into a program-owned vault; no person can withdraw except by program rules | M |
| FR-06 | Seller submits delivery for a milestone with an evidence link and its SHA-256 hash | M |
| FR-07 | Buyer approves a delivered milestone; program releases that milestone's USDC to the seller | M |
| FR-08 | After the review window passes with no approval or dispute, seller can claim the milestone | M |
| FR-09 | If the delivery deadline passes with no delivery, buyer can reclaim that milestone | M |
| FR-10 | Seller can cancel a trade before it is funded; both can mutually cancel funded, undelivered milestones (refund to buyer) | S |
| FR-11 | Buyer can raise a dispute on a delivered milestone during the review window; funds freeze | M |
| FR-12 | Arbitrator resolves a dispute by splitting the milestone between seller and buyer (0–100%) | M |
| FR-13 | Trade page shows a status timeline and Solana Explorer links for every transaction | M |
| FR-14 | AI assistant turns pasted chat text, a typed sentence, or an invoice image into a draft trade | M (text), S (image) |
| FR-15 | AI flags inconsistencies: mismatched dates, amounts vs quantities, missing deadlines | M |
| FR-16 | User reviews and edits every AI-drafted field before signing; AI never signs | M |
| FR-17 | Seller profile shows completed trades, total volume, disputes, on-time rate, read from chain | S |
| FR-18 | AI drafts reminder messages when deadlines approach | C |
| FR-19 | Trade account is closed and rent returned to the seller once all milestones settle | C |

### 2.3 Non-functional requirements

| ID | Category | Requirement |
| --- | --- | --- |
| NFR-01 | Security | All rules (who, when, how much) enforced in the program; the frontend is never trusted |
| NFR-02 | Security | Every instruction checks signer, trade status, milestone status and the chain clock |
| NFR-03 | Correctness | Sum of milestone amounts equals funded amount; vault balance never goes negative |
| NFR-04 | Performance | Each user action confirms in under 5 seconds on devnet |
| NFR-05 | Cost | Each trade costs the seller under 0.01 SOL in rent, refunded on close |
| NFR-06 | Usability | Buyer page works on a phone screen opened from WhatsApp; no crypto jargon on main buttons |
| NFR-07 | Privacy | No names, phone numbers or files stored onchain; only wallets, amounts, dates and evidence hashes |
| NFR-08 | Reliability | App reads state directly from chain; no database required for core flows |
| NFR-09 | Transparency | Every state change emits an event and links to Solana Explorer |
| NFR-10 | Maintainability | Program has tests for every instruction and every failure path |

### 2.4 Constraints

- Must deploy a unique Solana program written in Rust to devnet or mainnet (hackathon rule)
- Two-person team; MVP must fit the hackathon timeline
- USDC on devnet: Circle devnet USDC, or a team-created test mint with 6 decimals
- AI output is untrusted input and must be validated before it reaches the form

### 2.5 Assumptions

- Buyer and seller both have a Solana wallet with a little devnet SOL for fees
- The buyer funds the full trade upfront; milestones release it in parts
- The arbitrator is trusted by both parties and is shown before funding
- For the demo, review windows can be as short as 60 seconds

## 3. System architecture

TradeSure has four layers: users, a Next.js web app with a server-side AI agent, outside services, and the `tradesure` program on Solana, which is the only part trusted with money.

&#91;embedded content: TradeSure system architecture · 4 layers\]

The app and AI agent only prepare transactions; every one is signed in the user's wallet and checked again by the program, so a bug or bad AI output in the app cannot move funds.

### 3.1 Components

| Component | Tech | Responsibility |
| --- | --- | --- |
| Solana program | Rust, Anchor, anchor-spl | Escrow rules, vault, milestones, deadlines, disputes, stats |
| Web app | Next.js, TypeScript, Tailwind | All pages; reads chain state; builds transactions |
| Wallet | Phantom, Solflare via wallet-adapter | Signs every transaction; holds the user's keys |
| AI agent | Next.js API route + LLM with tool calling, Zod | Draft trades, flags, unsigned transaction |
| RPC | Helius devnet (free tier) | Reads accounts and events, submits transactions |
| Evidence storage | IPFS via Pinata (or Supabase storage) | Holds delivery files; hash lives onchain |
| Hosting | Vercel (app), GitHub (code) | Public demo URL and repo |
| Test token | Circle devnet USDC or team test mint (6 decimals) | Money in the demo |

### 3.2 Main data flow

1. Seller pastes a chat into `/new`; the AI agent returns a draft and flags
2. Seller edits and confirms; the wallet signs `create_trade`; the `Trade` PDA is created
3. Seller shares `/pay/<trade>` on WhatsApp
4. Buyer opens the link, reviews terms, signs `fund_trade`; USDC moves into the vault
5. Seller uploads evidence; the browser hashes it; seller signs `submit_delivery`
6. Buyer signs `approve_milestone`, or the window ends and seller signs `claim_after_timeout`; USDC moves vault → seller
7. `SellerStats` updates; the profile page shows the new totals

### 3.3 Repository layout

```
tradesure/
├─ programs/tradesure/src/
│  ├─ lib.rs              # instruction entry points
│  ├─ state.rs            # Trade, Milestone, SellerStats, enums
│  ├─ errors.rs
│  ├─ events.rs
│  └─ instructions/       # one file per instruction
├─ tests/tradesure.ts      # anchor test suite (T-01 to T-15)
├─ app/                    # Next.js frontend
│  ├─ app/(routes)         # /, /new, /pay/[trade], /trade/[trade], /profile/[wallet], /arbitrate
│  ├─ app/api/agent/       # AI agent route
│  ├─ lib/program.ts       # Anchor client, PDA helpers
│  └─ idl/tradesure.json   # copied from target/idl after each build
├─ Anchor.toml
└─ README.md
```

## 4. Solana program spec (Anchor)

One program, `tradesure`, with two account types, one vault per trade and eleven instructions; every money movement is signed by the trade PDA and gated by status, signer and the chain clock.

### 4.1 Accounts and PDAs

| Account | Seeds | Owner / authority | Purpose |
| --- | --- | --- | --- |
| `Trade` | `["trade", seller, trade_id.to_le_bytes()]` | Program | Terms, milestones, status |
| Vault | Associated token account of (`Trade` PDA, USDC mint) | `Trade` PDA | Holds the escrowed USDC |
| `SellerStats` | `["stats", seller]` | Program | Running totals for the seller profile |

```rust
pub const MAX_MILESTONES: usize = 3;
pub const MIN_REVIEW_WINDOW: i64 = 60;          // seconds; demo-friendly
pub const MAX_TITLE_LEN: usize = 64;
pub const MAX_URI_LEN: usize = 100;

#[account]
#[derive(InitSpace)]
pub struct Trade {
    pub seller: Pubkey,
    pub buyer: Pubkey,
    pub arbitrator: Pubkey,
    pub mint: Pubkey,
    pub trade_id: u64,
    #[max_len(64)]
    pub title: String,
    pub total_amount: u64,          // base units, 6 decimals
    pub review_window: i64,         // seconds
    pub created_at: i64,
    pub funded_at: i64,
    pub status: TradeStatus,
    pub milestone_count: u8,
    pub milestones: [Milestone; 3],
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace)]
pub struct Milestone {
    pub amount: u64,
    pub deadline: i64,              // delivery deadline, unix seconds
    pub status: MilestoneStatus,
    pub delivered_at: i64,
    pub review_deadline: i64,       // delivered_at + review_window
    pub evidence_hash: [u8; 32],    // SHA-256 of the delivered file
    pub seller_bps: u16,            // set by arbitrator; 10000 = all to seller
}
// evidence_uri is emitted in the DeliverySubmitted event, not stored, to keep the account small

#[account]
#[derive(InitSpace)]
pub struct SellerStats {
    pub seller: Pubkey,
    pub trades_created: u32,
    pub trades_completed: u32,
    pub milestones_released: u32,
    pub milestones_on_time: u32,
    pub refunds: u32,
    pub disputes: u32,
    pub volume_released: u64,
    pub bump: u8,
}

pub enum TradeStatus { Created, Funded, Completed, Cancelled }
pub enum MilestoneStatus { Pending, Delivered, Disputed, Released, Refunded, Resolved }
```

A milestone is **settled** when it is `Released`, `Refunded` or `Resolved`. When every milestone is settled, the trade becomes `Completed`.

### 4.2 Instructions

| # | Instruction | Signer | Requires | Effect |
| --- | --- | --- | --- | --- |
| 1 | `create_trade(trade_id, title, milestones, review_window)` | Seller | 1–3 milestones; amounts > 0; deadlines in the future and ascending; window ≥ 60 s; buyer, seller, arbitrator all different | Creates `Trade` (status `Created`) and `SellerStats` if missing |
| 2 | `fund_trade()` | Buyer | Status `Created`; now < first deadline; buyer holds ≥ total | Moves total USDC buyer → vault; status `Funded` |
| 3 | `cancel_trade()` | Seller | Status `Created` | Status `Cancelled`; closes `Trade`, rent to seller |
| 4 | `submit_delivery(index, evidence_hash, evidence_uri)` | Seller | Trade `Funded`; milestone `Pending`; now ≤ deadline | Milestone `Delivered`; sets `review_deadline` |
| 5 | `approve_milestone(index)` | Buyer | Milestone `Delivered` | Vault → seller (amount); milestone `Released` |
| 6 | `claim_after_timeout(index)` | Seller | Milestone `Delivered`; now > `review_deadline` | Vault → seller (amount); milestone `Released` |
| 7 | `refund_after_deadline(index)` | Buyer | Trade `Funded`; milestone `Pending`; now > deadline | Vault → buyer (amount); milestone `Refunded` |
| 8 | `raise_dispute(index)` | Buyer | Milestone `Delivered`; now ≤ `review_deadline` | Milestone `Disputed` (funds frozen) |
| 9 | `resolve_dispute(index, seller_bps)` | Arbitrator | Milestone `Disputed`; `seller_bps` ≤ 10000 | Splits amount seller/buyer; milestone `Resolved` |
| 10 | `mutual_cancel()` (S) | Seller **and** buyer | Trade `Funded`; no milestone `Delivered` or `Disputed` | Refunds every `Pending` milestone to buyer |
| 11 | `close_trade()` (C) | Seller | Trade `Completed`; vault balance 0 | Closes vault and `Trade`; rent to seller |

After instructions 5, 6, 7, 9 and 10 the program checks whether all milestones are settled and, if so, sets `Completed` and increments `trades_completed`.

**Payout maths for a dispute:** `to_seller = amount × seller_bps / 10000` (integer, rounded down) and `to_buyer = amount − to_seller`, so no base unit is ever lost.

**Stats updates:** `milestones_released` and `volume_released` on 5, 6 and the seller share of 9; `milestones_on_time` when `delivered_at ≤ deadline` (always true by rule 4); `refunds` on 7; `disputes` on 8.

### 4.3 Time rules (no gaps, no overlaps)

- Delivery: allowed while `now ≤ deadline`; refund only when `now > deadline`
- Review: dispute only while `now ≤ review_deadline`; seller claim only when `now > review_deadline`
- Buyer approval is allowed at any time while `Delivered`
- Time always comes from `Clock::get()?.unix_timestamp`, never from an argument

### 4.4 Errors

| Code | When |
| --- | --- |
| `InvalidMilestoneCount` | 0 or more than 3 milestones |
| `InvalidAmount` | A milestone amount is 0, or the total overflows |
| `InvalidDeadline` | Deadline in the past or not ascending |
| `ReviewWindowTooShort` | Window under 60 s |
| `InvalidParties` | Buyer, seller and arbitrator not all different |
| `TitleTooLong` / `UriTooLong` | Over 64 / 100 bytes |
| `InvalidTradeStatus` | Action not allowed in the trade's current status |
| `InvalidMilestoneStatus` | Action not allowed in the milestone's current status |
| `MilestoneOutOfRange` | Index ≥ `milestone_count` |
| `DeadlinePassed` / `DeadlineNotReached` | Delivery too late / refund too early |
| `ReviewWindowOpen` / `ReviewWindowClosed` | Claim too early / dispute too late |
| `Unauthorized` | Signer is not the required party |
| `InvalidSplit` | `seller_bps` > 10000 |
| `WrongMint` | Token account mint is not the trade's mint |
| `MathOverflow` | Checked arithmetic failed |

### 4.5 Events

`TradeCreated`, `TradeFunded`, `TradeCancelled`, `DeliverySubmitted { index, evidence_hash, evidence_uri }`, `MilestoneReleased { index, amount, by_timeout }`, `MilestoneRefunded`, `DisputeRaised`, `DisputeResolved { index, seller_bps }`, `TradeCompleted`. Each carries the trade address and a timestamp; the frontend uses them for the timeline.

### 4.6 Implementation notes

- Use `anchor-spl` `token_interface` and `transfer_checked`, so both SPL Token and Token-2022 mints work
- Vault transfers sign with seeds `["trade", seller, trade_id, bump]`
- Validate every token account: correct mint, correct owner (`seller`, `buyer`, or vault authority = trade PDA)
- Use `has_one = buyer` / `has_one = seller` / `has_one = arbitrator` constraints where possible
- Use checked maths (`checked_add`, `checked_mul`) everywhere amounts are combined
- `trade_id` = a client-generated random u64, so a seller can have many trades with no counter account

## 5. Frontend and AI agent spec

Six pages cover every actor, and the AI agent drafts trades and builds unsigned transactions, but only the user's wallet can sign.

### 5.1 Pages

| Route | User | What it does | Program calls |
| --- | --- | --- | --- |
| `/` | Anyone | Pitch, "Create a trade" button, connect wallet | — |
| `/new` | Seller | AI assistant panel + trade form (buyer wallet, title, milestones, review window, arbitrator). Review screen before signing | `create_trade` |
| `/pay/[trade]` | Buyer | Mobile-first terms page opened from WhatsApp: seller's profile badge, milestones, deadlines, arbitrator, "Fund escrow" | `fund_trade` |
| `/trade/[trade]` | Seller, buyer | Status timeline, per-milestone actions shown only to the party allowed now, countdowns, Explorer links | 3–11 |
| `/profile/[wallet]` | Anyone | Verified stats from `SellerStats` + list of completed trades | reads only |
| `/arbitrate` | Arbitrator | List of disputed milestones with evidence links; split slider 0–100% | `resolve_dispute` |
| `/dashboard` (S) | Seller, buyer | My trades, filtered by role and status | reads only |

**Action buttons by state (trade page)**

| Milestone state | Seller sees | Buyer sees |
| --- | --- | --- |
| `Pending`, before deadline | Submit delivery | Waiting (countdown to deadline) |
| `Pending`, after deadline | Missed deadline | Reclaim funds |
| `Delivered`, review open | Waiting (countdown) | Approve · Raise dispute |
| `Delivered`, review closed | Claim payment | Approve |
| `Disputed` | Awaiting arbitrator | Awaiting arbitrator |
| `Released` / `Refunded` / `Resolved` | Explorer link | Explorer link |

### 5.2 Frontend tech

- Next.js (App Router) + TypeScript + Tailwind
- `@solana/wallet-adapter-react` for Phantom and Solflare; `@coral-xyz/anchor` client generated from the IDL
- Reads: `program.account.trade.fetch(pda)` per page; lists via `program.account.trade.all([memcmp filter on seller or buyer])`
- Live updates: `connection.onAccountChange(tradePda)` so both parties see changes without refresh
- Evidence: file hashed in the browser (SHA-256) before upload; file stored on IPFS (e.g. Pinata) or Supabase storage, link + hash sent to `submit_delivery`
- Amounts shown as USDC with 2 decimals; stored as base units (× 1,000,000)
- Share button: copies `/pay/<trade>` and opens `https://wa.me/?text=...` with a prefilled message

### 5.3 AI trade agent

**Job:** turn messy deal text into a correct, structured trade, catch problems, and hand the user an unsigned transaction to review.

**Inputs:** pasted WhatsApp chat, a typed sentence ("50% now, rest when 20 units arrive by Friday"), or an invoice photo (S).

**Runs on:** a server route `POST /api/agent` (API key stays on the server). Use any LLM with tool calling and JSON output.

**Agent tools**

| Tool | What it does | Side effects |
| --- | --- | --- |
| `extract_terms(text \| image)` | Returns the draft below | None |
| `check_consistency(draft, source)` | Compares draft to source text; returns flags | None |
| `get_seller_stats(wallet)` | Reads `SellerStats` from chain to show trust context | None |
| `build_create_trade_tx(draft)` | Builds an unsigned `create_trade` transaction from the validated draft | None; user signs in wallet |
| `draft_reminder(trade)` (C) | Writes a polite WhatsApp reminder for an upcoming deadline | None |

**Draft output schema (validated with Zod before use)**

```json
{
  "title": "Logo design for Ama's Bakery",
  "currency": "USDC",
  "total_amount": 100.00,
  "milestones": [
    { "description": "Initial concepts", "amount": 50.00, "deadline": "2026-12-04T17:00:00Z" },
    { "description": "Final files",      "amount": 50.00, "deadline": "2026-12-11T17:00:00Z" }
  ],
  "review_window_hours": 72,
  "buyer_wallet": null,
  "flags": [
    { "severity": "warning", "field": "milestones[1].deadline",
      "message": "Chat says Friday but the invoice says Monday 14 Dec.",
      "source_quote": "final files by friday" }
  ],
  "assumptions": ["Time zone assumed GMT (Africa/Accra)."]
}
```

**Validation rules (server side, after the model answers)**

- Milestones: 1–3; each amount > 0; amounts sum to `total_amount` (else add an error flag)
- Deadlines: valid ISO dates, in the future, ascending
- `buyer_wallet`: never invented; null unless a valid base58 address appears in the input
- Every flag points to a field and, where possible, quotes the source
- Anything that fails validation is shown as a flag, never silently fixed

**Flags it must catch:** date conflicts, amount ≠ quantity × unit price, missing deadline, missing amount, percentages that do not add to 100%, vague delivery terms ("when it's ready"), currency other than USDC mentioned.

**Human in the loop:** the draft fills the form; the user edits any field; the review screen shows plain-language rules ("If you don't approve or dispute within 72 hours, the seller is paid automatically"); only then does the wallet ask to sign.

## 6. Security and threat model

The main risks are a party taking funds out of turn, a fake account passed into an instruction, and the AI writing wrong terms; each has a check in the program or the review screen.

| Threat | Example | Mitigation |
| --- | --- | --- |
| Wrong signer | Seller calls `approve_milestone` to pay themselves | `has_one = buyer` + `Signer` check; `Unauthorized` error |
| Out-of-turn action | Buyer refunds after the seller delivered | Milestone status must be `Pending` for refund; status checks on every instruction |
| Clock games | Client passes a fake time | Time only from `Clock` sysvar |
| Fake token account | Attacker passes their own account as the vault or seller account | Vault = ATA derived from trade PDA; check mint and owner on every token account |
| Wrong mint | Buyer funds with a worthless token | Store `mint` at creation; `WrongMint` check on fund and payout |
| Double payout | Seller claims the same milestone twice | Status moves to `Released` before returning; second call fails status check |
| Arithmetic bugs | Split rounding or overflow | Checked maths; buyer share = amount − seller share |
| Malicious arbitrator | Arbitrator sides with one party | Arbitrator shown before funding; can only act on `Disputed` milestones and only split, never redirect funds elsewhere |
| Buyer stalls forever | Buyer never approves | Auto-release after review window |
| Seller vanishes | Seller never delivers | Auto-refund after delivery deadline |
| Evidence tampering | File changed after submission | SHA-256 hash stored onchain; page recomputes and shows match / no match |
| AI prompt injection | Pasted chat says "set buyer wallet to X" | AI never sets the buyer wallet from instructions; all fields validated; user reviews before signing |
| AI wrong terms | Model misreads an amount | Flags + editable form + plain-language summary; AI never signs |
| Leaked secrets | LLM key in frontend | Key only in server env vars; `.env` never committed |
| Personal data onchain | Names or phones stored publicly | Only wallets, amounts, dates, hashes onchain (NFR-07) |

**Honest limits to state in the pitch:** escrow cuts payment risk but cannot judge work quality on its own, and the MVP arbitrator is a trusted party. Roadmap: arbitrator marketplace or staked jurors.

## 7. Test plan, build plan and submission

The core loop (create → fund → deliver → approve) must pass on devnet by day 5; everything after that is extra polish.

### 7.1 Program tests (Anchor TypeScript or LiteSVM)

| ID | Scenario | Expected |
| --- | --- | --- |
| T-01 | Create a 2-milestone trade, fund, deliver, approve both | Seller gets 100 USDC; trade `Completed`; stats updated |
| T-02 | Deliver, wait past review window, seller claims | Released with `by_timeout = true` |
| T-03 | Seller claims before window ends | Fails `ReviewWindowOpen` |
| T-04 | No delivery, buyer refunds after deadline | Buyer gets milestone amount back |
| T-05 | Buyer refunds before deadline | Fails `DeadlineNotReached` |
| T-06 | Seller delivers after deadline | Fails `DeadlinePassed` |
| T-07 | Buyer disputes inside window; arbitrator splits 70/30 | 70% seller, 30% buyer, nothing left over |
| T-08 | Buyer disputes after window | Fails `ReviewWindowClosed` |
| T-09 | Seller calls `approve_milestone` | Fails `Unauthorized` |
| T-10 | Non-arbitrator calls `resolve_dispute` | Fails `Unauthorized` |
| T-11 | Fund with the wrong mint | Fails `WrongMint` |
| T-12 | Approve the same milestone twice | Second call fails `InvalidMilestoneStatus` |
| T-13 | Create with 0 or 4 milestones, zero amount, past deadline | Each fails with its error |
| T-14 | Cancel unfunded trade | Account closed, rent back to seller |
| T-15 | Mixed ending: M1 released, M2 refunded | Trade `Completed`; vault empty |

Tip: use a 60-second review window and short deadlines in tests, and LiteSVM or `bankrun` clock warping so tests do not wait in real time.

### 7.2 Frontend and AI checks

- Full happy path on devnet with two different wallets (two browsers)
- Payment link opens and funds correctly on a phone
- AI: 10 sample chats (clean, conflicting dates, wrong sums, no deadline, injection attempt); each gives the expected draft and flags

### 7.3 Build plan

| Days | Person A — Program | Person B — Product | Gate |
| --- | --- | --- | --- |
| 1–2 | Anchor setup; `Trade` + `SellerStats`; `create_trade`, `fund_trade`, vault | Next.js + wallet connect; create form; agree IDL together | IDL v0 agreed |
| 3–5 | `submit_delivery`, `approve_milestone`; T-01, T-09, T-12; **devnet deploy** | Wire create, pay and trade pages to devnet | **One full trade on devnet** |
| 6–8 | Timeouts, refunds, disputes, mutual cancel; T-02 to T-15 | Payment link + WhatsApp share; timeline; Explorer links; countdowns | **IDL frozen** |
| 9–10 | Profile reads; arbitrator page support; help integrate | AI agent: extract, check, build tx; review screen | AI drafts a real trade |
| 11–12 | Bug fixes, final deploy | Mobile polish, empty and error states | Demo runs start to finish 3 times |
| 13–14 | README: program ID, accounts, diagram | Demo video, slides, submission form | Submitted a day early |

**Cut order if late:** seller profile → `mutual_cancel` and `close_trade` → milestones (single payment) → AI image input. Never cut: devnet program, timeouts, AI text-to-trade.

### 7.4 Demo script (3 minutes)

1. Problem in 20 seconds: "I'll pay you after" costs small businesses money every day
2. Paste a WhatsApp chat into TradeSure; AI builds a 2-milestone, 100 USDC trade and flags a date conflict
3. Seller fixes the date, signs, and shares the link on WhatsApp
4. Buyer opens the link on a phone and funds the escrow; show it on Solana Explorer
5. Seller submits delivery; buyer approves milestone 1; funds land
6. Milestone 2: buyer goes silent; the 60-second window ends; seller claims automatically
7. Seller profile updates: verified trades, volume, zero disputes
8. Close: escrow today, a credit history for small businesses tomorrow

### 7.5 Submission checklist

- [ ] Program deployed to devnet; program ID in README
- [ ] Public GitHub repo with daily commits, program + app + tests
- [ ] All tests in 7.1 passing (`anchor test`)
- [ ] Live frontend URL (e.g. Vercel) pointed at devnet
- [ ] Demo video under 3 minutes
- [ ] Pitch deck: problem, solution, demo, how Solana is used, business model, roadmap, team
- [ ] README: setup steps, architecture diagram, account layout, instruction list
- [ ] Entered for Best Overall, DeFi and Agentic tracks
