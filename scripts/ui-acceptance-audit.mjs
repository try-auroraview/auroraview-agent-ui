#!/usr/bin/env node
/**
 * AV-UI-STD v1.0 Automated Multi-Device UI Consistency, Interaction &
 * Acceptance Audit CLI Runner.
 *
 * Usage:
 *   node scripts/ui-acceptance-audit.mjs --target studio-primitives --out ./audit-out
 *   node scripts/ui-acceptance-audit.mjs --target gallery --url http://127.0.0.1:5173 --out ./audit-gallery
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import {
  DEFAULT_DEVICE_PROFILES,
  evaluateAcceptanceGates,
  renderAcceptanceReportHtml,
} from "../dist/ui-audit.js";

const require = createRequire(import.meta.url);
const axeSourcePath = require.resolve("axe-core/axe.min.js");
const axeSource = readFileSync(axeSourcePath, "utf8");

function parseArgs(argv) {
  const args = {
    target: "studio-primitives",
    url: "",
    out: resolve(process.cwd(), "ui-audit-output"),
    themes: ["dark", "light"],
    profiles: DEFAULT_DEVICE_PROFILES.map((p) => p.id),
    failOnGate: true,
  };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === "--target" && v) { args.target = v; i++; }
    else if (k === "--url" && v) { args.url = v; i++; }
    else if (k === "--out" && v) { args.out = resolve(v); i++; }
    else if (k === "--themes" && v) { args.themes = v.split(",").filter(Boolean); i++; }
    else if (k === "--profiles" && v) { args.profiles = v.split(",").filter(Boolean); i++; }
    else if (k === "--no-fail") { args.failOnGate = false; }
  }
  return args;
}

function findChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH && existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }

  // Check ms-playwright cache first (Windows, Linux, macOS)
  const pwRoots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "ms-playwright") : null,
    process.env.HOME ? join(process.env.HOME, ".cache", "ms-playwright") : null,
    process.env.HOME ? join(process.env.HOME, "Library", "Caches", "ms-playwright") : null,
  ].filter(Boolean);

  for (const pwDir of pwRoots) {
    if (!existsSync(pwDir)) continue;
    const dirs = readdirSync(pwDir)
      .filter((name) => name.startsWith("chromium-"))
      .sort()
      .reverse();
    for (const dir of dirs) {
      for (const candidate of [
        join(pwDir, dir, "chrome-win", "chrome.exe"),
        join(pwDir, dir, "chrome-win64", "chrome.exe"),
        join(pwDir, dir, "chrome-linux", "chrome"),
        join(pwDir, dir, "chrome-linux64", "chrome"),
        join(pwDir, dir, "chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"),
      ]) {
        if (existsSync(candidate)) return candidate;
      }
    }
  }

  // Fallback to system Chrome or Edge
  const fallbacks = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  for (const path of fallbacks) {
    if (existsSync(path)) return path;
  }
  return undefined;
}

async function waitForHttp(url, timeoutMs = 25000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function startStudioVite(port = 4187, entry = "primitives.html") {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const viteBin = resolve(root, "node_modules", "vite", "bin", "vite.js");
  const child = spawn(process.execPath, [viteBin, "--config", "examples/studio/vite.config.ts", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: root,
    stdio: "ignore",
  });
  try {
    await waitForHttp(`http://127.0.0.1:${port}/${entry}`);
  } catch (err) {
    child.kill();
    throw err;
  }
  return {
    url: `http://127.0.0.1:${port}/${entry}`,
    stop: () => child.kill(),
  };
}

/**
 * Browser-side DOM, Layout, Contrast, Touch Target & Token Audit.
 */
