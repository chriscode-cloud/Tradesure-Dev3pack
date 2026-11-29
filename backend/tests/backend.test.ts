import assert from "node:assert/strict";
import test from "node:test";
import { Keypair } from "@solana/web3.js";
import { createApp } from "../src/app.js";
import { runDeterministicRiskChecks, runRiskAgent } from "../src/agents/riskAgent.js";
import {
  isValidSolanaAddress,
  prepareCreateTradeTx,
  tradePda,
} from "../src/services/solana.js";
import { env } from "../src/config/env.js";

test("Solana address validation and PDA derivation", () => {
  const seller = Keypair.generate().publicKey;
  assert.equal(isValidSolanaAddress(seller.toBase58()), true);
  assert.equal(isValidSolanaAddress("not-a-valid-wallet"), false);

  const pda = tradePda(seller, 42n);
  assert.equal(isValidSolanaAddress(pda.toBase58()), true);
});

test("Deterministic Risk Agent catches invalid, same-wallet, and vague agreements", () => {
  const w1 = Keypair.generate().publicKey.toBase58();

  const bad = runDeterministicRiskChecks({
    trade_title: "Logo",
    buyer_wallet: w1,
    seller_wallet: w1,
    amount: 0,
    token_mint: "bad-mint",
    delivery_deadline: "2020-01-01T00:00:00Z",
    delivery_requirements: "something good asap",
    acceptance_conditions: "ok",
  });

  const codes = new Set(bad.issues.map((i) => i.code));
  assert.equal(codes.has("SAME_PARTY_WALLET"), true);
  assert.equal(codes.has("INVALID_AMOUNT"), true);
  assert.equal(codes.has("INVALID_TOKEN_MINT"), true);
  assert.equal(codes.has("PAST_DEADLINE"), true);
  assert.equal(codes.has("VAGUE_ACCEPTANCE_CONDITIONS"), true);
  assert.ok(bad.score >= 60);

  const w2 = Keypair.generate().publicKey.toBase58();
  const good = runDeterministicRiskChecks({
    trade_title: "SaaS Landing Page Design",
    buyer_wallet: w1,
    seller_wallet: w2,
    amount: 500,
    token_mint: env.USDC_MINT,
    delivery_deadline: new Date(Date.now() + 7 * 86400_000).toISOString(),
    delivery_requirements: "Deliver Figma source file and responsive HTML/CSS bundle via GitHub release.",
    acceptance_conditions: "All 5 responsive sections render cleanly on desktop and mobile viewports.",
  });

  assert.equal(good.issues.length, 0);
  assert.equal(good.score, 0);
});

test("Risk Agent includes non-statistical disclaimer", async () => {
  const w1 = Keypair.generate().publicKey.toBase58();
  const w2 = Keypair.generate().publicKey.toBase58();
  const res = await runRiskAgent({
    trade_title: "Smart Contract Audit",
    buyer_wallet: w1,
    seller_wallet: w2,
    amount: 1200,
    token_mint: env.USDC_MINT,
    delivery_deadline: new Date(Date.now() + 5 * 86400_000).toISOString(),
    delivery_requirements: "Deliver signed PDF audit report covering all 12 instructions.",
    acceptance_conditions: "Report includes severity classification and PoC reproduction steps.",
  });

  assert.equal(res.risk_level, "LOW");
  assert.match(res.disclaimer, /not a statistically verified fraud probability/i);
});

test("Express API endpoints: health, validation, and risk assessment", async () => {
  const app = createApp();
  const server = app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Health endpoint
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as {
      status: string;
      program_id: string;
      integrations: { solana_rpc: boolean; program_deployed: boolean };
    };
    assert.equal(healthJson.status, "ok");
    assert.equal(healthJson.program_id, env.TRADESURE_PROGRAM_ID);

    // 2. Risk endpoint
    const w1 = Keypair.generate().publicKey.toBase58();
    const w2 = Keypair.generate().publicKey.toBase58();
    const riskRes = await fetch(`${baseUrl}/api/agents/risk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        trade_title: "Backend API Delivery",
        buyer_wallet: w1,
        seller_wallet: w2,
        amount: 250,
        token_mint: env.USDC_MINT,
        delivery_deadline: new Date(Date.now() + 86400_000).toISOString(),
        delivery_requirements: "Deliver TypeScript Express API with passing integration tests.",
        acceptance_conditions: "All 9 documented endpoints respond with valid JSON schemas.",
      }),
    });
    assert.equal(riskRes.status, 200);
    const riskJson = (await riskRes.json()) as {
      assessment: { risk_level: string; risk_score: number };
    };
    assert.equal(riskJson.assessment.risk_level, "LOW");

    // 3. POST /api/trades rejects missing confirmed_by_user
    const unconfirmedRes = await fetch(`${baseUrl}/api/trades`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        buyer_wallet: w1,
        seller_wallet: w2,
        title: "Test Trade",
        description: "Test description",
        amount: 100,
        token_mint: env.USDC_MINT,
        delivery_deadline: new Date(Date.now() + 86400_000).toISOString(),
        delivery_requirements: "Deliver repo link",
        acceptance_conditions: "Tests pass",
      }),
    });
    assert.equal(unconfirmedRes.status, 400);

    // 4. PATCH /api/trades/:id rejects arbitrary status tampering
    const patchRes = await fetch(
      `${baseUrl}/api/trades/00000000-0000-0000-0000-000000000000`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "COMPLETED" }),
      },
    );
    // Either 503 (Supabase not configured in test env) or 400/404, never 200
    assert.notEqual(patchRes.status, 200);
  } finally {
    server.close();
  }
});

test("Payment Agent prepares unsigned create_trade transaction against Devnet", async () => {
  const seller = Keypair.generate().publicKey.toBase58();
  const buyer = Keypair.generate().publicKey.toBase58();

  const prepared = await prepareCreateTradeTx({
    seller,
    buyer,
    mint: env.USDC_MINT,
    tradeId: 123456n,
    title: "Devnet Unsigned Tx Test",
    amountBaseUnits: 10_000_000n,
    deadlineUnix: Math.floor(Date.now() / 1000) + 86400,
  });

  assert.equal(prepared.instruction_name, "create_trade");
  assert.equal(prepared.signer_required, seller);
  assert.ok(prepared.transaction_base64.length > 50);
  assert.equal(isValidSolanaAddress(prepared.trade_pda), true);
  assert.equal(isValidSolanaAddress(prepared.vault_ata), true);
});
