import test from "node:test";
import assert from "node:assert/strict";
import type { Connection, Transaction } from "@solana/web3.js";
import { phantomSendTransaction, phantomSigner } from "../lib/phantom";

const ADDRESS = "8B3J1ZU6XztAZHYVbBzcdyjmaRWjihZ2cBXwh7G3oxLK";

test("signs through Phantom's injected provider and sends on our connection", async () => {
  let signed = false;
  let sent = false;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      phantom: {
        solana: {
          isPhantom: true,
          publicKey: { toString: () => ADDRESS },
          signTransaction: async <T>(tx: T): Promise<T> => {
            signed = true;
            return {
              ...(tx as object),
              serialize: () => new Uint8Array([1, 2, 3]),
            } as T;
          },
        },
      },
    },
  });
  const connection = {
    sendRawTransaction: async (raw: Uint8Array, options: { preflightCommitment: string }) => {
      sent = raw.length === 3 && options.preflightCommitment === "confirmed";
      return "test-signature";
    },
  } as unknown as Connection;

  assert.equal(await phantomSendTransaction(connection, ADDRESS, {} as Transaction), "test-signature");
  assert.equal(signed, true);
  assert.equal(sent, true);
});

test("never signs with a Phantom account that does not match the connected wallet", async () => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      phantom: {
        solana: {
          isPhantom: true,
          publicKey: { toString: () => "DifferentWallet111111111111111111111111111111" },
          signMessage: async () => ({ signature: new Uint8Array(64) }),
        },
      },
    },
  });
  assert.equal(phantomSigner(ADDRESS), null);
  assert.equal(await phantomSendTransaction({} as Connection, ADDRESS, {} as Transaction), null);
  await assert.rejects(
    phantomSendTransaction({} as Connection, ADDRESS, {} as Transaction, { strict: true }),
    /Switch to that account in Phantom/,
  );
});
