import assert from "node:assert/strict";
import test from "node:test";
import {
  formatBytes,
  formatCompactNumber,
  formatCurrency,
  formatDuration,
  formatPercent,
  formatTokens,
} from "../dist/format.js";

test("formatCompactNumber and formatTokens handle ranges and non-finite inputs", () => {
  assert.equal(formatCompactNumber(0), "0");
  assert.equal(formatCompactNumber(950), "950");
  assert.equal(formatCompactNumber(1200), "1.2K");
  assert.equal(formatCompactNumber(125_400), "125K");
  assert.equal(formatCompactNumber(3_400_000), "3.4M");
  assert.equal(formatCompactNumber(1_100_000_000), "1.1B");
  assert.equal(formatCompactNumber(-2500), "-2.5K");
  assert.equal(formatCompactNumber(Number.NaN), "0");
  assert.equal(formatCompactNumber(Number.POSITIVE_INFINITY), "0");
  assert.equal(formatTokens(42_000), "42K");
});

test("formatDuration formats milliseconds through days", () => {
  assert.equal(formatDuration(0), "0ms");
  assert.equal(formatDuration(-50), "0ms");
  assert.equal(formatDuration(420), "420ms");
  assert.equal(formatDuration(12_000), "12s");
  assert.equal(formatDuration(135_000), "2m 15s");
  assert.equal(formatDuration(120_000), "2m");
  assert.equal(formatDuration(3_840_000), "1h 04m");
  assert.equal(formatDuration(183_600_000), "2d 3h");
});

test("formatCurrency and formatPercent produce deterministic readouts", () => {
  assert.equal(formatCurrency(0), "$0.00");
  assert.equal(formatCurrency(0.0042), "$0.0042");
  assert.equal(formatCurrency(12.5), "$12.50");
  assert.equal(formatCurrency(2400, "CNY"), "¥2.4K");
  assert.equal(formatCurrency(-3.1, "EUR"), "-EUR 3.10");
  assert.equal(formatPercent(0.675, { fromRatio: true }), "68%");
  assert.equal(formatPercent(0.675, { fromRatio: true, digits: 1 }), "67.5%");
  assert.equal(formatPercent(82.3), "82%");
  assert.equal(formatPercent(Number.NaN), "0%");
});

test("formatBytes handles binary units and invalid values", () => {
  assert.equal(formatBytes(Number.NaN), "0 B");
  assert.equal(formatBytes(0), "0 B");
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1536), "1.5 KB");
  assert.equal(formatBytes(1_572_864), "1.50 MB");
  assert.equal(formatBytes(1_073_741_824), "1.00 GB");
});