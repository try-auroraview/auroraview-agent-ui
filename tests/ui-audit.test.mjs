import test from "node:test";
import assert from "node:assert/strict";
import {
  AV_UI_STD_VERSION,
  DEFAULT_DEVICE_PROFILES,
  blendOverBackground,
  computeContrastRatio,
  evaluateAcceptanceGates,
  parseCssColor,
  renderAcceptanceReportHtml,
} from "../dist/ui-audit.js";

test("parseCssColor, blendOverBackground, and computeContrastRatio match WCAG 2.2 luminance math", () => {
  const white = parseCssColor("#ffffff");
  const black = parseCssColor("#000000");
  assert.equal(computeContrastRatio(white, black), 21);

  // Dark matte surface (#18181b) with primary text (#f0f0f2) must far exceed 4.5:1
  const darkBg = parseCssColor("#18181b");
  const darkText = parseCssColor("#f0f0f2");
  assert.ok(computeContrastRatio(darkText, darkBg) > 15);

  // Light canvas (#ffffff) with muted text (#4a4945) must exceed 4.5:1
  const lightMuted = parseCssColor("#4a4945");
  assert.ok(computeContrastRatio(lightMuted, white) >= 7);

  // Semi-transparent alpha compositing over dark surface
  const alphaBorder = parseCssColor("rgb(255 255 255 / 50%)");
  const blended = blendOverBackground(alphaBorder, black);
  assert.equal(Math.round(blended.r), 128);
});

test("DEFAULT_DEVICE_PROFILES covers mobile, tablet, desktop, and narrow embedded DCC dock", () => {
  const ids = DEFAULT_DEVICE_PROFILES.map((p) => p.id);
  assert.deepEqual(ids, [
    "mobile-portrait",
    "tablet-split",
    "desktop-standard",
    "dcc-dock-narrow",
  ]);
  const mobile = DEFAULT_DEVICE_PROFILES[0];
  assert.equal(mobile.hasTouch, true);
  assert.ok(mobile.minTouchTargetPx >= 40);
  assert.ok(mobile.hardMinTargetPx >= 24);
});

test("evaluateAcceptanceGates passes clean multi-device runs and blocks overflow/axe/dead-control failures", () => {
  const cleanRun = {
    surfaceId: "gallery",
    profileId: "mobile-portrait",
    profileLabel: "Mobile Portrait",
    theme: "dark",
    viewport: { width: 390, height: 844 },
    browserAudit: {
      metrics: {
        viewportWidth: 390,
        viewportHeight: 844,
        documentScrollWidth: 390,
        horizontalOverflowPx: 0,
        domNodeCount: 420,
        interactiveCount: 28,
        checkedTextContrastCount: 64,
        minContrastObserved: 6.4,
        touchTargetsChecked: 24,
        touchTargetsBelowHardFloor: 0,
        touchTargetsBelowRecommended: 0,
        hasThemeRoot: true,
        themeValue: "dark",
        tokensVerified: 6,
        missingTokens: [],
        overlappingControlPairs: 0,
        clippedControlCount: 0,
        nestedInteractiveCount: 0,
        missingAccessibleNameCount: 0,
      },
      violations: [],
    },
    axeViolations: [],
    interactions: [
      { id: "search", label: "Search samples", modality: "keyboard", passed: true, durationMs: 18, readback: "Filtered to 2" },
    ],
    consoleErrors: [],
    pageErrors: [],
    cls: 0,
    screenshotPath: "mobile-dark.png",
  };

  const passReceipt = evaluateAcceptanceGates([cleanRun], { targetName: "AuroraView Gallery" });
  assert.equal(passReceipt.version, AV_UI_STD_VERSION);
  assert.equal(passReceipt.passed, true);
  assert.equal(passReceipt.score, 100);
  assert.equal(passReceipt.gates.length, 6);

  const html = renderAcceptanceReportHtml(passReceipt);
  assert.match(html, /ALL GATES PASSED/);
  assert.match(html, /AuroraView Gallery/);

  // Introduce horizontal overflow + critical axe violation + failed readback
  const failingRun = {
    ...cleanRun,
    browserAudit: {
      ...cleanRun.browserAudit,
      violations: [
        { gate: "G3", rule: "no-horizontal-overflow", severity: "critical", message: "Overflow 42px" },
      ],
    },
    axeViolations: [{ id: "color-contrast", impact: "serious", help: "Low contrast", nodes: 1, targets: [".bad"] }],
    interactions: [{ id: "slider", label: "Slider drag", modality: "pointer-drag", passed: false, durationMs: 40, error: "Value unchanged" }],
    consoleErrors: ["TypeError: undefined"],
  };
  const failReceipt = evaluateAcceptanceGates([failingRun], { targetName: "Broken App" });
  assert.equal(failReceipt.passed, false);
  assert.equal(failReceipt.gates.find((g) => g.gate === "G2").passed, false);
  assert.equal(failReceipt.gates.find((g) => g.gate === "G3").passed, false);
  assert.equal(failReceipt.gates.find((g) => g.gate === "G4").passed, false);
  assert.equal(failReceipt.gates.find((g) => g.gate === "G6").passed, false);
});
