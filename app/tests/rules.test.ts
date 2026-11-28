import assert from "node:assert/strict";
import test from "node:test";
import { Keypair } from "@solana/web3.js";
import { canRequestCancel, milestoneView, reliability, roleOf } from "../lib/rules";
import type { Milestone, MilestoneStatus, Trade, TradeStatus } from "../lib/types";

const seller = Keypair.generate().publicKey;
const buyer = Keypair.generate().publicKey;
const stranger = Keypair.generate().publicKey;

function milestone(status: MilestoneStatus, deadline: number, reviewDeadline = deadline + 3600): Milestone {
  return {
    index: 0,
    label: "Part 1",
    amount: 1_000_000n,
    deadline,
    status,
    deliveredAt: status === "Delivered" || status === "Released" ? deadline - 60 : 0,
    reviewDeadline,
    evidenceHash: new Uint8Array(32),
  };
}

function trade(status: TradeStatus, milestones: Milestone[]): Trade {
  return {
    address: Keypair.generate().publicKey,
    seller,
    buyer,
    mint: Keypair.generate().publicKey,
    tradeId: 1n,
    title: "Logo design",
    totalAmount: 1_000_000n,
    reviewWindow: 3600,
    createdAt: 0,
    fundedAt: status === "Created" ? 0 : 10,
    status,
    milestones,
    cancelRequestedBy: null,
    bump: 255,
  };
}

test("roleOf resolves seller, buyer and viewer", () => {
  const t = trade("Funded", [milestone("Pending", 100)]);
  assert.equal(roleOf(t, seller), "seller");
  assert.equal(roleOf(t, buyer), "buyer");
  assert.equal(roleOf(t, stranger), "viewer");
  assert.equal(roleOf(t, null), "viewer");
});

test("unfunded and settled milestones expose no actions", () => {
  const unfunded = trade("Created", [milestone("Pending", 100)]);
  assert.deepEqual(milestoneView(unfunded, unfunded.milestones[0], "seller", 50).actions, []);
  const settled = trade("Funded", [milestone("Released", 100)]);
  assert.deepEqual(milestoneView(settled, settled.milestones[0], "seller", 50).actions, []);
  assert.match(milestoneView(settled, settled.milestones[0], "buyer", 50).headline, /Paid to the seller/);
});

test("before the deadline only the seller can deliver", () => {
  const t = trade("Funded", [milestone("Pending", 100)]);
  const sellerView = milestoneView(t, t.milestones[0], "seller", 50);
  assert.deepEqual(sellerView.actions, ["deliver"]);
  assert.equal(sellerView.countdownTo, 100);
  assert.deepEqual(milestoneView(t, t.milestones[0], "buyer", 50).actions, []);
});

test("after the deadline only the buyer can refund", () => {
  const t = trade("Funded", [milestone("Pending", 100)]);
  assert.deepEqual(milestoneView(t, t.milestones[0], "seller", 101).actions, []);
  assert.deepEqual(milestoneView(t, t.milestones[0], "buyer", 101).actions, ["refund"]);
});

test("during review only the buyer can approve", () => {
  const t = trade("Funded", [milestone("Delivered", 100, 200)]);
  assert.deepEqual(milestoneView(t, t.milestones[0], "buyer", 150).actions, ["approve"]);
  assert.deepEqual(milestoneView(t, t.milestones[0], "seller", 150).actions, []);
});

test("when review expires the seller claims and the buyer can still approve", () => {
  const t = trade("Funded", [milestone("Delivered", 100, 200)]);
  assert.deepEqual(milestoneView(t, t.milestones[0], "seller", 201).actions, ["claim"]);
  assert.deepEqual(milestoneView(t, t.milestones[0], "buyer", 201).actions, ["approve"]);
});

test("mutual cancellation is only available before any delivery", () => {
  assert.equal(canRequestCancel(trade("Created", [milestone("Pending", 100)])), false);
  assert.equal(canRequestCancel(trade("Funded", [milestone("Pending", 100)])), true);
  assert.equal(canRequestCancel(trade("Funded", [milestone("Delivered", 100)])), false);
  assert.equal(canRequestCancel(trade("Completed", [milestone("Released", 100)])), false);
});

test("reliability is released over released plus refunds", () => {
  assert.equal(reliability({ milestonesReleased: 0, refunds: 0 }), null);
  assert.equal(reliability({ milestonesReleased: 3, refunds: 1 }), 0.75);
});
