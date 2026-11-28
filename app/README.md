# TradeSure — web app

Next.js (App Router) + TypeScript + Tailwind v4 frontend for TradeSure. The trade assistant runs in the browser; authentication and sessions run on the server through the API routes in `app/api/auth/`.

## Run it

```bash
cd app
cp .env.example .env           # fill in what you have
npm install
npm run dev                    # http://localhost:3000
```

`.env` is gitignored. Keep all local keys and public config there; `.env.example` is the tracked template. Set `AUTH_SECRET` to a random string of at least 32 characters (`openssl rand -hex 32`) before deploying.

Do not run `npm run build` while `npm run dev` is running: the production build rewrites `.next/` and the live dev server then serves a 404 for its stylesheet, so the app looks unstyled. If that happens, stop the dev server, delete `.next/`, and run `npm run dev` again.

## Sign-In with Solana (backend-owned)

The browser never decides that a user is signed in. It only signs a message the server wrote:

| Route | What it does |
| --- | --- |
| `POST /api/auth/challenge` | Validates the wallet address, writes a domain/URI/nonce/expiry message, and stores the one-time challenge server-side. |
| `POST /api/auth/verify` | Consumes the challenge, checks the exact message and Ed25519 signature against the address, then sets an HTTP-only, SameSite session cookie. |
| `GET /api/auth/session` | Restores the session from that cookie on page load. The frontend trusts this response, not `sessionStorage`. |
| `POST /api/auth/logout` | Revokes the session id and clears the cookie. Called by both the account menu and a wallet-app disconnect. |

Details:

- The app shell, connected navigation and "sign" buttons require a backend-verified session for the currently connected wallet. A connected wallet on its own is not treated as authenticated.
- Challenges expire after 5 minutes and are single-use. Sessions last 7 days and are revoked on sign-out.
- Requests from the app's own origin are accepted automatically, whatever host/port serves it (`localhost`, `127.0.0.1`, a preview URL, etc.). `AUTH_APP_URL` (or `NEXT_PUBLIC_APP_URL`) sets the domain shown in the message. Only a separate frontend origin calling this API must be added to `AUTH_ALLOWED_ORIGINS`.
- Challenges and revocations live in process memory. For multiple server instances, replace the two collections in `lib/auth/server.ts` with a shared store; the signed cookie itself needs no shared state.
- Nothing here replaces on-chain signatures: trade instructions still require the wallet to sign transactions.
- **MetaMask:** the app registers MetaMask Connect Solana with the configured cluster (`components/Providers.tsx`). MetaMask's Solana devnet/testnet support is browser-extension only; on mobile, MetaMask supports Solana mainnet only — use Phantom, Solflare, or another devnet-capable wallet there.


- **Without a deployed program** the landing page, `/new` (assistant + form + review) and the local assistant all work. Anything that signs or reads trades will fail until `NEXT_PUBLIC_PROGRAM_ID` points at the backend team's program — a banner says so.
- **Trade assistant** uses a local rules parser, so pasted text is drafted without an API call or an API key. It flags anything unclear for the user to check.
- **Delivery files** are hashed in the browser; the seller pastes a link to the file.

`idl/tradesure.json` is the shared contract with the program. If the backend team changes it, replace the file and run `npm run typecheck`.

## Routes

| Route | Who | Notes |
| --- | --- | --- |
| `/` | Anyone | Pitch, create button, seller lookup |
| `/new` | Seller | Local assistant + editable form → plain-language review → sign `create_trade` → WhatsApp share |
| `/pay/[trade]` | Buyer | Mobile-first terms page, seller badge, balance check, `fund_trade` |
| `/trade/[trade]` | Seller, buyer | Per-part actions shown only to the party allowed now, chain-clock countdowns, evidence verify, timeline with Explorer links, live via `onAccountChange` |
| `/profile/[wallet]` | Anyone | `UserProfile` + `SellerStats` + trade list; the wallet owner can edit its profile |
| `/dashboard` | Seller, buyer | Selling / buying tabs, status filter |

## Layout

```
app/                  routes, including app/api/auth/* (server-side sign-in)
components/           UI kit, header, providers, per-page components
lib/auth/             server session store + browser API client
lib/config.ts         env, constants, explorer links
lib/program.ts        Anchor client, PDA helpers, decoding, reads (memcmp on seller/buyer, profile/stats PDAs)
lib/actions.ts        one builder per instruction + send/confirm + error explanation
lib/rules.ts          which buttons each party sees (mirrors spec §4.3 / §5.1 table)
lib/timeline.ts       event history from transaction logs
lib/agent/            browser parser, validator and local assistant helpers
idl/tradesure.json    IDL v0 — the contract with the program (see below)
```

## IDL v0 and changes from the build pack

`idl/tradesure.json` was generated by hand with real Anchor discriminators, so the frontend works the moment a program with the same names is deployed. Backend team: please match these names and account lists exactly (or overwrite the file with the generated IDL and tell the frontend team what changed).

Corrections to the spec, and why:

