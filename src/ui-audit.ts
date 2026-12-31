/**
 * AV-UI-STD v1.0 — Automated Multi-Platform UI Consistency, Interaction &
 * Acceptance Audit Engine for @auroraview/agent-ui and consumer apps.
 *
 * Pure browser/Node-compatible utilities for verifying:
 *   G1: Design token & computed WCAG 2.2 AA contrast consistency
 *   G2: WAI-ARIA APG & axe-core accessibility conformance
 *   G3: Multi-viewport responsive geometry & touch-target invariants
 *   G4: Cross-platform input parity & interactive state-readback assertions
 *   G5: Visual baseline & multi-surface screenshot matrix
 *   G6: Runtime stability (zero console/page errors, CLS, latency, DOM budget)
 */

export const AV_UI_STD_VERSION = "1.0.0" as const;

export type AuditSeverity = "critical" | "serious" | "moderate" | "minor";

export interface DeviceAuditProfile {
  id: "mobile-portrait" | "tablet-split" | "desktop-standard" | "dcc-dock-narrow";
  label: string;
  width: number;
  height: number;
  hasTouch: boolean;
  isMobile: boolean;
  pointerCoarse: boolean;
  deviceScaleFactor: number;
  minTouchTargetPx: number;
  hardMinTargetPx: number;
}

export const DEFAULT_DEVICE_PROFILES: readonly DeviceAuditProfile[] = [
  {
    id: "mobile-portrait",
    label: "Mobile Portrait (390×844 · Touch)",
    width: 390,
    height: 844,
    hasTouch: true,
    isMobile: true,
    pointerCoarse: true,
    deviceScaleFactor: 2,
    minTouchTargetPx: 40,
    hardMinTargetPx: 24,
  },
  {
    id: "tablet-split",
    label: "Tablet Split (768×1024 · Touch)",
    width: 768,
    height: 1024,
    hasTouch: true,
    isMobile: false,
    pointerCoarse: true,
    deviceScaleFactor: 2,
    minTouchTargetPx: 32,
    hardMinTargetPx: 24,
  },
  {
    id: "desktop-standard",
    label: "Desktop Standard (1280×800 · Mouse)",
    width: 1280,
    height: 800,
    hasTouch: false,
    isMobile: false,
    pointerCoarse: false,
    deviceScaleFactor: 1,
    minTouchTargetPx: 24,
    hardMinTargetPx: 20,
  },
  {
    id: "dcc-dock-narrow",
    label: "Embedded DCC Dock (380×760 · Fine)",
    width: 380,
    height: 760,
    hasTouch: false,
    isMobile: false,
    pointerCoarse: false,
    deviceScaleFactor: 1,
    minTouchTargetPx: 24,
    hardMinTargetPx: 20,
  },
];

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function parseCssColor(raw: string): RgbaColor | null {
  const input = raw.trim().toLowerCase();
  if (!input || input === "transparent" || input === "none") {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  const hexMatch = input.match(/^#([0-9a-f]{3,8})$/i);
  if (hexMatch) {
    const hex = hexMatch[1];
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0] + hex[0], 16),
        g: parseInt(hex[1] + hex[1], 16),
        b: parseInt(hex[2] + hex[2], 16),
        a: 1,
      };
    }
    if (hex.length === 6 || hex.length === 8) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
        a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
      };
    }
  }

  const rgbMatch = input.match(
    /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/,
  );
  if (rgbMatch) {
    const rawAlpha = rgbMatch[4];
    const alpha =
      rawAlpha === undefined
        ? 1
        : rawAlpha.endsWith("%")
          ? parseFloat(rawAlpha) / 100
          : parseFloat(rawAlpha);
    return {
      r: Number(rgbMatch[1]),
      g: Number(rgbMatch[2]),
      b: Number(rgbMatch[3]),
      a: Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1,
    };
  }

  const srgbMatch = input.match(
    /^color\(\s*srgb\s+([\d.+-]+)\s+([\d.+-]+)\s+([\d.+-]+)(?:\s*\/\s*([\d.+-]+%?))?\s*\)$/,
  );
  if (srgbMatch) {
    const toByte = (v: string) => Math.round(Math.min(1, Math.max(0, Number(v))) * 255);
    const rawAlpha = srgbMatch[4];
    const alpha =
      rawAlpha === undefined
        ? 1
        : rawAlpha.endsWith("%")
          ? parseFloat(rawAlpha) / 100
          : parseFloat(rawAlpha);
    return {
      r: toByte(srgbMatch[1]),
      g: toByte(srgbMatch[2]),
      b: toByte(srgbMatch[3]),
      a: Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1,
    };
  }

  return null;
}

