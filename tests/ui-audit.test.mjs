import test from "node:test";
import assert from "node:assert/strict";
import {
  AV_UI_STD_VERSION,
  DEFAULT_DEVICE_PROFILES,
  HIT_AREA_REFERENCE_PX,
  OPTICAL_ICON_SIZES,
  blendOverBackground,
  computeContrastRatio,
  computeContrastRatioUnrounded,
  evaluateAcceptanceGates,
  evaluateOpticalIconGeometry,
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

  // CSS Color 4 color(srgb ...) emitted by Chromium for color-mix()
  const srgbOpaque = parseCssColor("color(srgb 0.2 0.4 0.8)");
  assert.deepEqual(srgbOpaque, { r: 51, g: 102, b: 204, a: 1 });
  const srgbAlpha = parseCssColor("color(srgb 1 1 1 / 0.5)");
  assert.deepEqual(srgbAlpha, { r: 255, g: 255, b: 255, a: 0.5 });
  const srgbPercent = parseCssColor("color(srgb 0 0 0 / 25%)");
  assert.deepEqual(srgbPercent, { r: 0, g: 0, b: 0, a: 0.25 });
  const srgbClamped = parseCssColor("color(srgb 1.2 -0.1 0.5 / 1)");
  assert.deepEqual(srgbClamped, { r: 255, g: 0, b: 128, a: 1 });
});

test("renderAcceptanceReportHtml sanitizes screenshotDataUrl against attribute injection", () => {
  const baseRun = {
    surfaceId: "gallery",
    profileId: "desktop-standard",
    profileLabel: "Desktop",
    theme: "dark",
    viewport: { width: 1280, height: 800 },
    browserAudit: {
      metrics: {
        viewportWidth: 1280,
        viewportHeight: 800,
        documentScrollWidth: 1280,
        horizontalOverflowPx: 0,
        domNodeCount: 100,
        interactiveCount: 10,
        checkedTextContrastCount: 10,
        minContrastObserved: 7,
        touchTargetsChecked: 10,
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
    interactions: [],
    consoleErrors: [],
    pageErrors: [],
    cls: 0,
  };

  const validDataUrl = "data:image/png;base64,iVBORw0KGgo=";
  const validHtml = renderAcceptanceReportHtml(
    evaluateAcceptanceGates([{ ...baseRun, screenshotDataUrl: validDataUrl }], { targetName: "Valid" }),
  );
  assert.match(validHtml, new RegExp(`<img src="${validDataUrl}"`));

  const xssHtml = renderAcceptanceReportHtml(
    evaluateAcceptanceGates(
      [{ ...baseRun, screenshotDataUrl: 'data:image/png;base64,AAA" onerror="alert(1)' }],
      { targetName: "XSS" },
    ),
  );
  assert.doesNotMatch(xssHtml, /<img\s/i);
  assert.doesNotMatch(xssHtml, /onerror=/i);
  assert.match(xssHtml, /Invalid screenshot/);

  const jsUrlHtml = renderAcceptanceReportHtml(
    evaluateAcceptanceGates(
      [{ ...baseRun, screenshotDataUrl: "javascript:alert(1)" }],
      { targetName: "JS" },
    ),
  );
  assert.doesNotMatch(jsUrlHtml, /<img\s/i);
  assert.doesNotMatch(jsUrlHtml, /javascript:/i);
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

test("computeContrastRatioUnrounded preserves precision below AA boundary", () => {
  const inputBg = parseCssColor("#f1f1f4");
  const legacySubtle = parseCssColor("#6e6e75");
  const matteSubtle = parseCssColor("#67676d");
  assert.ok(computeContrastRatioUnrounded(legacySubtle, inputBg) < 4.5);
  assert.ok(computeContrastRatioUnrounded(matteSubtle, inputBg) >= 4.5);

  // Normal text (4.5:1) rounding-boundary regressions: rounded toFixed(2) hides failure at 4.50.
  const normalFailFg = parseCssColor("#6D6D6D");
  const normalFailBg = parseCssColor("#EFEFEF");
  assert.ok(computeContrastRatioUnrounded(normalFailFg, normalFailBg) < 4.5);
  assert.ok(computeContrastRatio(normalFailFg, normalFailBg) >= 4.5);

  const normalPassFg = parseCssColor("#707070");
  const normalPassBg = parseCssColor("#F4F4F4");
  assert.ok(computeContrastRatioUnrounded(normalPassFg, normalPassBg) >= 4.5);

  // Large text (3.0:1) rounding-boundary regressions: rounded toFixed(2) hides failure at 3.00.
  const largeFailFg = parseCssColor("#959595");
  const largeFailBg = parseCssColor("#FFFFFF");
  assert.ok(computeContrastRatioUnrounded(largeFailFg, largeFailBg) < 3.0);
  assert.ok(computeContrastRatio(largeFailFg, largeFailBg) >= 3.0);

  const largePassFg = parseCssColor("#888888");
  const largePassBg = parseCssColor("#ECECEC");
  assert.ok(computeContrastRatioUnrounded(largePassFg, largePassBg) >= 3.0);
});

test("evaluateOpticalIconGeometry separates 16/20/24px optical icons from hit areas", () => {
  assert.deepEqual([...OPTICAL_ICON_SIZES], [16, 20, 24]);
  assert.deepEqual([...HIT_AREA_REFERENCE_PX.desktop], [24, 32, 40]);
  assert.deepEqual([...HIT_AREA_REFERENCE_PX.touch], [44, 48]);

  const desktopOk = evaluateOpticalIconGeometry({
    iconWidthPx: 16,
    iconHeightPx: 16,
    hitWidthPx: 32,
    hitHeightPx: 32,
  });
  assert.equal(desktopOk.passed, true);
  assert.equal(desktopOk.meetsTouchReference, true);
  assert.deepEqual(desktopOk.issues, []);

  const touchAdvisory = evaluateOpticalIconGeometry({
    iconWidthPx: 20,
    iconHeightPx: 20,
    hitWidthPx: 32,
    hitHeightPx: 32,
    pointerCoarse: true,
  });
  assert.equal(touchAdvisory.passed, true);
  assert.equal(touchAdvisory.meetsTouchReference, false);

  const offGrid = evaluateOpticalIconGeometry({
    iconWidthPx: 13,
    iconHeightPx: 13,
    hitWidthPx: 20,
    hitHeightPx: 20,
    hardMinTargetPx: 24,
  });
  assert.equal(offGrid.passed, false);
  assert.equal(offGrid.matchesOpticalGrid, false);
  assert.equal(offGrid.meetsHardTargetFloor, false);
  assert.equal(offGrid.issues.length, 2);

  const clippedHit = evaluateOpticalIconGeometry({
    iconWidthPx: 24,
    iconHeightPx: 24,
    hitWidthPx: 18,
    hitHeightPx: 18,
  });
  assert.equal(clippedHit.passed, false);
  assert.equal(clippedHit.hitCoversIcon, false);
});