1. **Vault is created in `create_trade`, and `cancel_trade` closes it too.** The spec didn't say who creates the vault; if `cancel_trade` closed only the `Trade` account, the vault's rent (~0.002 SOL) would be stranded. Seller pays both and gets both back.
2. **`mutual_cancel` is split into `request_cancel` + `accept_cancel`.** A single instruction needing both signatures means passing a half-signed transaction between two phones before the blockhash expires (~60–90 s) — unworkable from WhatsApp. `Trade` gains `cancel_requested_by: Pubkey` (default = none). `accept_cancel` must be signed by the *other* party; it refunds every `Pending` part to the buyer.
3. **Each milestone stores a `label: [u8; 32]`.** The AI drafts a description per part ("Initial concepts") but the spec had nowhere to keep it, so the buyer would see "Part 1, Part 2". A fixed-size byte array keeps `Milestone` `Copy`; it adds ~96 bytes (~0.0007 SOL), staying under the 0.01 SOL budget.
4. **Profile uses "delivered %" = released / (released + refunds)** instead of on-time rate. `milestones_on_time` is always equal to `milestones_released`, because delivery after the deadline is impossible (rule 4). Keep the field if you like; the UI doesn't rely on it.
5. **The agent never fills `buyer_wallet`.** If an address appears in the pasted text, it's offered as a one-click suggestion with a "confirm with the buyer" note, and suppressed entirely if the text contains instructions aimed at the assistant.
6. **Review window can be set in minutes** on the form, so the 60-second demo window is possible without a special mode.
7. Two error codes added at the end of the list: `CancelNotRequested` (6017) and `VaultNotEmpty` (6018).
8. Third-party release accounts and instructions have been removed end-to-end. A delivered part is either approved by the buyer or paid automatically when the review window ends; the buyer can reclaim funds if the seller misses a deadline.
9. `upsert_profile(name, bio, avatar)` writes a public `UserProfile` at PDA `["profile", owner]` so the profile screen reads real account data instead of local state. Names are 1–40 bytes, bios up to 160, avatar links up to 120. Errors 6019–6021 validate those limits.

### Account lists the frontend sends (`accountsStrict`)

| Instruction | Accounts |
| --- | --- |
| `upsert_profile(name, bio, avatar)` | owner (signer, mut), profile (init_if_needed at `["profile", owner]`), system_program |
| `create_trade(trade_id u64, title, milestones Vec<{amount u64, deadline i64, label [u8;32]}>, review_window i64)` | seller (signer, mut), buyer, mint, trade (init), vault (init ATA of trade), seller_stats (init_if_needed), token_program, associated_token_program, system_program |
| `fund_trade()` | buyer (signer), trade, mint, buyer_token, vault, token_program |
| `cancel_trade()` | seller (signer), trade, mint, vault, token_program |
| `submit_delivery(index u8, evidence_hash [u8;32], evidence_uri)` | seller (signer), trade |
| `approve_milestone(index)` | buyer (signer), trade, seller_stats, mint, vault, seller_token, token_program |
| `claim_after_timeout(index)` | seller (signer), trade, seller_stats, mint, vault, seller_token, token_program |
| `refund_after_deadline(index)` | buyer (signer), trade, seller_stats, mint, vault, buyer_token, token_program |
| `request_cancel()` | party (signer: seller or buyer), trade |
| `accept_cancel()` | party (signer: the other one), trade, seller_stats, mint, vault, buyer_token, token_program |
| `close_trade()` | seller (signer), trade, mint, vault, token_program |

The frontend prepends an idempotent "create associated token account" instruction for every payout destination, so the program can require that `seller_token` / `buyer_token` already exist instead of using `init_if_needed`.

`Trade` field order matters: `seller` and `buyer` must stay the first two fields (byte offsets 8 and 40) because the dashboard filters on them. `UserProfile` field order matters too: `owner`, `name`, `bio`, `avatar`, `created_at`, `updated_at`, `bump`. The program has been redeployed and the matching IDL published on devnet, so profile saves confirm with the on-chain account layout shown here.

## Deploy the public devnet demo

The app ships as a Next.js standalone server and a multi-stage `Dockerfile`. `NEXT_PUBLIC_*` values are compiled into the browser bundle, so set them **at build time**; `AUTH_SECRET`, `AUTH_APP_URL` and `AUTH_ALLOWED_ORIGINS` are runtime secrets.

```bash
docker build \
  --build-arg NEXT_PUBLIC_APP_URL=https://tradesure.example.com \
  --build-arg NEXT_PUBLIC_RPC_URL=https://api.devnet.solana.com \
  -t tradesure-app .

docker run -p 3000:3000 \
  -e AUTH_SECRET="$(openssl rand -hex 32)" \
  -e AUTH_APP_URL=https://tradesure.example.com \
  tradesure-app
```

Health check: `GET /api/health` returns `{ ok, cluster, program }`. Put the public HTTPS URL behind a TLS-terminating proxy; the container itself serves plain HTTP on port 3000.

Run **one instance**. Sign-in challenges and session revocations are kept in process memory for this MVP; multiple replicas would need a shared Redis/DB store in `lib/auth/server.ts` and `lib/auth/rateLimit.ts`.

CI (`.github/workflows/ci.yml`) runs `npm run typecheck`, `npm test` and `npm run build` for the web app, plus `cargo check` for the Anchor program. The program and IDL are already live on devnet; no redeploy is needed for web-only changes.
