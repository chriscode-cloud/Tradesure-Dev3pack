import assert from "node:assert/strict";
import test from "node:test";
import {
  bytesToLabel,
  formatCountdown,
  formatDuration,
  formatUsdc,
  fromLocalInput,
  isZeroBytes,
  labelToBytes,
  parseUsdc,
  shortAddr,
  toHex,
  toLocalInput,
  utf8Length,
} from "../lib/format";

test("USDC parsing and formatting round-trip at 6 decimals", () => {
  assert.equal(parseUsdc("100.5"), 100_500_000n);
  assert.equal(parseUsdc("1,234.000001"), 1_234_000_001n);
  assert.equal(parseUsdc(0.000001), 1n);
  assert.equal(formatUsdc(100_500_000n), "100.50");
  assert.equal(formatUsdc(1_234_000_001n, 6), "1,234.000001");
  assert.equal(formatUsdc(-1n), "-0.00");
  assert.equal(formatUsdc(1_234_000_000n, 0), "1,234");
});

test("USDC parsing rejects malformed and over-precise values", () => {
  for (const value of ["", "abc", "1.1234567", "-1", "1e3", "NaN", " "]) {
    assert.equal(parseUsdc(value), null, value);
  }
});

test("address shortening keeps both ends", () => {
  assert.equal(shortAddr("ABCDEFGHIJK", 3), "ABC…IJK");
  assert.equal(shortAddr("ABCD", 4), "ABCD");
});

test("durations and countdowns use the shortest readable unit", () => {
  assert.equal(formatDuration(0), "0 seconds");
  assert.equal(formatDuration(1), "1 second");
  assert.equal(formatDuration(90), "2 minutes");
  assert.equal(formatDuration(7200), "2 hours");
  assert.equal(formatDuration(172800), "2 days");
  assert.equal(formatCountdown(-5), "now");
  assert.equal(formatCountdown(3661), "1h 1m");
  assert.equal(formatCountdown(65), "1m 05s");
});

test("labels survive utf8-safe padding and trimming", () => {
  assert.equal(utf8Length("aé"), 3);
  const bytes = labelToBytes("  Initial concepts  ");
  assert.equal(bytes.length, 32);
  assert.equal(bytesToLabel(bytes), "Initial concepts");
  assert.ok(labelToBytes("a".repeat(100)).every((b) => b === 97));
  assert.equal(toHex([0, 15, 255]), "000fff");
  assert.equal(isZeroBytes([0, 0, 0]), true);
  assert.equal(isZeroBytes([0, 1]), false);
});

test("datetime-local input converts without shifting the wall clock", () => {
  const date = new Date(2030, 4, 6, 17, 30);
  const value = toLocalInput(date);
  assert.equal(value, "2030-05-06T17:30");
  assert.equal(fromLocalInput(value), Math.floor(date.getTime() / 1000));
  assert.equal(fromLocalInput(""), null);
  assert.equal(fromLocalInput("not-a-date"), null);
});