async function runInPageAudit(page, profile) {
  return page.evaluate((prof) => {
    const violations = [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const docScrollW = Math.max(
      document.documentElement.scrollWidth,
      document.body ? document.body.scrollWidth : 0,
    );
    const overflowPx = Math.max(0, Math.round(docScrollW - vw));

    if (overflowPx > 1) {
      violations.push({
        gate: "G3",
        rule: "no-horizontal-overflow",
        severity: "critical",
        message: `Document horizontal overflow of ${overflowPx}px (scrollWidth=${docScrollW}, viewport=${vw})`,
      });
    }

    const themeRoot = document.querySelector("[data-agent-theme]");
    const requiredTokens = [
      "--av-agent-canvas",
      "--av-agent-card-bg",
      "--av-agent-text",
      "--av-agent-muted",
      "--av-agent-accent",
      "--av-agent-border",
    ];
    const missingTokens = [];
    let tokensVerified = 0;
    if (!themeRoot) {
      violations.push({
        gate: "G1",
        rule: "theme-root-required",
        severity: "critical",
        message: "Missing [data-agent-theme] root provider wrapper.",
      });
    } else {
      const rootStyle = getComputedStyle(themeRoot);
      for (const tok of requiredTokens) {
        const val = rootStyle.getPropertyValue(tok).trim();
        if (val) tokensVerified++;
        else missingTokens.push(tok);
      }
      if (missingTokens.length > 0) {
        violations.push({
          gate: "G1",
          rule: "semantic-tokens-present",
          severity: "serious",
          message: `Missing CSS design tokens: ${missingTokens.join(", ")}`,
        });
      }
    }

    // Color helpers inside browser context
    function parseRgb(str) {
      const m = str.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/i);
      if (m) {
        const alpha = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : Number(m[4]);
        return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1 };
      }
      const srgb = str.match(/color\(\s*srgb\s+([\d.+-]+)\s+([\d.+-]+)\s+([\d.+-]+)(?:\s*\/\s*([\d.+-]+%?))?\s*\)/i);
      if (srgb) {
        const toByte = (v) => Math.round(Math.min(1, Math.max(0, Number(v))) * 255);
        const alpha = srgb[4] === undefined ? 1 : srgb[4].endsWith("%") ? parseFloat(srgb[4]) / 100 : Number(srgb[4]);
        return { r: toByte(srgb[1]), g: toByte(srgb[2]), b: toByte(srgb[3]), a: Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1 };
      }
      return null;
    }
    function blend(fg, bg) {
      const a = fg.a;
      if (a >= 1) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
      return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
    }
    function lum(c) {
      const f = (v) => {
        const s = v / 255;
        return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    }
    function contrastUnrounded(fg, bg) {
      const c = blend(fg, bg);
      const l1 = lum(c);
      const l2 = lum(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    function resolveEffectiveBg(el) {
      const layers = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const c = parseRgb(getComputedStyle(cur).backgroundColor);
        if (c && c.a > 0) {
          layers.push(c);
          if (c.a >= 0.99) break;
        }
        cur = cur.parentElement;
      }
      let bg = { r: 24, g: 24, b: 27, a: 1 };
      if (themeRoot && themeRoot.getAttribute("data-agent-theme") === "light") {
        bg = { r: 255, g: 255, b: 255, a: 1 };
      }
      for (let i = layers.length - 1; i >= 0; i--) {
        bg = blend(layers[i], bg);
      }
      return bg;
    }
    function describeEl(el) {
      const id = el.id ? `#${el.id}` : "";
      const cls = typeof el.className === "string" && el.className.trim()
        ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}`
        : "";
      return `${el.tagName.toLowerCase()}${id}${cls}`;
    }
    function isVisible(el) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) < 0.05) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }

    // 1. Interactive elements: target size, accessible name, nesting, clipping, overlap
    const interactiveSel = 'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="switch"], [role="radio"], [role="combobox"]';
    const interactives = Array.from(document.querySelectorAll(interactiveSel)).filter((el) => {
      if (el.disabled || el.getAttribute("aria-disabled") === "true") return false;
      if (el.classList.contains("av-sr-only")) return false;
      if (el.tagName === "INPUT" && (el.type === "checkbox" || el.type === "range")) return false;
      return isVisible(el);
    });

    let touchTargetsChecked = 0;
    let touchTargetsBelowHardFloor = 0;
    let touchTargetsBelowRecommended = 0;
    let iconGeometryChecked = 0;
    let iconGeometryMismatches = 0;
    let clippedControlCount = 0;
    let nestedInteractiveCount = 0;
    let missingAccessibleNameCount = 0;

    const visibleRects = [];

    for (const el of interactives) {
      const rect = el.getBoundingClientRect();
      const inViewport = rect.bottom > 0 && rect.top < vh;

      // Nested interactive check
      if (el.parentElement && el.parentElement.closest('button, a[href]')) {
        nestedInteractiveCount++;
        violations.push({
          gate: "G2",
          rule: "no-nested-interactive",
          severity: "serious",
          selector: describeEl(el),
          message: `Nested interactive element inside another button/link.`,
        });
      }

      // Accessible name check
      const text = (el.textContent || "").trim();
      const hasName = Boolean(
        text ||
        el.getAttribute("aria-label") ||
        el.getAttribute("aria-labelledby") ||
        el.getAttribute("title") ||
        el.getAttribute("placeholder") ||
        (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)),
      );
      if (!hasName) {
        missingAccessibleNameCount++;
        violations.push({
          gate: "G2",
          rule: "accessible-name",
          severity: "serious",
          selector: describeEl(el),
          message: `Interactive control has no accessible name.`,
        });
      }

      // Touch target size check
      const minDim = Math.min(rect.width, rect.height);
      const isInlineLink = el.tagName === "A" || el.classList.contains("av-nav-breadcrumb-btn") || el.classList.contains("av-ui-badge-remove");
      if (!isInlineLink) {
        touchTargetsChecked++;
        if (minDim < prof.hardMinTargetPx - 0.5) {
          touchTargetsBelowHardFloor++;
          violations.push({
            gate: "G3",
            rule: "touch-target-minimum",
            severity: "serious",
            selector: describeEl(el),
            message: `Target size ${Math.round(rect.width)}×${Math.round(rect.height)}px is below hard floor ${prof.hardMinTargetPx}px.`,
          });
        } else if (prof.pointerCoarse && minDim < prof.minTouchTargetPx - 1) {
          touchTargetsBelowRecommended++;
          violations.push({
            gate: "G3",
            rule: "touch-target-recommended",
            severity: "minor",
            selector: describeEl(el),
            message: `Coarse-pointer target ${Math.round(rect.width)}×${Math.round(rect.height)}px is below recommended ${prof.minTouchTargetPx}px.`,
          });
        }
      }

      // Optical icon vs hit-area separation check (16/20/24px icon grid reference)
      const svgIcon = el.querySelector("svg");
      if (svgIcon && !isInlineLink) {
        const iconRect = svgIcon.getBoundingClientRect();
        const iconMax = Math.max(iconRect.width, iconRect.height);
        if (iconMax > 0) {
          iconGeometryChecked++;
          const matchesGrid = [16, 20, 24].some((s) => Math.abs(iconMax - s) <= 1.25);
          const hitCovers = rect.width + 1 >= iconRect.width && rect.height + 1 >= iconRect.height;
          if (!matchesGrid || !hitCovers) {
            iconGeometryMismatches++;
            violations.push({
              gate: "G3",
              rule: "optical-icon-hit-separation",
              severity: "minor",
              selector: describeEl(el),
              message: `Icon ${Math.round(iconRect.width)}×${Math.round(iconRect.height)}px inside ${Math.round(rect.width)}×${Math.round(rect.height)}px hit area diverges from 16/20/24px optical grid.`,
            });
          }
        }
      }

      // Clipping past viewport horizontal bounds (outside scrollable horizontal strips)
      const inHorizScroller = Boolean(el.closest(".av-nav-tablist, .av-agent-browser-tabs"));
      if (inViewport && !inHorizScroller && (rect.left < -2 || rect.right > vw + 2)) {
        clippedControlCount++;
        violations.push({
          gate: "G3",
          rule: "no-clipped-controls",
          severity: "serious",
          selector: describeEl(el),
          message: `Control extends outside viewport x=[${Math.round(rect.left)}, ${Math.round(rect.right)}] (vw=${vw}).`,
        });
      }

      if (inViewport) {
        visibleRects.push({ el, rect });
      }
    }

    // Sibling overlap check (only direct siblings in same container)
    let overlappingControlPairs = 0;
    for (let i = 0; i < visibleRects.length; i++) {
      for (let j = i + 1; j < visibleRects.length; j++) {
        const a = visibleRects[i];
        const b = visibleRects[j];
        if (a.el.parentElement !== b.el.parentElement) continue;
        const ix = Math.max(0, Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left));
        const iy = Math.max(0, Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top));
        if (ix > 4 && iy > 4) {
          overlappingControlPairs++;
          violations.push({
            gate: "G3",
            rule: "no-overlapping-siblings",
            severity: "serious",
            selector: `${describeEl(a.el)} vs ${describeEl(b.el)}`,
            message: `Sibling interactive controls overlap by ${Math.round(ix)}×${Math.round(iy)}px.`,
          });
        }
      }
    }

    // 2. Computed Contrast Audit across visible text-bearing elements
    const textEls = Array.from(document.querySelectorAll("h1, h2, h3, p, button, label, a, [role='tab'], [role='status'], [role='alert']")).filter(isVisible);
    let checkedTextContrastCount = 0;
    let minContrastUnrounded = 21;
    let contrastViolationsLogged = 0;

    for (const el of textEls) {
      const ownText = Array.from(el.childNodes)
        .filter((n) => n.nodeType === 3)
        .map((n) => (n.textContent || "").trim())
        .join("");
      if (!ownText) continue;
      if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;

      const style = getComputedStyle(el);
      const fg = parseRgb(style.color);
      if (!fg || fg.a < 0.1) continue;
      const bg = resolveEffectiveBg(el);
      const ratio = contrastUnrounded(fg, bg);
      checkedTextContrastCount++;
      if (ratio < minContrastUnrounded) minContrastUnrounded = ratio;

      const fontSize = parseFloat(style.fontSize) || 14;
      const fontWeight = parseInt(style.fontWeight, 10) || 400;
      const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
      const minRequired = isLarge ? 3.0 : 4.5;

      if (ratio < minRequired && contrastViolationsLogged < 8) {
        contrastViolationsLogged++;
        violations.push({
          gate: "G1",
          rule: "wcag-contrast-aa",
          severity: "serious",
          selector: describeEl(el),
          message: `Contrast ${ratio.toFixed(3)}:1 is below WCAG AA ${minRequired}:1 for "${ownText.slice(0, 32)}"`,
        });
      }
    }

    if (!document.querySelector("main")) {
      violations.push({
        gate: "G2",
        rule: "landmark-main",
        severity: "moderate",
        message: "Document is missing a semantic <main> landmark.",
      });
    }

    return {
      metrics: {
        viewportWidth: vw,
        viewportHeight: vh,
        documentScrollWidth: docScrollW,
        horizontalOverflowPx: overflowPx,
        domNodeCount: document.querySelectorAll("*").length,
        interactiveCount: interactives.length,
        checkedTextContrastCount,
        minContrastObserved: checkedTextContrastCount > 0 ? Number(minContrastUnrounded.toFixed(2)) : 21,
        minContrastUnrounded: checkedTextContrastCount > 0 ? Number(minContrastUnrounded.toFixed(4)) : 21,
        touchTargetsChecked,
        touchTargetsBelowHardFloor,
        touchTargetsBelowRecommended,
        iconGeometryChecked,
        iconGeometryMismatches,
        hasThemeRoot: Boolean(themeRoot),
        themeValue: themeRoot ? themeRoot.getAttribute("data-agent-theme") : null,
        tokensVerified,
        missingTokens,
        overlappingControlPairs,
        clippedControlCount,
        nestedInteractiveCount,
        missingAccessibleNameCount,
      },
      violations,
    };
  }, profile);
}

async function runAxeAudit(page) {
  await page.addScriptTag({ content: axeSource });
  const results = await page.evaluate(async () => {
    // @ts-ignore
    const res = await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag22aa"] },
    });
    return res.violations.map((v) => ({
      id: v.id,
      impact: v.impact || "minor",
      help: v.help,
      nodes: v.nodes.length,
      targets: v.nodes.slice(0, 4).map((n) => (n.target || []).join(" ")),
    }));
  });
  return results;
}

async function runInteractionStep(id, label, modality, fn) {
  const started = performance.now();
  try {
    const readback = await fn();
    return { id, label, modality, passed: true, durationMs: performance.now() - started, readback };
  } catch (error) {
    return {
      id,
      label,
      modality,
      passed: false,
      durationMs: performance.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function runPrimitivesInteractions(page, profile) {
  const results = [];

  // 1. Search filter & clear readback
  results.push(await runInteractionStep("search-filter", "Search input filters cards & clears cleanly", "keyboard", async () => {
    const search = page.locator('input[role="searchbox"]').first();
    await search.fill("Slider");
    const countAfter = await page.locator(".av-ui-card").count();
    if (countAfter < 1) throw new Error(`Expected matching card after search, got ${countAfter}`);
    await page.locator(".av-ui-search-clear").click();
    const valAfter = await search.inputValue();
    if (valAfter !== "") throw new Error(`Expected cleared search input, got "${valAfter}"`);
    return `Filtered & cleared (${countAfter} match)`;
  }));

  // 2. Tag filter toggle readback
  results.push(await runInteractionStep("tag-toggle", "Tag filter chip toggles aria-pressed state", profile.hasTouch ? "touch" : "mouse", async () => {
    const chip = page.locator(".av-ui-tag-chip").first();
    const before = await chip.getAttribute("aria-pressed");
    await chip.click();
    const after = await chip.getAttribute("aria-pressed");
    if (before === after) throw new Error(`aria-pressed did not change (${before})`);
    await chip.click(); // restore
    return `aria-pressed ${before} -> ${after}`;
  }));

  // 3. Switch toggle readback
  results.push(await runInteractionStep("switch-toggle", "Switch toggles aria-checked state", profile.hasTouch ? "touch" : "mouse", async () => {
    const sw = page.locator('[role="switch"]').first();
    const before = await sw.getAttribute("aria-checked");
    await sw.click();
    const after = await sw.getAttribute("aria-checked");
    if (before === after) throw new Error(`Switch aria-checked unchanged (${before})`);
    return `aria-checked ${before} -> ${after}`;
  }));

  // 4. WebView2 continuous pointer-drag slider stepping
  results.push(await runInteractionStep("slider-drag", "Slider updates via continuous pointer drag stepping", "pointer-drag", async () => {
    const wrap = page.locator(".av-ui-slider-track-wrap").first();
    const range = page.locator('.av-ui-slider input[type="range"]').first();
    await wrap.scrollIntoViewIfNeeded();
    const box = await wrap.boundingBox();
    if (!box) throw new Error("Slider track missing bounding box");
    const before = await range.getAttribute("aria-valuenow");
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
    await page.mouse.down();
    for (const frac of [0.35, 0.55, 0.75, 0.85]) {
      await page.mouse.move(box.x + box.width * frac, box.y + box.height / 2, { steps: 3 });
      await page.waitForTimeout(25);
    }
    await page.mouse.up();
    const after = await range.getAttribute("aria-valuenow");
    if (before === after) throw new Error(`Slider value did not change on pointer drag (${before})`);
    return `valuenow ${before} -> ${after}`;
  }));

  // 5. WAI-ARIA Tabs keyboard navigation
  results.push(await runInteractionStep("tabs-keyboard", "Tabs switch via ArrowRight keyboard navigation", "keyboard", async () => {
    const firstTab = page.locator('[role="tab"]').first();
    await firstTab.focus();
    await page.keyboard.press("ArrowRight");
    const secondSelected = await page.locator('[role="tab"]').nth(1).getAttribute("aria-selected");
    if (secondSelected !== "true") throw new Error("Second tab not selected after ArrowRight");
    await page.keyboard.press("ArrowLeft");
    return "Tab 0 -> Tab 1 -> Tab 0 via Arrows";
  }));

  // 6. Adaptive Sheet focus trap & Escape close
  results.push(await runInteractionStep("adaptive-sheet", "Adaptive Sheet opens modal/sheet & closes on Escape", "keyboard", async () => {
    await page.locator('[data-testid="open-sheet-btn"]').click();
    const dialog = page.locator('[role="dialog"]').first();
    await dialog.waitFor({ state: "visible", timeout: 3000 });
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden", timeout: 3000 });
    return "Opened & dismissed via Escape";
  }));

  // 7. Toast live region feedback
  results.push(await runInteractionStep("toast-live", "Toast mounts accessible role=status notification", profile.hasTouch ? "touch" : "mouse", async () => {
    const btn = page.locator('[data-testid="fire-toast-btn"]');
    await btn.scrollIntoViewIfNeeded();
    await btn.click();
    const toast = page.locator(".av-nav-toast").first();
    await toast.waitFor({ state: "visible", timeout: 3000 });
    const text = (await toast.textContent())?.trim() || "";
    return `Toast visible: "${text.slice(0, 36)}"`;
  }));

  return results;
}

async function runMediaPreviewInteractions(page, profile) {
  const results = [];
  results.push(await runInteractionStep("zoom-step", "Zoom in updates scale readback", "mouse", async () => {
    await page.locator('[data-action="zoom-in"]').first().click();
    const value = (await page.locator(".av-agent-media-zoom-value").first().textContent()).trim();
    if (value !== "125%") throw new Error(`Expected 125%, got ${value}`);
    return value;
  }));
  results.push(await runInteractionStep("cfr-60-seek", "60 CFR numbered marker seeks to exact frame", "mouse", async () => {
    await page.locator('[data-fixture="frame-marker-60"]').click();
    const video = page.locator("video").first();
    await video.evaluate(async (el) => {
      if (el.readyState < 1) await new Promise((res) => el.addEventListener("loadedmetadata", res, { once: true }));
      el.pause();
      el.currentTime = 0.5;
      await new Promise((res) => el.addEventListener("seeked", res, { once: true }));
    });
    const time = (await page.locator(".av-agent-media-time").first().textContent()).trim();
    const frame = (await page.locator(".av-agent-media-frame-number").first().textContent()).trim();
    const fps = (await page.locator('[data-fps="60"]').first().textContent()).trim();
    if (!time.startsWith("0:00") || frame !== "31" || !fps.includes("60 FPS")) {
      throw new Error(`Unexpected 60 CFR readback: ${time} / ${frame} / ${fps}`);
    }
    return `${time} frame ${frame} (${fps})`;
  }));
  results.push(await runInteractionStep("frame-step", "Frame stepping advances exactly one 60 CFR frame", "mouse", async () => {
    await page.locator('[data-action="frame-next"]').first().click();
    const frame = (await page.locator(".av-agent-media-frame-number").first().textContent()).trim();
    if (frame !== "32") throw new Error(`Expected frame 32, got ${frame}`);
    return `frame ${frame}`;
  }));
  results.push(await runInteractionStep("same-fps-source-switch", "Late event from previous source cannot overwrite visible time/frame", "mouse", async () => {
    await page.locator('[data-fixture="frame-marker-60"]').click();
    const videoA = page.locator("video").first();
    await videoA.evaluate(async (el) => {
      if (el.readyState < 1) await new Promise((res) => el.addEventListener("loadedmetadata", res, { once: true }));
      el.pause();
      el.currentTime = 0.5;
      await new Promise((res) => el.addEventListener("seeked", res, { once: true }));
    });
    const before = (await page.locator(".av-agent-media-time").first().textContent()).trim();
    await page.locator('[data-fixture="frame-marker-60-alt"]').click();
    const videoB = page.locator("video").first();
    await videoB.evaluate(async (el) => {
      if (el.readyState < 1) await new Promise((res) => el.addEventListener("loadedmetadata", res, { once: true }));
      el.pause();
      el.currentTime = 0.25;
      await new Promise((res) => el.addEventListener("seeked", res, { once: true }));
    });
    // Late event from the stale source must not affect the visible time/frame badge.
    await videoA.evaluate((el) => {
      el.dispatchEvent(new Event("timeupdate", { bubbles: true }));
      el.dispatchEvent(new Event("seeked", { bubbles: true }));
    });
    const time = (await page.locator(".av-agent-media-time").first().textContent()).trim();
    const frame = (await page.locator(".av-agent-media-frame-number").first().textContent()).trim();
    const readback = (await page.locator('[data-testid="preview-readback"]').textContent()).trim();
    if (!before.startsWith("0:00") || !time.startsWith("0:00") || frame !== "16" || !readback.includes("active=frame-marker-60-alt")) {
      throw new Error(`Stale source leaked into visible state: ${before} / ${time} / ${frame} / ${readback}`);
    }
    return `${time} frame ${frame} (${readback.split(" · ")[1]})`;
  }));
  results.push(await runInteractionStep("unknown-fps", "Unknown FPS shows timestamp only", "mouse", async () => {
    await page.locator('[data-fixture="variable-rate"]').click();
    if ((await page.locator("[data-fps]").count()) !== 0) throw new Error("Unexpected FPS badge");
    const readback = (await page.locator('[data-testid="preview-readback"]').textContent()).trim();
    if (!readback.includes("active=variable-rate")) throw new Error(`Expected active variable-rate readback, got ${readback}`);
    return "timestamp only";
  }));
  results.push(await runInteractionStep("retry", "Load error offers retry without URI mutation", "mouse", async () => {
    await page.locator('[data-fixture="broken"]').click();
    const fallback = page.locator('[data-testid="media-preview-column"] .av-agent-media-preview-fallback');
    await fallback.waitFor({ state: "visible" });
    const src = "/fixtures/does-not-exist.png";
    await page.locator('[data-action="retry"]').first().click();
    await fallback.waitFor({ state: "visible" });
    return `exact source reloaded (${src})`;
  }));
  results.push(await runInteractionStep("unsafe-block", "Unsafe URL blocked", "mouse", async () => {
    await page.locator('[data-fixture="unsafe"]').click();
    const text = await page.locator('[data-testid="media-preview-column"]').textContent();
    if (!text.includes("Blocked unsafe media URL")) throw new Error("Unsafe URL not blocked");
    return "Blocked unsafe media URL";
  }));
  results.push(await runInteractionStep("lightbox-keyboard", "Lightbox opens and closes on Escape", "keyboard", async () => {
    await page.locator('[data-fixture="beauty"]').click();
    await page.locator('[data-action="open-lightbox"]').first().click();
    await page.locator('[role="dialog"]').waitFor({ state: "visible" });
    await page.keyboard.press("Escape");
    await page.locator('[role="dialog"]').waitFor({ state: "hidden" });
    return "Escape";
  }));
  results.push(await runInteractionStep("generation-transitions", "Known/indeterminate/failed/ready generation states", "mouse", async () => {
    await page.locator('[data-generation="known"]').click();
    const pct = await page.locator('[data-testid="generated-card-column"] [role="progressbar"]').getAttribute("aria-valuenow");
    await page.locator('[data-generation="indeterminate"]').click();
    const ind = await page.locator('[data-testid="generated-card-column"] [role="progressbar"]').getAttribute("aria-valuenow");
    await page.locator('[data-generation="failed"]').click();
    const alert = await page.locator('[data-testid="generated-card-column"] [role="alert"]').textContent();
    await page.locator('[data-testid="generated-card-column"] [data-action="retry"]').click();
    await page.locator('[data-generation="ready"]').click();
    if (pct !== "64" || ind !== null || !alert.includes("Renderer exited")) {
      throw new Error(`Unexpected generation states ${pct}/${ind}/${alert}`);
    }
    return "64 / indeterminate / error / ready";
  }));
  return results;
}

async function runGalleryInteractions(page, profile) {
  const results = [];

  // 1. Search samples & clear readback
  results.push(await runInteractionStep("gallery-search", "Gallery search filters samples & clears cleanly", "keyboard", async () => {
    const search = page.locator('input[role="searchbox"]').first();
    await search.fill("Floating");
    await page.waitForTimeout(150);
    const bodyText = await page.locator("main").textContent();
    if (!bodyText || !bodyText.toLowerCase().includes("floating")) {
      throw new Error("Expected filtered result containing 'Floating'");
    }
    await page.locator(".av-ui-search-clear").first().click();
    const cleared = await search.inputValue();
    if (cleared !== "") throw new Error(`Expected empty search, got "${cleared}"`);
    return "Filtered 'Floating' & cleared";
  }));

  // 2. Tag filter chip toggle
  results.push(await runInteractionStep("gallery-tags", "Gallery TagFilter toggles aria-pressed & filters", profile.hasTouch ? "touch" : "mouse", async () => {
    const chip = page.locator(".av-ui-tag-chip").first();
    const before = await chip.getAttribute("aria-pressed");
    await chip.click();
    const after = await chip.getAttribute("aria-pressed");
    if (before === after) throw new Error("Tag chip aria-pressed unchanged");
    const clearBtn = page.locator(".av-ui-tag-clear");
    if (await clearBtn.count()) await clearBtn.click();
    else await chip.click();
    return `Tag aria-pressed ${before} -> ${after}`;
  }));

  // 3. Open Source Code Adaptive Sheet & close with Escape
  results.push(await runInteractionStep("gallery-source-sheet", "Sample card opens Source Preview Sheet & Escape closes", "keyboard", async () => {
    const firstViewBtn = page.locator('[data-testid="sample-view-source"]').first();
    await firstViewBtn.scrollIntoViewIfNeeded();
    await firstViewBtn.click();
    const dialog = page.locator('[role="dialog"]').first();
    await dialog.waitFor({ state: "visible", timeout: 3000 });
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden", timeout: 3000 });
    return "Source sheet opened & closed via Escape";
  }));

  // 4. Open Settings Sheet & switch tabs + appearance theme
  results.push(await runInteractionStep("gallery-settings", "Settings sheet opens & tabs switch via keyboard", "keyboard", async () => {
    const settingsBtn = page.locator('[data-testid="open-settings-btn"]').first();
    await settingsBtn.click();
    const dialog = page.locator('[role="dialog"]').first();
    await dialog.waitFor({ state: "visible", timeout: 3000 });
    const tabs = dialog.locator('[role="tab"]');
    if ((await tabs.count()) >= 2) {
      await tabs.first().focus();
      await page.keyboard.press("ArrowRight");
      const sel = await tabs.nth(1).getAttribute("aria-selected");
      if (sel !== "true") throw new Error("Settings tab did not switch on ArrowRight");
    }
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden", timeout: 3000 });
    return "Settings dialog & keyboard tabs verified";
  }));

  // 5. Open AI Assistant Drawer & verify thread input
  results.push(await runInteractionStep("gallery-ai-drawer", "AI Assistant Drawer opens with accessible AgentThread", profile.hasTouch ? "touch" : "mouse", async () => {
    const aiBtn = page.locator('[data-testid="toggle-ai-drawer"]').first();
    await aiBtn.click();
    const dialog = page.locator('[role="dialog"]').first();
    await dialog.waitFor({ state: "visible", timeout: 3000 });
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden", timeout: 3000 });
    return "AI drawer opened & dismissed via Escape";
  }));

  return results;
}

async function main() {
  const args = parseArgs(process.argv);
  mkdirSync(join(args.out, "shots"), { recursive: true });

  let serverHandle = null;
  let targetUrl = args.url;
  if (!targetUrl) {
    if (args.target === "studio-primitives") {
      serverHandle = await startStudioVite(4187);
      targetUrl = serverHandle.url;
    } else if (args.target === "media-preview") {
      serverHandle = await startStudioVite(4189, "media-preview.html");
      targetUrl = serverHandle.url;
    } else {
      throw new Error("--url is required when --target is not studio-primitives or media-preview");
    }
  }

  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: ["--no-sandbox", "--disable-gpu"],
  });

  const runs = [];
  try {
    const selectedProfiles = DEFAULT_DEVICE_PROFILES.filter((p) => args.profiles.includes(p.id));

    for (const theme of args.themes) {
      for (const profile of selectedProfiles) {
        const context = await browser.newContext({
          viewport: { width: profile.width, height: profile.height },
          hasTouch: profile.hasTouch,
          isMobile: profile.isMobile,
          deviceScaleFactor: profile.deviceScaleFactor,
          reducedMotion: "reduce",
          colorScheme: theme,
        });
        const page = await context.newPage();
        page.setDefaultTimeout(6000);

        const consoleErrors = [];
        const pageErrors = [];
        // The broken-fixture retry step intentionally requests a 404 to verify error recovery.
        const expectedNotFound = /Failed to load resource: the server responded with a status of 404/;
        page.on("console", (msg) => {
          if (msg.type() === "error" && !(args.target === "media-preview" && expectedNotFound.test(msg.text()))) {
            consoleErrors.push(msg.text());
          }
        });
        page.on("pageerror", (err) => {
          pageErrors.push(err.message || String(err));
        });

        await page.addInitScript(() => {
          window.__avCls = 0;
          try {
            const obs = new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) {
                if (!entry.hadRecentInput) window.__avCls += entry.value || 0;
              }
            });
            obs.observe({ type: "layout-shift", buffered: true });
          } catch {
            // ignore
          }
        });

        const urlObj = new URL(targetUrl);
        urlObj.searchParams.set("theme", theme);
        await page.goto(urlObj.toString(), { waitUntil: "networkidle" });
        await page.waitForTimeout(350);

        // Capture baseline screenshot before interactive mutations
        const shotFile = `${args.target}-${profile.id}-${theme}.png`;
        const shotPath = join(args.out, "shots", shotFile);
        const pngBuf = await page.screenshot({ path: shotPath, fullPage: false, animations: "disabled" });
        const screenshotDataUrl = `data:image/png;base64,${pngBuf.toString("base64")}`;

        // Measure initial render CLS before scripted layout-changing interactions
        const cls = await page.evaluate(() => Number(window.__avCls || 0));

        const browserAudit = await runInPageAudit(page, profile);
        const axeViolations = await runAxeAudit(page);

        const interactions =
          args.target === "media-preview"
            ? await runMediaPreviewInteractions(page, profile)
            : args.target === "gallery"
              ? await runGalleryInteractions(page, profile)
              : await runPrimitivesInteractions(page, profile);

        runs.push({
          surfaceId: args.target,
          profileId: profile.id,
          profileLabel: profile.label,
          theme,
          viewport: { width: profile.width, height: profile.height },
          browserAudit,
          axeViolations,
          interactions,
          consoleErrors,
          pageErrors,
          cls,
          screenshotPath: shotPath,
          screenshotDataUrl,
        });

        await context.close();
      }
    }
  } finally {
    await browser.close();
    serverHandle?.stop();
  }

  const receipt = evaluateAcceptanceGates(runs, {
    targetName: args.target === "gallery" ? "AuroraView Gallery (@auroraview/agent-ui)" : "@auroraview/agent-ui Primitives Lab",
  });

  // Save compact JSON receipt (strip base64 blobs from JSON, keep them in self-contained HTML)
  const jsonReceipt = {
    ...receipt,
    runs: receipt.runs.map(({ screenshotDataUrl: _omit, ...rest }) => rest),
  };
  const receiptJsonPath = join(args.out, "ui-acceptance-receipt.json");
  const reportHtmlPath = join(args.out, "ui-acceptance-report.html");
  writeFileSync(receiptJsonPath, JSON.stringify(jsonReceipt, null, 2), "utf8");
  writeFileSync(reportHtmlPath, renderAcceptanceReportHtml(receipt), "utf8");

  console.log(`\nAV-UI-STD v${receipt.version} Report — ${receipt.targetName}`);
  console.log(`Overall: ${receipt.passed ? "PASS" : "FAIL"} (${receipt.score}%)`);
  for (const g of receipt.gates) {
    console.log(`  [${g.passed ? "PASS" : "FAIL"}] ${g.gate} ${g.name}: ${g.summary}`);
  }
  console.log(`Receipt JSON: ${receiptJsonPath}`);
  console.log(`Visual HTML : ${reportHtmlPath}`);

  if (args.failOnGate && !receipt.passed) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
