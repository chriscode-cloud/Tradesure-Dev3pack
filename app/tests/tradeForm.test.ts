import assert from "node:assert/strict";
import test from "node:test";
import { Keypair } from "@solana/web3.js";
import { toLocalInput } from "../lib/format";
import { draftToForm, emptyForm, flagKey, UNIT_SECONDS, validateForm, type TradeFormState } from "../lib/tradeForm";

const seller = Keypair.generate().publicKey;
const buyer = Keypair.generate().publicKey;
const nowSec = Math.floor(Date.now() / 1000);

function inDays(days: number): string {
  return toLocalInput(new Date(Date.now() + days * 86_400_000));
}

function validForm(): TradeFormState {
  return {
    title: "Logo design",
    buyer: buyer.toBase58(),
    reviewValue: "72",
    reviewUnit: "hours",
    milestones: [{ label: "Concepts", amount: "40", deadline: inDays(2) }],
  };
}

test("a valid form parses into micro-USDC amounts and a review window in seconds", () => {
  const { errors, parsed } = validateForm(validForm(), seller, nowSec);
  assert.deepEqual(errors, {});
  assert.ok(parsed);
  assert.equal(parsed.buyer.toBase58(), buyer.toBase58());
  assert.equal(parsed.reviewWindow, 72 * UNIT_SECONDS.hours);
  assert.equal(parsed.total, 40_000_000n);
  assert.equal(parsed.milestones[0].label, "Concepts");
});

test("missing or invalid buyer is rejected, including the seller's own wallet", () => {
  const missing = validateForm({ ...validForm(), buyer: "" }, seller, nowSec);
  assert.match(missing.errors.buyer, /Ask the buyer/);
  const invalid = validateForm({ ...validForm(), buyer: "not-a-wallet" }, seller, nowSec);
  assert.match(invalid.errors.buyer, /valid Solana address/);
  const same = validateForm({ ...validForm(), buyer: seller.toBase58() }, seller, nowSec);
  assert.match(same.errors.buyer, /different wallet/);
});

test("title, amount and review window limits mirror the program", () => {
  const long = validateForm({ ...validForm(), title: "x".repeat(65) }, seller, nowSec);
  assert.match(long.errors.title, /under 64/);
  const zero = validateForm({ ...validForm(), milestones: [{ label: "Free", amount: "0", deadline: inDays(2) }] }, seller, nowSec);
  assert.match(zero.errors["milestones.0.amount"], /above 0/);
  const overPrecise = validateForm({ ...validForm(), milestones: [{ label: "A", amount: "1.1234567", deadline: inDays(2) }] }, seller, nowSec);
  assert.ok(overPrecise.errors["milestones.0.amount"]);
  const shortReview = validateForm({ ...validForm(), reviewValue: "0" }, seller, nowSec);
  assert.match(shortReview.errors.review, /how long/);
});

test("deadlines must be in the future and strictly ordered", () => {
  const past = validateForm({ ...validForm(), milestones: [{ label: "A", amount: "1", deadline: inDays(-1) }] }, seller, nowSec);
  assert.match(past.errors["milestones.0.deadline"], /future/);
  const backwards = validateForm(
    {
      ...validForm(),
      milestones: [
        { label: "A", amount: "1", deadline: inDays(4) },
        { label: "B", amount: "1", deadline: inDays(2) },
      ],
    },
    seller,
    nowSec,
  );
  assert.match(backwards.errors["milestones.1.deadline"], /after part 1/);
});

test("agent drafts map onto form units without losing milestones", () => {
  const form = draftToForm(
    {
      title: "Two parts",
      currency: "USDC",
      milestones: [
        { description: "First", amount: 10, deadline: new Date(Date.now() + 86_400_000).toISOString() },
        { description: "Second", amount: 20, deadline: null },
      ],
      total_amount: 30,
      review_window_hours: 48,
      buyer_wallet: null,
      flags: [],
      assumptions: [],
    },
    emptyForm(),
  );
  assert.equal(form.title, "Two parts");
  assert.equal(form.reviewValue, "2");
  assert.equal(form.reviewUnit, "days");
  assert.equal(form.milestones.length, 2);
  assert.equal(form.milestones[1].label, "Second");
  assert.equal(form.milestones[1].deadline, "");
});

test("agent flag fields convert bracket indices to form keys", () => {
  assert.equal(flagKey("milestones[1].deadline"), "milestones.1.deadline");
  assert.equal(flagKey("total_amount"), "total_amount");
});