export function blendOverBackground(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const a = fg.a;
  if (a >= 1) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
  if (a <= 0) return { r: bg.r, g: bg.g, b: bg.b, a: bg.a };
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
    a: 1,
  };
}

export function computeRelativeLuminance(color: Pick<RgbaColor, "r" | "g" | "b">): number {
  const toLinear = (channel: number) => {
    const s = Math.min(255, Math.max(0, channel)) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(color.r) + 0.7152 * toLinear(color.g) + 0.0722 * toLinear(color.b);
}

export function computeContrastRatioUnrounded(fg: RgbaColor, bg: RgbaColor): number {
  const effectiveFg = blendOverBackground(fg, bg);
  const l1 = computeRelativeLuminance(effectiveFg);
  const l2 = computeRelativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function computeContrastRatio(fg: RgbaColor, bg: RgbaColor): number {
  return Number(computeContrastRatioUnrounded(fg, bg).toFixed(2));
}

export const OPTICAL_ICON_SIZES = [16, 20, 24] as const;

export const HIT_AREA_REFERENCE_PX = {
  desktop: [24, 32, 40],
  touch: [44, 48],
} as const;

export interface OpticalIconCheckInput {
  iconWidthPx: number;
  iconHeightPx: number;
  hitWidthPx: number;
  hitHeightPx: number;
  pointerCoarse?: boolean;
  hardMinTargetPx?: number;
  tolerancePx?: number;
}

export interface OpticalIconCheckResult {
  iconMaxDimPx: number;
  hitMinDimPx: number;
  matchesOpticalGrid: boolean;
  hitCoversIcon: boolean;
  meetsHardTargetFloor: boolean;
  meetsTouchReference: boolean;
  passed: boolean;
  issues: string[];
}

export function evaluateOpticalIconGeometry(input: OpticalIconCheckInput): OpticalIconCheckResult {
  const tolerance = input.tolerancePx ?? 1;
  const hardFloor = input.hardMinTargetPx ?? 24;
  const iconMaxDimPx = Math.max(input.iconWidthPx, input.iconHeightPx);
  const hitMinDimPx = Math.min(input.hitWidthPx, input.hitHeightPx);
  const matchesOpticalGrid = OPTICAL_ICON_SIZES.some((size) => Math.abs(iconMaxDimPx - size) <= tolerance);
  const hitCoversIcon = input.hitWidthPx + tolerance >= input.iconWidthPx && input.hitHeightPx + tolerance >= input.iconHeightPx;
  const meetsHardTargetFloor = hitMinDimPx + 0.5 >= hardFloor;
  const meetsTouchReference = !input.pointerCoarse || hitMinDimPx + 0.5 >= HIT_AREA_REFERENCE_PX.touch[0];
  const issues: string[] = [];

  if (!matchesOpticalGrid) {
    issues.push(`Icon optical size ${iconMaxDimPx}px is off the 16/20/24px grid.`);
  }
  if (!hitCoversIcon) {
    issues.push(`Hit area ${input.hitWidthPx}×${input.hitHeightPx}px is smaller than icon ${input.iconWidthPx}×${input.iconHeightPx}px.`);
  }
  if (!meetsHardTargetFloor) {
    issues.push(`Hit area min dimension ${hitMinDimPx}px is below hard floor ${hardFloor}px.`);
  }

  return {
    iconMaxDimPx,
    hitMinDimPx,
    matchesOpticalGrid,
    hitCoversIcon,
    meetsHardTargetFloor,
    meetsTouchReference,
    passed: matchesOpticalGrid && hitCoversIcon && meetsHardTargetFloor,
    issues,
  };
}

export interface UiAuditViolation {
  gate: "G1" | "G2" | "G3" | "G4" | "G5" | "G6";
  rule: string;
  severity: AuditSeverity;
  message: string;
  selector?: string;
  detail?: Record<string, unknown>;
}

export interface BrowserAuditMetrics {
  viewportWidth: number;
  viewportHeight: number;
  documentScrollWidth: number;
  horizontalOverflowPx: number;
  domNodeCount: number;
  interactiveCount: number;
  checkedTextContrastCount: number;
  minContrastObserved: number;
  minContrastUnrounded?: number;
  touchTargetsChecked: number;
  touchTargetsBelowHardFloor: number;
  touchTargetsBelowRecommended: number;
  iconGeometryChecked?: number;
  iconGeometryMismatches?: number;
  hasThemeRoot: boolean;
  themeValue: string | null;
  tokensVerified: number;
  missingTokens: string[];
  overlappingControlPairs: number;
  clippedControlCount: number;
  nestedInteractiveCount: number;
  missingAccessibleNameCount: number;
}

export interface BrowserAuditResult {
  metrics: BrowserAuditMetrics;
  violations: UiAuditViolation[];
}

export interface InteractionAssertionResult {
  id: string;
  label: string;
  modality: "mouse" | "keyboard" | "touch" | "pointer-drag";
  passed: boolean;
  durationMs: number;
  readback?: string;
  error?: string;
}

export interface AxeViolationSummary {
  id: string;
  impact: string;
  help: string;
  nodes: number;
  targets: string[];
}

export interface SurfaceAuditRun {
  surfaceId: string;
  profileId: DeviceAuditProfile["id"];
  profileLabel: string;
  theme: "dark" | "light";
  viewport: { width: number; height: number };
  browserAudit: BrowserAuditResult;
  axeViolations: AxeViolationSummary[];
  interactions: InteractionAssertionResult[];
  consoleErrors: string[];
  pageErrors: string[];
  cls: number;
  screenshotPath?: string;
  screenshotDataUrl?: string;
}

export interface GateSummary {
  gate: "G1" | "G2" | "G3" | "G4" | "G5" | "G6";
  name: string;
  standardRef: string;
  passed: boolean;
  criticalCount: number;
  seriousCount: number;
  warningCount: number;
  summary: string;
}

export interface UiAcceptanceReceipt {
  standard: "AV-UI-STD";
  version: typeof AV_UI_STD_VERSION;
  targetName: string;
  generatedAt: string;
  passed: boolean;
  score: number;
  gates: GateSummary[];
  runs: SurfaceAuditRun[];
  totals: {
    runs: number;
    interactionsPassed: number;
    interactionsTotal: number;
    axeCriticalSerious: number;
    layoutOverflows: number;
    contrastFailures: number;
    touchHardFailures: number;
    runtimeErrors: number;
  };
}

export interface EvaluateGatesOptions {
  targetName: string;
  maxDomNodes?: number;
  maxCls?: number;
}

/**
 * Aggregates multi-viewport, multi-theme browser audits, axe-core results,
 * interaction readbacks, and runtime telemetry into a formal AV-UI-STD v1.0
 * Acceptance Receipt.
 */
export function evaluateAcceptanceGates(
  runs: readonly SurfaceAuditRun[],
  options: EvaluateGatesOptions,
): UiAcceptanceReceipt {
  const maxDomNodes = options.maxDomNodes ?? 4500;
  const maxCls = options.maxCls ?? 0.1;

  let g1Crit = 0;
  let g1Warn = 0;
  let g2Crit = 0;
  let g2Warn = 0;
  let g3Crit = 0;
  let g3Warn = 0;
  let g4Crit = 0;
  let g5Crit = 0;
  let g6Crit = 0;
  let g6Warn = 0;

  let interactionsPassed = 0;
  let interactionsTotal = 0;
  let axeCriticalSerious = 0;
  let layoutOverflows = 0;
  let contrastFailures = 0;
  let touchHardFailures = 0;
  let runtimeErrors = 0;

  for (const run of runs) {
    // G1: Design Token & Contrast
    if (!run.browserAudit.metrics.hasThemeRoot || run.browserAudit.metrics.missingTokens.length > 0) {
      g1Crit += 1;
    }
    for (const v of run.browserAudit.violations) {
      if (v.gate === "G1") {
        if (v.severity === "critical" || v.severity === "serious") {
          g1Crit += 1;
          if (v.rule === "wcag-contrast-aa") contrastFailures += 1;
        } else {
          g1Warn += 1;
        }
      }
      if (v.gate === "G2") {
        if (v.severity === "critical" || v.severity === "serious") g2Crit += 1;
        else g2Warn += 1;
      }
      if (v.gate === "G3") {
        if (v.severity === "critical" || v.severity === "serious") {
          g3Crit += 1;
          if (v.rule === "no-horizontal-overflow") layoutOverflows += 1;
          if (v.rule === "touch-target-minimum") touchHardFailures += 1;
        } else {
          g3Warn += 1;
        }
      }
    }

    // G2: axe-core WCAG 2.2 AA
    for (const ax of run.axeViolations) {
      if (ax.impact === "critical" || ax.impact === "serious") {
        axeCriticalSerious += 1;
        g2Crit += 1;
      } else {
        g2Warn += 1;
      }
    }

    // G4: Interactions & readback
    for (const ix of run.interactions) {
      interactionsTotal += 1;
      if (ix.passed) interactionsPassed += 1;
      else g4Crit += 1;
    }

    // G5: Visual evidence coverage
    if (!run.screenshotPath && !run.screenshotDataUrl) {
      g5Crit += 1;
    }

    // G6: Runtime stability & performance
    const errCount = run.consoleErrors.length + run.pageErrors.length;
    runtimeErrors += errCount;
    g6Crit += errCount;
    if (run.cls > maxCls) g6Crit += 1;
    if (run.browserAudit.metrics.domNodeCount > maxDomNodes) g6Warn += 1;
  }

  const gates: GateSummary[] = [
    {
      gate: "G1",
      name: "Design Token & WCAG Contrast Consistency",
      standardRef: "WCAG 2.2 SC 1.4.3 / 1.4.11 + --av-agent-* Tokens",
      passed: g1Crit === 0,
      criticalCount: g1Crit,
      seriousCount: contrastFailures,
      warningCount: g1Warn,
      summary:
        g1Crit === 0
          ? `All ${runs.length} themed views verified token roots and AA contrast.`
          : `${g1Crit} token/contrast failures (${contrastFailures} AA contrast violations).`,
    },
    {
      gate: "G2",
      name: "WAI-ARIA APG & axe-core Conformance",
      standardRef: "W3C WAI-ARIA APG 1.2 + axe-core wcag22aa",
      passed: g2Crit === 0,
      criticalCount: g2Crit,
      seriousCount: axeCriticalSerious,
      warningCount: g2Warn,
      summary:
        g2Crit === 0
          ? "Zero critical/serious axe-core or structural ARIA violations."
          : `${g2Crit} ARIA/axe critical or serious violations detected.`,
    },
    {
      gate: "G3",
      name: "Multi-Viewport Layout & Touch Geometry",
      standardRef: "WCAG 2.2 SC 2.5.8 (24px) + HIG/M3 (44px Touch)",
      passed: g3Crit === 0,
      criticalCount: g3Crit,
      seriousCount: layoutOverflows + touchHardFailures,
      warningCount: g3Warn,
      summary:
        g3Crit === 0
          ? `Zero horizontal overflows, clipped controls, or hard touch-target failures across ${runs.length} viewport runs.`
          : `${layoutOverflows} overflows, ${touchHardFailures} hard target failures, ${g3Crit} total geometry errors.`,
    },
    {
      gate: "G4",
      name: "Cross-Platform Input Parity & State Readback",
      standardRef: "Mouse / Keyboard / Touch / WebView2 Pointer Stepping",
      passed: g4Crit === 0 && interactionsTotal > 0,
      criticalCount: g4Crit,
      seriousCount: g4Crit,
      warningCount: 0,
      summary:
        interactionsTotal === 0
          ? "No interactive readback assertions executed."
          : `${interactionsPassed}/${interactionsTotal} interactive state-readback flows passed.`,
    },
    {
      gate: "G5",
      name: "Multi-Surface Visual Baseline Matrix",
      standardRef: "Deterministic Viewport × Theme Screenshot Evidence",
      passed: g5Crit === 0 && runs.length > 0,
      criticalCount: g5Crit,
      seriousCount: g5Crit,
      warningCount: 0,
      summary:
        g5Crit === 0 && runs.length > 0
          ? `Captured ${runs.length} deterministic visual review frames across viewports & themes.`
          : `${g5Crit} runs missing visual evidence.`,
    },
    {
      gate: "G6",
      name: "Runtime Stability & Render Hygiene",
      standardRef: "Zero Console/Page Errors · CLS <= 0.10 · DOM Budget",
      passed: g6Crit === 0,
      criticalCount: g6Crit,
      seriousCount: runtimeErrors,
      warningCount: g6Warn,
      summary:
        g6Crit === 0
          ? "Zero runtime console/page errors and stable layout shift across all runs."
          : `${runtimeErrors} console/page errors or CLS budget breaches detected.`,
    },
  ];

  const passedGates = gates.filter((g) => g.passed).length;
  const passed = passedGates === gates.length;
  const score = Math.round((passedGates / gates.length) * 100);

  return {
    standard: "AV-UI-STD",
    version: AV_UI_STD_VERSION,
    targetName: options.targetName,
    generatedAt: new Date().toISOString(),
    passed,
    score,
    gates,
    runs: [...runs],
    totals: {
      runs: runs.length,
      interactionsPassed,
      interactionsTotal,
      axeCriticalSerious,
      layoutOverflows,
      contrastFailures,
      touchHardFailures,
      runtimeErrors,
    },
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

function isSafeImageDataUrl(raw: string): boolean {
  return SAFE_IMAGE_DATA_URL_RE.test(raw);
}

/**
 * Renders a self-contained, zero-CDN HTML Visual Acceptance Report from an
 * AV-UI-STD receipt for engineers, reviewers, and AI agents.
 */
export function renderAcceptanceReportHtml(receipt: UiAcceptanceReceipt): string {
  const gateCards = receipt.gates
    .map(
      (g) => `
      <div class="gate-card ${g.passed ? "pass" : "fail"}">
        <div class="gate-head">
          <span class="gate-id">${escapeHtml(g.gate)}</span>
          <span class="gate-pill ${g.passed ? "pass" : "fail"}">${g.passed ? "PASS" : "FAIL"}</span>
        </div>
        <h3>${escapeHtml(g.name)}</h3>
        <p class="gate-ref">${escapeHtml(g.standardRef)}</p>
        <p class="gate-sum">${escapeHtml(g.summary)}</p>
      </div>`,
    )
    .join("\n");

  const runCards = receipt.runs
    .map((run) => {
      const m = run.browserAudit.metrics;
      const imgTag =
        run.screenshotDataUrl && isSafeImageDataUrl(run.screenshotDataUrl)
          ? `<img src="${escapeHtml(run.screenshotDataUrl)}" alt="${escapeHtml(run.profileLabel)} (${escapeHtml(run.theme)})" class="shot" />`
          : run.screenshotPath
            ? `<div class="shot-path">${escapeHtml(run.screenshotPath)}</div>`
            : `<div class="shot-path">${run.screenshotDataUrl ? "Invalid screenshot" : "No screenshot"}</div>`;

      const ixRows = run.interactions
        .map(
          (ix) =>
            `<li class="${ix.passed ? "ix-pass" : "ix-fail"}">
              <span class="ix-mod">${escapeHtml(ix.modality)}</span>
              <strong>${escapeHtml(ix.label)}</strong>
              <span class="ix-read">${escapeHtml(ix.passed ? (ix.readback ?? "OK") : (ix.error ?? "Failed"))} (${Math.round(ix.durationMs)}ms)</span>
            </li>`,
        )
        .join("");

      const allViolations = [
        ...run.browserAudit.violations.map(
          (v) => `[${v.gate}/${v.severity}] ${v.rule}: ${v.message}${v.selector ? ` (${v.selector})` : ""}`,
        ),
        ...run.axeViolations.map(
          (a) => `[G2/axe-${a.impact}] ${a.id}: ${a.help} (${a.nodes} node(s))`,
        ),
        ...run.consoleErrors.map((e) => `[G6/console] ${e}`),
        ...run.pageErrors.map((e) => `[G6/pageerror] ${e}`),
      ];

      const violationHtml =
        allViolations.length === 0
          ? `<div class="clean-badge">Zero violations</div>`
          : `<ul class="viol-list">${allViolations
              .slice(0, 12)
              .map((line) => `<li>${escapeHtml(line)}</li>`)
              .join("")}</ul>`;

      return `
      <article class="run-card">
        <div class="run-head">
          <div>
            <h3>${escapeHtml(run.profileLabel)}</h3>
            <span class="run-meta">${escapeHtml(run.surfaceId)} · ${escapeHtml(run.theme)} theme · ${m.viewportWidth}×${m.viewportHeight}</span>
          </div>
          <span class="gate-pill ${allViolations.length === 0 && run.interactions.every((i) => i.passed) ? "pass" : "fail"}">
            ${allViolations.length === 0 && run.interactions.every((i) => i.passed) ? "VERIFIED" : `${allViolations.length} ISSUE(S)`}
          </span>
        </div>
        <div class="run-grid">
          <div class="run-media">${imgTag}</div>
          <div class="run-details">
            <div class="metrics-grid">
              <div><small>Overflow</small><strong>${m.horizontalOverflowPx}px</strong></div>
              <div><small>Min Contrast</small><strong>${m.minContrastObserved}:1</strong></div>
              <div><small>Touch Hard Fails</small><strong>${m.touchTargetsBelowHardFloor}</strong></div>
              <div><small>DOM Nodes</small><strong>${m.domNodeCount}</strong></div>
              <div><small>axe Issues</small><strong>${run.axeViolations.length}</strong></div>
              <div><small>CLS</small><strong>${run.cls.toFixed(3)}</strong></div>
            </div>
            ${ixRows ? `<h4>Interaction Readback Verification</h4><ul class="ix-list">${ixRows}</ul>` : ""}
            <h4>Audit Findings</h4>
            ${violationHtml}
          </div>
        </div>
      </article>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AV-UI-STD Acceptance Report — ${escapeHtml(receipt.targetName)}</title>
<style>
  :root {
    --bg: #0f1117; --card: #171b24; --elev: #1e2430; --border: rgba(148,163,184,.16);
    --text: #e8edf5; --muted: #9aa7bc; --pass: #34d399; --fail: #fca5a5; --accent: #60a5fa;
  }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 2rem; background: var(--bg); color: var(--text); font-family: "Inter", "Segoe UI", system-ui, sans-serif; line-height: 1.5; }
  .wrap { max-width: 1280px; margin: 0 auto; display: flex; flex-direction: column; gap: 1.5rem; }
  .hero { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem; padding: 1.4rem 1.6rem; border: 1px solid var(--border); border-radius: 1rem; background: var(--card); }
  .hero h1 { margin: 0; font-size: 1.4rem; }
  .hero p { margin: .25rem 0 0; color: var(--muted); font-size: .88rem; }
  .score-box { display: flex; align-items: center; gap: .8rem; }
  .score-num { font-size: 2rem; font-weight: 800; font-variant-numeric: tabular-nums; color: ${receipt.passed ? "var(--pass)" : "var(--fail)"}; }
  .gate-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: .85rem; }
  .gate-card { padding: 1rem 1.1rem; border: 1px solid var(--border); border-radius: .85rem; background: var(--card); }
  .gate-card.pass { border-color: rgba(52, 211, 153, .32); }
  .gate-card.fail { border-color: rgba(252, 165, 165, .42); }
  .gate-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: .4rem; }
  .gate-id { font-family: ui-monospace, monospace; font-size: .78rem; font-weight: 700; color: var(--accent); }
  .gate-pill { padding: .15rem .55rem; border-radius: 999px; font-size: .72rem; font-weight: 700; }
  .gate-pill.pass { background: rgba(52, 211, 153, .16); color: var(--pass); }
  .gate-pill.fail { background: rgba(252, 165, 165, .18); color: var(--fail); }
  .gate-card h3 { margin: 0; font-size: .94rem; }
  .gate-ref { margin: .2rem 0 .45rem; font-size: .74rem; color: var(--muted); font-family: ui-monospace, monospace; }
  .gate-sum { margin: 0; font-size: .82rem; color: var(--text); }
  .run-card { padding: 1.1rem 1.25rem; border: 1px solid var(--border); border-radius: .9rem; background: var(--card); display: flex; flex-direction: column; gap: .9rem; }
  .run-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; border-bottom: 1px solid var(--border); padding-bottom: .7rem; }
  .run-head h3 { margin: 0; font-size: 1rem; }
  .run-meta { font-size: .78rem; color: var(--muted); }
  .run-grid { display: grid; grid-template-columns: minmax(260px, 420px) minmax(0, 1fr); gap: 1.15rem; align-items: start; }
  @media (max-width: 820px) { .run-grid { grid-template-columns: 1fr; } }
  .shot { width: 100%; border-radius: .6rem; border: 1px solid var(--border); display: block; background: #000; }
  .shot-path { padding: 1rem; border: 1px dashed var(--border); border-radius: .6rem; color: var(--muted); font-size: .78rem; font-family: ui-monospace, monospace; }
  .metrics-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .55rem; margin-bottom: .85rem; }
  .metrics-grid > div { padding: .5rem .65rem; border-radius: .5rem; background: var(--elev); border: 1px solid var(--border); }
  .metrics-grid small { display: block; font-size: .7rem; color: var(--muted); }
  .metrics-grid strong { font-size: .92rem; font-family: ui-monospace, monospace; }
  h4 { margin: .65rem 0 .35rem; font-size: .82rem; color: var(--muted); text-transform: uppercase; letter-spacing: .04em; }
  .ix-list, .viol-list { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: .35rem; font-size: .8rem; }
  .ix-list li { display: flex; flex-wrap: wrap; align-items: center; gap: .45rem; padding: .35rem .55rem; border-radius: .45rem; background: var(--elev); }
  .ix-mod { padding: .08rem .35rem; border-radius: .3rem; background: rgba(96,165,250,.16); color: var(--accent); font-size: .68rem; font-family: ui-monospace, monospace; }
  .ix-read { margin-left: auto; color: var(--muted); font-family: ui-monospace, monospace; font-size: .74rem; }
  .ix-fail { border: 1px solid rgba(252,165,165,.4); }
  .viol-list li { padding: .4rem .6rem; border-radius: .45rem; background: rgba(252,165,165,.1); color: var(--fail); font-family: ui-monospace, monospace; font-size: .74rem; }
  .clean-badge { display: inline-block; padding: .3rem .65rem; border-radius: .45rem; background: rgba(52,211,153,.14); color: var(--pass); font-size: .8rem; font-weight: 600; }
</style>
</head>
<body>
  <div class="wrap">
    <section class="hero">
      <div>
        <h1>AV-UI-STD v${escapeHtml(receipt.version)} Acceptance Report — ${escapeHtml(receipt.targetName)}</h1>
        <p>Generated ${escapeHtml(receipt.generatedAt)} · ${receipt.totals.runs} multi-device runs · ${receipt.totals.interactionsPassed}/${receipt.totals.interactionsTotal} interaction readbacks passed</p>
      </div>
      <div class="score-box">
        <span class="score-num">${receipt.score}%</span>
        <span class="gate-pill ${receipt.passed ? "pass" : "fail"}">${receipt.passed ? "ALL GATES PASSED" : "ACTION REQUIRED"}</span>
      </div>
    </section>

    <section class="gate-grid">
      ${gateCards}
    </section>

    ${runCards}
  </div>
</body>
</html>`;
}
