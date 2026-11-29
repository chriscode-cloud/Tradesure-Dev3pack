import * as anchor from "@anchor-lang/core";
import { BN, Program } from "@anchor-lang/core";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
  AccountLayout,
  createAssociatedTokenAccountInstruction,
  createInitializeMintInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { Address, getTransactionDecoder } from "@solana/kit";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { expect } from "chai";
import { FailedTransactionMetadata, LiteSVM, TransactionMetadata } from "litesvm";
import path from "path";
import rawIdl from "../target/idl/tradesure.json";
import { Tradesure } from "../target/types/tradesure";

const txDecoder = getTransactionDecoder();

function asAddress(pk: PublicKey): Address {
  return pk.toBase58() as Address;
}

function u64le(value: bigint): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(value);
  return buf;
}

function labelBytes(text: string): number[] {
  const buf = Buffer.alloc(32);
  buf.write(text, "utf8");
  return Array.from(buf);
}

describe("tradesure (LiteSVM)", () => {
  const svm = new LiteSVM();
  const programId = new PublicKey(rawIdl.address);
  svm.addProgramFromFile(
    asAddress(programId),
    path.resolve(__dirname, "../target/deploy/tradesure.so")
  );

  // Dummy provider used only for instruction encoding and account decoding
  const dummyWallet: anchor.Wallet = {
    publicKey: PublicKey.default,
    payer: Keypair.generate(),
    signTransaction: async (tx) => tx,
    signAllTransactions: async (txs) => txs,
  };
  const provider = new anchor.AnchorProvider(
    new Connection("http://127.0.0.1:8899", "confirmed"),
    dummyWallet,
    {}
  );
  const program = new Program<Tradesure>(rawIdl as unknown as Tradesure, provider);

  const payer = Keypair.generate();
  const seller = Keypair.generate();
  const buyer = Keypair.generate();
  const outsider = Keypair.generate();
  const mintKeypair = Keypair.generate();
  const mint = mintKeypair.publicKey;

  let buyerAta: PublicKey;
  let sellerAta: PublicKey;
  let outsiderAta: PublicKey;
  let nextTradeId = 1n;

  function sendTx(ixs: TransactionInstruction[], signers: Keypair[]): TransactionMetadata {
    const tx = new Transaction();
    tx.recentBlockhash = svm.latestBlockhash();
    tx.feePayer = signers[0].publicKey;
    tx.add(...ixs);
    tx.sign(...signers);
    const decoded = txDecoder.decode(tx.serialize());
    const res = svm.sendTransaction(decoded);
    if (res instanceof FailedTransactionMetadata) {
      throw new Error(res.toString());
    }
    return res;
  }

  function expectTxFail(ixs: TransactionInstruction[], signers: Keypair[]) {
    const tx = new Transaction();
    tx.recentBlockhash = svm.latestBlockhash();
    tx.feePayer = signers[0].publicKey;
    tx.add(...ixs);
    tx.sign(...signers);
    const decoded = txDecoder.decode(tx.serialize());
    const res = svm.sendTransaction(decoded);
    expect(res instanceof FailedTransactionMetadata, "Expected transaction to fail").to.be.true;
  }

  function fetchAccount<T = any>(name: string, address: PublicKey): T | null {
    const acc = svm.getAccount(asAddress(address));
    if (!acc) return null;
    return program.coder.accounts.decode(name, Buffer.from(acc.data)) as T;
  }

  function tokenBalance(ata: PublicKey): bigint {
    const acc = svm.getAccount(asAddress(ata));
    if (!acc) return 0n;
    const decoded = AccountLayout.decode(Buffer.from(acc.data));
    return decoded.amount;
  }

  function deriveTradePda(sellerKey: PublicKey, tradeId: bigint): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("trade"), sellerKey.toBuffer(), u64le(tradeId)],
      programId
    )[0];
  }

  function deriveStatsPda(sellerKey: PublicKey): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("stats"), sellerKey.toBuffer()],
      programId
    )[0];
  }

  function deriveProfilePda(ownerKey: PublicKey): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("profile"), ownerKey.toBuffer()],
      programId
    )[0];
  }

  function nowSec(): number {
    return Number(svm.getClock().unixTimestamp);
  }

  function advanceTime(seconds: number) {
    const clock = svm.getClock();
    clock.unixTimestamp = clock.unixTimestamp + BigInt(seconds);
    svm.setClock(clock);
  }

  before(() => {
    for (const kp of [payer, seller, buyer, outsider]) {
      svm.airdrop(asAddress(kp.publicKey), 10_000_000_000n);
    }

    // Set a realistic non-zero unix timestamp in LiteSVM clock
    const clock = svm.getClock();
    if (clock.unixTimestamp < 1_700_000_000n) {
      clock.unixTimestamp = 1_700_000_000n;
      svm.setClock(clock);
    }

    const rentLamports = Number(svm.minimumBalanceForRentExemption(BigInt(MINT_SIZE)));
    buyerAta = getAssociatedTokenAddressSync(mint, buyer.publicKey, false, TOKEN_PROGRAM_ID);
    sellerAta = getAssociatedTokenAddressSync(mint, seller.publicKey, false, TOKEN_PROGRAM_ID);
    outsiderAta = getAssociatedTokenAddressSync(mint, outsider.publicKey, false, TOKEN_PROGRAM_ID);

    sendTx(
      [
        SystemProgram.createAccount({
          fromPubkey: payer.publicKey,
          newAccountPubkey: mint,
          space: MINT_SIZE,
          lamports: rentLamports,
          programId: TOKEN_PROGRAM_ID,
        }),
        createInitializeMintInstruction(mint, 6, payer.publicKey, null, TOKEN_PROGRAM_ID),
        createAssociatedTokenAccountInstruction(payer.publicKey, buyerAta, buyer.publicKey, mint),
        createAssociatedTokenAccountInstruction(payer.publicKey, sellerAta, seller.publicKey, mint),
        createAssociatedTokenAccountInstruction(payer.publicKey, outsiderAta, outsider.publicKey, mint),
        createMintToInstruction(mint, buyerAta, payer.publicKey, 10_000_000_000n),
      ],
      [payer, mintKeypair]
    );
  });

  it("upserts a user profile", async () => {
    const profilePda = deriveProfilePda(seller.publicKey);
    const ix = await program.methods
      .upsertProfile("Alice", "Verified exporter", "https://example.com/avatar.png")
      .accountsStrict({
        owner: seller.publicKey,
        profile: profilePda,
        systemProgram: SystemProgram.programId,
      })
      .instruction();

    sendTx([ix], [seller]);

    const profile = fetchAccount("userProfile", profilePda);
    expect(profile).to.not.be.null;
    expect(profile.owner.toBase58()).to.equal(seller.publicKey.toBase58());
    expect(profile.name).to.equal("Alice");
    expect(profile.bio).to.equal("Verified exporter");
  });

  it("creates, funds, delivers, approves milestones, and closes trade", async () => {
    const tradeId = nextTradeId++;
    const tradePda = deriveTradePda(seller.publicKey, tradeId);
    const vault = getAssociatedTokenAddressSync(mint, tradePda, true, TOKEN_PROGRAM_ID);
    const sellerStats = deriveStatsPda(seller.publicKey);
    const now = nowSec();

    sendTx(
      [
        await program.methods
          .createTrade(
            new BN(tradeId.toString()),
            "Widget Shipment #1",
            [
              { amount: new BN(1_000_000), deadline: new BN(now + 120), label: labelBytes("Deposit") },
              { amount: new BN(2_000_000), deadline: new BN(now + 240), label: labelBytes("Final Delivery") },
            ],
            new BN(60)
          )
          .accountsStrict({
            seller: seller.publicKey,
            buyer: buyer.publicKey,
            mint,
            trade: tradePda,
            vault,
            sellerStats,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .instruction(),
      ],
      [seller]
    );

    let trade = fetchAccount("trade", tradePda);
    expect(trade.totalAmount.toNumber()).to.equal(3_000_000);
    expect(trade.milestoneCount).to.equal(2);
    expect(trade.status).to.deep.equal({ created: {} });

    // Fund trade
    sendTx(
      [
        await program.methods
          .fundTrade()
          .accountsStrict({
            buyer: buyer.publicKey,
            trade: tradePda,
            mint,
            buyerToken: buyerAta,
            vault,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [buyer]
    );

    expect(tokenBalance(vault)).to.equal(3_000_000n);

    // Deliver & approve milestone 0
    const evidenceHash = Array(32).fill(7);
    sendTx(
      [
        await program.methods
          .submitDelivery(0, evidenceHash, "ipfs://QmHash1")
          .accountsStrict({ seller: seller.publicKey, trade: tradePda })
          .instruction(),
      ],
      [seller]
    );

    const sellerBefore = tokenBalance(sellerAta);
    sendTx(
      [
        await program.methods
          .approveMilestone(0)
          .accountsStrict({
            buyer: buyer.publicKey,
            trade: tradePda,
            sellerStats,
            mint,
            vault,
            sellerToken: sellerAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [buyer]
    );
    expect(tokenBalance(sellerAta) - sellerBefore).to.equal(1_000_000n);

    // Deliver & approve milestone 1
    sendTx(
      [
        await program.methods
          .submitDelivery(1, evidenceHash, "ipfs://QmHash2")
          .accountsStrict({ seller: seller.publicKey, trade: tradePda })
          .instruction(),
      ],
      [seller]
    );

    sendTx(
      [
        await program.methods
          .approveMilestone(1)
          .accountsStrict({
            buyer: buyer.publicKey,
            trade: tradePda,
            sellerStats,
            mint,
            vault,
            sellerToken: sellerAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [buyer]
    );

    trade = fetchAccount("trade", tradePda);
    expect(trade.status).to.deep.equal({ completed: {} });

    const stats = fetchAccount("sellerStats", sellerStats);
    expect(stats.tradesCompleted).to.equal(1);
    expect(stats.milestonesReleased).to.equal(2);
    expect(stats.volumeReleased.toNumber()).to.equal(3_000_000);

    // Close trade
    sendTx(
      [
        await program.methods
          .closeTrade()
          .accountsStrict({
            seller: seller.publicKey,
            trade: tradePda,
            mint,
            vault,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [seller]
    );

    expect(fetchAccount("trade", tradePda)).to.be.null;
  });

  it("cancels an unfunded trade before funding", async () => {
    const tradeId = nextTradeId++;
    const tradePda = deriveTradePda(seller.publicKey, tradeId);
    const vault = getAssociatedTokenAddressSync(mint, tradePda, true, TOKEN_PROGRAM_ID);
    const sellerStats = deriveStatsPda(seller.publicKey);
    const now = nowSec();

    sendTx(
      [
        await program.methods
          .createTrade(
            new BN(tradeId.toString()),
            "Cancel Test",
            [{ amount: new BN(500_000), deadline: new BN(now + 120), label: labelBytes("Single") }],
            new BN(60)
          )
          .accountsStrict({
            seller: seller.publicKey,
            buyer: buyer.publicKey,
            mint,
            trade: tradePda,
            vault,
            sellerStats,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .instruction(),
      ],
      [seller]
    );

    sendTx(
      [
        await program.methods
          .cancelTrade()
          .accountsStrict({
            seller: seller.publicKey,
            trade: tradePda,
            mint,
            vault,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [seller]
    );

    expect(fetchAccount("trade", tradePda)).to.be.null;
  });

  it("supports two-step mutual cancellation on a funded trade", async () => {
    const tradeId = nextTradeId++;
    const tradePda = deriveTradePda(seller.publicKey, tradeId);
    const vault = getAssociatedTokenAddressSync(mint, tradePda, true, TOKEN_PROGRAM_ID);
    const sellerStats = deriveStatsPda(seller.publicKey);
    const now = nowSec();

    sendTx(
      [
        await program.methods
          .createTrade(
            new BN(tradeId.toString()),
            "Mutual Cancel",
            [{ amount: new BN(750_000), deadline: new BN(now + 120), label: labelBytes("Phase 1") }],
            new BN(60)
          )
          .accountsStrict({
            seller: seller.publicKey,
            buyer: buyer.publicKey,
            mint,
            trade: tradePda,
            vault,
            sellerStats,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .instruction(),
      ],
      [seller]
    );

    sendTx(
      [
        await program.methods
          .fundTrade()
          .accountsStrict({
            buyer: buyer.publicKey,
            trade: tradePda,
            mint,
            buyerToken: buyerAta,
            vault,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [buyer]
    );

    const buyerBefore = tokenBalance(buyerAta);

    sendTx(
      [
        await program.methods
          .requestCancel()
          .accountsStrict({ party: buyer.publicKey, trade: tradePda })
          .instruction(),
      ],
      [buyer]
    );

    // Same party cannot accept own cancel request
    expectTxFail(
      [
        await program.methods
          .acceptCancel()
          .accountsStrict({
            party: buyer.publicKey,
            trade: tradePda,
            sellerStats,
            mint,
            vault,
            buyerToken: buyerAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [buyer]
    );

    sendTx(
      [
        await program.methods
          .acceptCancel()
          .accountsStrict({
            party: seller.publicKey,
            trade: tradePda,
            sellerStats,
            mint,
            vault,
            buyerToken: buyerAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [seller]
    );

    expect(tokenBalance(buyerAta) - buyerBefore).to.equal(750_000n);
    const trade = fetchAccount("trade", tradePda);
    expect(trade.status).to.deep.equal({ cancelled: {} });
  });

  it("supports claim_after_timeout and refund_after_deadline with clock progression", async () => {
    const tradeId = nextTradeId++;
    const tradePda = deriveTradePda(seller.publicKey, tradeId);
    const vault = getAssociatedTokenAddressSync(mint, tradePda, true, TOKEN_PROGRAM_ID);
    const sellerStats = deriveStatsPda(seller.publicKey);
    const now = nowSec();

    sendTx(
      [
        await program.methods
          .createTrade(
            new BN(tradeId.toString()),
            "Timeout & Refund",
            [
              { amount: new BN(400_000), deadline: new BN(now + 100), label: labelBytes("M0") },
              { amount: new BN(600_000), deadline: new BN(now + 200), label: labelBytes("M1") },
            ],
            new BN(60)
          )
          .accountsStrict({
            seller: seller.publicKey,
            buyer: buyer.publicKey,
            mint,
            trade: tradePda,
            vault,
            sellerStats,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .instruction(),
      ],
      [seller]
    );

    sendTx(
      [
        await program.methods
          .fundTrade()
          .accountsStrict({
            buyer: buyer.publicKey,
            trade: tradePda,
            mint,
            buyerToken: buyerAta,
            vault,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [buyer]
    );

    // Deliver M0
    sendTx(
      [
        await program.methods
          .submitDelivery(0, Array(32).fill(9), "https://example.com/m0")
          .accountsStrict({ seller: seller.publicKey, trade: tradePda })
          .instruction(),
      ],
      [seller]
    );

    // Cannot claim while review window is still open
    expectTxFail(
      [
        await program.methods
          .claimAfterTimeout(0)
          .accountsStrict({
            seller: seller.publicKey,
            trade: tradePda,
            sellerStats,
            mint,
            vault,
            sellerToken: sellerAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [seller]
    );

    // Warp past review window (60s)
    advanceTime(70);
    const sellerBefore = tokenBalance(sellerAta);
    sendTx(
      [
        await program.methods
          .claimAfterTimeout(0)
          .accountsStrict({
            seller: seller.publicKey,
            trade: tradePda,
            sellerStats,
            mint,
            vault,
            sellerToken: sellerAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [seller]
    );
    expect(tokenBalance(sellerAta) - sellerBefore).to.equal(400_000n);

    // Cannot refund M1 before its deadline
    expectTxFail(
      [
        await program.methods
          .refundAfterDeadline(1)
          .accountsStrict({
            buyer: buyer.publicKey,
            trade: tradePda,
            sellerStats,
            mint,
            vault,
            buyerToken: buyerAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [buyer]
    );

    // Warp past M1 deadline (total +210s from start)
    advanceTime(150);
    const buyerBefore = tokenBalance(buyerAta);
    sendTx(
      [
        await program.methods
          .refundAfterDeadline(1)
          .accountsStrict({
            buyer: buyer.publicKey,
            trade: tradePda,
            sellerStats,
            mint,
            vault,
            buyerToken: buyerAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [buyer]
    );
    expect(tokenBalance(buyerAta) - buyerBefore).to.equal(600_000n);

    const trade = fetchAccount("trade", tradePda);
    expect(trade.status).to.deep.equal({ completed: {} });
  });

  it("enforces all security constraints (same party, zero amount, past deadline, unauthorized signers, duplicate release)", async () => {
    const now = nowSec();
    const sellerStats = deriveStatsPda(seller.publicKey);

    // 1. Same party
    const id1 = nextTradeId++;
    const pda1 = deriveTradePda(seller.publicKey, id1);
    const vault1 = getAssociatedTokenAddressSync(mint, pda1, true, TOKEN_PROGRAM_ID);
    expectTxFail(
      [
        await program.methods
          .createTrade(
            new BN(id1.toString()),
            "Self",
            [{ amount: new BN(100), deadline: new BN(now + 120), label: labelBytes("M1") }],
            new BN(60)
          )
          .accountsStrict({
            seller: seller.publicKey,
            buyer: seller.publicKey,
            mint,
            trade: pda1,
            vault: vault1,
            sellerStats,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .instruction(),
      ],
      [seller]
    );

    // 2. Zero amount
    const id2 = nextTradeId++;
    const pda2 = deriveTradePda(seller.publicKey, id2);
    const vault2 = getAssociatedTokenAddressSync(mint, pda2, true, TOKEN_PROGRAM_ID);
    expectTxFail(
      [
        await program.methods
          .createTrade(
            new BN(id2.toString()),
            "Zero",
            [{ amount: new BN(0), deadline: new BN(now + 120), label: labelBytes("M1") }],
            new BN(60)
          )
          .accountsStrict({
            seller: seller.publicKey,
            buyer: buyer.publicKey,
            mint,
            trade: pda2,
            vault: vault2,
            sellerStats,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .instruction(),
      ],
      [seller]
    );

    // 3. Past deadline
    const id3 = nextTradeId++;
    const pda3 = deriveTradePda(seller.publicKey, id3);
    const vault3 = getAssociatedTokenAddressSync(mint, pda3, true, TOKEN_PROGRAM_ID);
    expectTxFail(
      [
        await program.methods
          .createTrade(
            new BN(id3.toString()),
            "Past",
            [{ amount: new BN(100), deadline: new BN(now - 60), label: labelBytes("M1") }],
            new BN(60)
          )
          .accountsStrict({
            seller: seller.publicKey,
            buyer: buyer.publicKey,
            mint,
            trade: pda3,
            vault: vault3,
            sellerStats,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .instruction(),
      ],
      [seller]
    );

    // 4. Create valid trade & verify unauthorized access + duplicate release
    const id4 = nextTradeId++;
    const pda4 = deriveTradePda(seller.publicKey, id4);
    const vault4 = getAssociatedTokenAddressSync(mint, pda4, true, TOKEN_PROGRAM_ID);
    sendTx(
      [
        await program.methods
          .createTrade(
            new BN(id4.toString()),
            "Security Check",
            [{ amount: new BN(500_000), deadline: new BN(now + 180), label: labelBytes("M1") }],
            new BN(60)
          )
          .accountsStrict({
            seller: seller.publicKey,
            buyer: buyer.publicKey,
            mint,
            trade: pda4,
            vault: vault4,
            sellerStats,
            tokenProgram: TOKEN_PROGRAM_ID,
            associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .instruction(),
      ],
      [seller]
    );

    // Outsider cannot fund
    expectTxFail(
      [
        await program.methods
          .fundTrade()
          .accountsStrict({
            buyer: outsider.publicKey,
            trade: pda4,
            mint,
            buyerToken: outsiderAta,
            vault: vault4,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [outsider]
    );

    // Fund properly
    sendTx(
      [
        await program.methods
          .fundTrade()
          .accountsStrict({
            buyer: buyer.publicKey,
            trade: pda4,
            mint,
            buyerToken: buyerAta,
            vault: vault4,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [buyer]
    );

    // Seller cannot cancel after funding
    expectTxFail(
      [
        await program.methods
          .cancelTrade()
          .accountsStrict({
            seller: seller.publicKey,
            trade: pda4,
            mint,
            vault: vault4,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [seller]
    );

    // Buyer cannot submit delivery
    expectTxFail(
      [
        await program.methods
          .submitDelivery(0, Array(32).fill(1), "https://example.com")
          .accountsStrict({ seller: buyer.publicKey, trade: pda4 })
          .instruction(),
      ],
      [buyer]
    );

    // Seller delivers
    sendTx(
      [
        await program.methods
          .submitDelivery(0, Array(32).fill(1), "https://example.com")
          .accountsStrict({ seller: seller.publicKey, trade: pda4 })
          .instruction(),
      ],
      [seller]
    );

    // Seller cannot approve milestone
    expectTxFail(
      [
        await program.methods
          .approveMilestone(0)
          .accountsStrict({
            buyer: seller.publicKey,
            trade: pda4,
            sellerStats,
            mint,
            vault: vault4,
            sellerToken: sellerAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [seller]
    );

    // Buyer approves
    sendTx(
      [
        await program.methods
          .approveMilestone(0)
          .accountsStrict({
            buyer: buyer.publicKey,
            trade: pda4,
            sellerStats,
            mint,
            vault: vault4,
            sellerToken: sellerAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [buyer]
    );

    // Duplicate release rejected
    expectTxFail(
      [
        await program.methods
          .approveMilestone(0)
          .accountsStrict({
            buyer: buyer.publicKey,
            trade: pda4,
            sellerStats,
            mint,
            vault: vault4,
            sellerToken: sellerAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      [buyer]
    );
  });
});
