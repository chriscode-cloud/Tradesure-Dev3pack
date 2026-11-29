import test from "node:test";
import assert from "node:assert/strict";
import { explainError } from "../lib/actions";

test("keeps specific detail behind a generic wallet error", () => {
  const err = Object.assign(new Error("Unexpected error"), {
    cause: { logs: ["Program log: Upload the delivery file before submitting"] },
  });
  assert.match(explainError(err), /Upload the delivery file/);
});

test("explains wrong-wallet signature failures", () => {
  assert.match(explainError(new Error("Unknown signer")), /wrong wallet is connected/i);
});
