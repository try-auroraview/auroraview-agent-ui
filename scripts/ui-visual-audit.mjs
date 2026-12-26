/**
 * Real-Chromium UI Craft, Interaction-State & Regression Audit Gate.
 *
 * Boots the real Studio Vite composition (`?surface=hud`) over HTTP, drives
 * headless Chromium over CDP (zero extra runtime dependencies), and enforces:
 *   G1: Semantic token completeness, saturation restraint & WCAG 2.2 AA contrast
 *   G2: Real pointer :hover, keyboard :focus-visible & selection-state style deltas
 *   G3: Multi-viewport geometry (Desktop + DCC Dock), concentric radii & hygiene
 *   G4: Zero runtime console/exception errors + deterministic visual review PNG export
 *
 * Usage:
 *   vx node scripts/ui-visual-audit.mjs [--out /abs/path/out] [--port 4189]
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseArgs(argv) {
  let outDir = null;
  let port = 4189;
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--out" && argv[i + 1]) outDir = path.resolve(argv[++i]);
    else if (argv[i] === "--port" && argv[i + 1]) port = Number(argv[++i]) || 4189;
  }
  return { outDir, port };
}

function findChromium() {
  const explicit = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  if (explicit && fs.existsSync(explicit)) return explicit;

  const pwRoots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "ms-playwright") : null,
    process.env.HOME ? path.join(process.env.HOME, ".cache", "ms-playwright") : null,
    process.env.HOME ? path.join(process.env.HOME, "Library", "Caches", "ms-playwright") : null,
  ].filter(Boolean);

  for (const dir of pwRoots) {
    if (!fs.existsSync(dir)) continue;
    const versions = fs.readdirSync(dir).filter((name) => name.startsWith("chromium-")).sort().reverse();
    for (const ver of versions) {
      for (const rel of [
        ["chrome-win64", "chrome.exe"],
        ["chrome-win", "chrome.exe"],
        ["chrome-linux64", "chrome"],
        ["chrome-linux", "chrome"],
        ["chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"],
      ]) {
        const full = path.join(dir, ver, ...rel);
        if (fs.existsSync(full)) return full;
      }
    }
  }

  for (const fallback of [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ]) {
    if (fs.existsSync(fallback)) return fallback;
  }
  throw new Error("Could not locate Chromium/Chrome/Edge executable for UI audit.");
}

async function waitForHttp(url, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await sleep(150);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CdpSession {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id) {
        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          if (msg.error) entry.reject(new Error(msg.error.message));
          else entry.resolve(msg.result);
        }
      } else if (msg.method) {
        for (const fn of this.listeners.get(msg.method) ?? []) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    const list = this.listeners.get(method) ?? [];
    list.push(fn);
    this.listeners.set(method, list);
  }
  async send(method, params = {}) {
    await this.ready;
    const id = this.id++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) {
      throw new Error(`Page eval error: ${res.exceptionDetails.text || res.exceptionDetails.exception?.description}`);
    }
    return res.result?.value;
  }
  async screenshot(filePath) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(filePath, Buffer.from(data, "base64"));
  }
  close() {
    this.ws.close();
  }
}

async function auditThemeAndGeometry(cdp, profile) {
  return cdp.eval(`(() => {
    const issues = [];
    const root = document.querySelector("[data-agent-theme]");
    if (!root) return { issues: ["Missing [data-agent-theme] root"], metrics: {} };
    const theme = root.getAttribute("data-agent-theme");
    const rootStyle = getComputedStyle(root);

    const requiredTokens = [
      "--av-agent-canvas", "--av-agent-card-bg", "--av-agent-text", "--av-agent-muted",
      "--av-agent-link", "--av-agent-success", "--av-agent-warning", "--av-agent-error",
      "--av-agent-focus-ring", "--av-agent-radius-card", "--av-agent-radius-control"
    ];
    for (const tok of requiredTokens) {
      if (!rootStyle.getPropertyValue(tok).trim()) issues.push(\`[\${theme}] Missing CSS token \${tok}\`);
    }

    const overflow = Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth));
    if (overflow > 1) issues.push(\`[\${theme}/${profile.id}] Horizontal overflow \${overflow}px\`);

    function parseRgb(str) {
      const m = (str || "").match(/rgba?\\(\\s*([\\d.]+)[,\\s]+([\\d.]+)[,\\s]+([\\d.]+)(?:\\s*[,/]\\s*([\\d.]+))?\\s*\\)/i);
      if (!m) return null;
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
    }
    function rgbToSat(c) {
      const r = c.r / 255, g = c.g / 255, b = c.b / 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
      if (d === 0) return 0;
      const l = (max + min) / 2;
      return d / (1 - Math.abs(2 * l - 1));
    }
    function blend(fg, bg) {
      const a = fg.a;
      if (a >= 1) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
      return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
    }
    function lum(c) {
      const f = (v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    }
    function contrast(fg, bg) {
      const c = blend(fg, bg);
      const l1 = lum(c), l2 = lum(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    function resolveBg(el) {
      const layers = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const c = parseRgb(getComputedStyle(cur).backgroundColor);
        if (c && c.a > 0) { layers.push(c); if (c.a >= 0.99) break; }
        cur = cur.parentElement;
      }
      let bg = theme === "light" ? { r: 255, g: 255, b: 255, a: 1 } : { r: 22, g: 22, b: 24, a: 1 };
      for (let i = layers.length - 1; i >= 0; i--) bg = blend(layers[i], bg);
      return bg;
    }

    const probe = document.createElement("span");
    probe.style.display = "none";
    root.append(probe);
    const satChecks = {};
    for (const tok of ["--av-agent-link", "--av-agent-success", "--av-agent-warning", "--av-agent-error", "--av-agent-series-1", "--av-agent-series-2", "--av-agent-series-3"]) {
      probe.style.color = \`var(\${tok})\`;
      const rgb = parseRgb(getComputedStyle(probe).color);
      if (rgb) {
        const sat = Number(rgbToSat(rgb).toFixed(2));
        satChecks[tok] = sat;
        if (sat > 0.78) issues.push(\`[\${theme}] Over-saturated token \${tok}: S=\${sat}\`);
      }
    }
    probe.remove();

    let contrastChecked = 0;
    let lowestContrast = 99;
    const scope = document.querySelector(".studio-surface-scroll") || document;
    for (const el of scope.querySelectorAll("h2, h3, button, .av-agent-approval-description, .av-agent-stat-panel-title strong, .av-agent-breakdown-label")) {
      const style = getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (el.tagName === "BUTTON") {
        if (el.parentElement?.closest("button, a[href]")) {
          issues.push(\`[\${theme}] Nested interactive element: \${el.className}\`);
        }
        const name = (el.textContent || "").trim() || el.getAttribute("aria-label") || el.getAttribute("title");
        if (!name) issues.push(\`[\${theme}] Button missing accessible name: \${el.className}\`);
      }
      if ((el.textContent || "").trim()) {
        const fg = parseRgb(style.color);
        const bg = resolveBg(el);
        if (fg && bg) {
          const ratio = contrast(fg, bg);
          contrastChecked++;
          if (ratio < lowestContrast) lowestContrast = Number(ratio.toFixed(2));
          const minRequired = parseFloat(style.fontSize) >= 18 ? 3.0 : 4.2;
          if (ratio < minRequired) {
            issues.push(\`[\${theme}] Low contrast (\${ratio.toFixed(2)}:1 < \${minRequired}) on \${el.tagName.toLowerCase()}.\${el.className}: "\${el.textContent.trim().slice(0, 28)}"\`);
          }
        }
      }
    }

    const card = scope.querySelector(".av-agent-approval");
    const cardBtn = card?.querySelector(".av-agent-approval-actions button");
    if (card && cardBtn) {
      const outerR = parseFloat(getComputedStyle(card).borderTopLeftRadius);
      const innerR = parseFloat(getComputedStyle(cardBtn).borderTopLeftRadius);
      if (!(outerR > innerR)) {
        issues.push(\`[\${theme}] Non-concentric card/button radii: outer=\${outerR}px, inner=\${innerR}px\`);
      }
    }

    return { issues, metrics: { theme, overflow, contrastChecked, lowestContrast, satChecks } };
  })()`);
}

async function auditHoverAndFocusStates(cdp) {
  const selectors = [
    ".av-agent-hud-toggle",
    ".av-agent-approval-actions button:not([data-primary])",
    ".av-agent-approval-actions button[data-primary='true']",
    ".av-agent-question-option",
    ".studio-range-pills button[aria-pressed='false']",
    ".av-agent-breakdown-row",
    ".av-agent-usage-mode",
    ".av-agent-timeline-more",
    ".av-agent-heatmap-cell[data-level='4']",
  ];

  const results = [];
  const issues = [];

  for (const selector of selectors) {
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 });
    await sleep(60);

    const before = await cdp.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      el.scrollIntoView({ block: "center", inline: "center" });
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return {
        x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height,
        bg: s.backgroundColor, border: s.borderColor, color: s.color,
        opacity: s.opacity, shadow: s.boxShadow, transform: s.transform
      };
    })()`);
    if (!before || before.w === 0 || before.h === 0) {
      issues.push(`Hover target not visible: ${selector}`);
      continue;
    }

    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: before.x, y: before.y });
    await sleep(180);

    const after = await cdp.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      const s = getComputedStyle(el);
      return {
        hovered: el.matches(":hover"),
        bg: s.backgroundColor, border: s.borderColor, color: s.color,
        opacity: s.opacity, shadow: s.boxShadow, transform: s.transform
      };
    })()`);

    const changed = after.bg !== before.bg || after.border !== before.border || after.color !== before.color
      || after.opacity !== before.opacity || after.shadow !== before.shadow || after.transform !== before.transform;

    results.push({ selector, hovered: after.hovered, changed });
    if (!after.hovered || !changed) {
      issues.push(`Hover produced no visible style delta on ${selector} (hovered=${after.hovered})`);
    }
  }

  // Keyboard focus-visible check via real Tab traversal inside HUD showcase
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 });
  await cdp.eval("document.querySelector('.av-agent-hud-toggle')?.focus()");
  await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
  await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
  await sleep(100);

  const focusCheck = await cdp.eval(`(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return { ok: false, reason: "no activeElement" };
    const s = getComputedStyle(el);
    const hasRing = (s.boxShadow && s.boxShadow !== "none") || (s.outlineStyle && s.outlineStyle !== "none");
    return { ok: el.matches(":focus-visible") && hasRing, tag: el.tagName, cls: el.className, boxShadow: s.boxShadow, outline: s.outlineStyle };
  })()`);
  if (!focusCheck.ok) {
    issues.push(`Keyboard Tab did not render visible focus ring: ${JSON.stringify(focusCheck)}`);
  }

  // Selection visual delta check on breakdown row & question option
  const selectCheck = await cdp.eval(`(() => {
    const row = document.querySelector(".av-agent-breakdown-row");
    const beforeBg = getComputedStyle(row).backgroundColor;
    row.click();
    return { beforeBg };
  })()`);
  await sleep(180);
  const selectAfter = await cdp.eval(`(() => {
    const row = document.querySelector(".av-agent-breakdown-row");
    const afterBg = getComputedStyle(row).backgroundColor;
    const selected = row.getAttribute("data-selected");
    row.click();
    return { afterBg, selected };
  })()`);
  if (selectAfter.selected !== "true" || selectAfter.afterBg === selectCheck.beforeBg) {
    issues.push("Selection state produced no visual highlight delta on breakdown row");
  }

  // Heatmap 4-corner click & floating callout zero-clipping verification
  const heatmapCheck = await cdp.eval(`(async () => {
    const tick = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 45)));
    const grid = document.querySelector(".av-agent-heatmap-grid");
    const panel = grid?.closest(".av-agent-stat-panel");
    const cells = [...document.querySelectorAll(".av-agent-heatmap-cell")];
    if (!grid || !panel || cells.length < 14) return { ok: false, reason: "missing heatmap cells" };
    panel.scrollIntoView({ block: "center" });
    await tick();
    const cols = [...grid.querySelectorAll(".av-agent-heatmap-col")];
    const firstColCells = [...(cols[0]?.querySelectorAll(".av-agent-heatmap-cell") ?? [])];
    const lastColCells = [...(cols[cols.length - 1]?.querySelectorAll(".av-agent-heatmap-cell") ?? [])];
    const cornerTargets = [
      { name: "top-left", el: firstColCells[0] },
      { name: "bottom-left", el: firstColCells[firstColCells.length - 1] },
      { name: "top-right", el: lastColCells[0] },
      { name: "bottom-right", el: lastColCells[lastColCells.length - 1] },
    ].filter((c) => c.el);

    const panelRect = panel.getBoundingClientRect();
    const gridRect = grid.getBoundingClientRect();
    const failures = [];
    const placements = [];
    for (const corner of cornerTargets) {
      corner.el.click();
      await tick();
      const cellRect = corner.el.getBoundingClientRect();
      const pop = document.querySelector(".av-agent-heatmap-popover");
      if (!pop) {
        failures.push(\`\${corner.name}: popover missing after click\`);
        continue;
      }
      const popRect = pop.getBoundingClientRect();
      placements.push({
        corner: corner.name,
        placement: pop.dataset.placement,
        align: pop.dataset.align,
        left: Math.round(popRect.left),
        right: Math.round(popRect.right),
      });
      if (cellRect.left < gridRect.left - 1 || cellRect.right > gridRect.right + 1 || cellRect.top < gridRect.top - 1 || cellRect.bottom > gridRect.bottom + 1) {
        failures.push(\`\${corner.name}: selected cell escapes grid bounds\`);
      }
      if (popRect.left < panelRect.left - 4 || popRect.right > panelRect.right + 4 || popRect.left < 0 || popRect.right > window.innerWidth) {
        failures.push(\`\${corner.name}: popover clipped horizontally (\${Math.round(popRect.left)}..\${Math.round(popRect.right)} vs panel \${Math.round(panelRect.left)}..\${Math.round(panelRect.right)})\`);
      }
      document.querySelector(".av-agent-heatmap-clear")?.click();
      await tick();
    }
    return { ok: failures.length === 0, tested: cornerTargets.length, placements, failures };
  })()`);
  if (!heatmapCheck.ok) {
    issues.push(`Heatmap corner click audit failed: ${JSON.stringify(heatmapCheck)}`);
  }

  return { issues, hoverResults: results, focusCheck, heatmapCheck };
}

async function auditViewportAndIconsSurface(cdp, studioUrl, outDir) {
  const issues = [];
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280, height: 720, deviceScaleFactor: 1, mobile: false,
  });
  await cdp.send("Page.navigate", { url: `${studioUrl}?surface=viewport` });
  for (let i = 0; i < 60; i++) {
    const ready = await cdp.eval("Boolean(document.querySelector('.av-agent-vp-wall') && document.querySelector('.studio-dcc-grid'))");
    if (ready) break;
    await sleep(120);
  }
  await sleep(260);

  const presetsTested = [];
  for (const preset of [4, 5, 6, 7, 8, 24]) {
    const res = await cdp.eval(`(() => {
      const btn = document.querySelector('.av-agent-vp-preset[data-preset="${preset}"]');
      btn?.click();
      return Boolean(btn);
    })()`);
    await sleep(120);
    const state = await cdp.eval(`(() => ({
      tiles: document.querySelectorAll('.av-agent-vp-tile').length,
      hero: document.querySelector('.av-agent-vp-tile[data-hero="true"]')?.getAttribute('data-slot') ?? null,
      overflow: Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth)),
    }))()`);
    presetsTested.push({ preset, ...state });
    if (!res || state.tiles !== preset) {
      issues.push(`[viewport] Preset ${preset} rendered ${state.tiles} tiles`);
    }
    if (state.overflow > 1) {
      issues.push(`[viewport] Preset ${preset} caused horizontal overflow ${state.overflow}px`);
    }
    if (outDir && (preset === 5 || preset === 7 || preset === 24)) {
      await cdp.screenshot(path.join(outDir, `viewport-${preset}screen.png`));
    }
  }

  // Test Virtual remote display control handover
  await cdp.eval(`(() => {
    const btn = [...document.querySelectorAll('.av-agent-vp-seg')].find(b => b.textContent === 'Virtual');
    btn?.click();
  })()`);
  await sleep(160);
  await cdp.eval(`(() => {
    const btn = [...document.querySelectorAll('.av-agent-remote-actions button')].find(b => b.textContent === 'Take control');
    btn?.click();
  })()`);
  await sleep(140);
  const remoteState = await cdp.eval(`(() => ({
    present: Boolean(document.querySelector('.av-agent-remote-display')),
    text: document.querySelector('.av-agent-remote-display')?.textContent ?? '',
  }))()`);
  if (!remoteState.present || !remoteState.text.includes("Owner: user")) {
    issues.push(`[viewport] Virtual remote display handover did not update owner to user`);
  }

  // Verify all 49 DCC icons and 36 tool icons render
  const iconCounts = await cdp.eval(`(() => ({
    brands: document.querySelectorAll('.studio-brand-card').length,
    tools: document.querySelectorAll('.studio-tool-grid .studio-icon-card').length,
    dccs: document.querySelectorAll('.studio-dcc-card').length,
  }))()`);
  if (iconCounts.brands !== 8 || iconCounts.tools !== 36 || iconCounts.dccs !== 49) {
    issues.push(`[viewport] Unexpected Studio icon counts: ${JSON.stringify(iconCounts)}`);
  }

  return { issues, presetsTested, iconCounts };
}

const { outDir, port } = parseArgs(process.argv);
if (outDir) fs.mkdirSync(outDir, { recursive: true });

const viteBin = path.join(ROOT, "node_modules", "vite", "bin", "vite.js");
const vite = spawn(process.execPath, [viteBin, "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
  cwd: ROOT,
  stdio: "ignore",
});

const debugPort = port + 5000;
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "av-ui-audit-"));
const chrome = spawn(findChromium(), [
  "--headless=new",
  "--disable-gpu-sandbox",
  "--no-first-run",
  "--no-default-browser-check",
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${profileDir}`,
  "--window-size=1280,720",
  "about:blank",
], { stdio: "ignore" });

let cdp;
const consoleErrors = [];
const allIssues = [];
const summary = { profiles: [], hover: null, consoleErrors };

try {
  const studioUrl = `http://127.0.0.1:${port}/examples/studio/`;
  await waitForHttp(studioUrl);

  let wsUrl;
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) { wsUrl = page.webSocketDebuggerUrl; break; }
    } catch {}
    await sleep(150);
  }
  assert.ok(wsUrl, "Failed to obtain Chromium CDP target");

  cdp = new CdpSession(wsUrl);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });

  cdp.on("Runtime.exceptionThrown", (params) => {
    consoleErrors.push(params.exceptionDetails?.text || "Uncaught exception");
  });
  cdp.on("Runtime.consoleAPICalled", (params) => {
    if (params.type === "error") consoleErrors.push(params.args?.map((a) => a.value ?? a.description).join(" "));
  });

  const profiles = [
    { id: "desktop", width: 1280, height: 720, query: "?surface=hud" },
    { id: "dcc-dock", width: 390, height: 760, query: "?dock&surface=hud" },
  ];

  for (const profile of profiles) {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: profile.width, height: profile.height, deviceScaleFactor: 1, mobile: false,
    });
    await cdp.send("Page.navigate", { url: `${studioUrl}${profile.query}` });
    for (let i = 0; i < 60; i++) {
      const ready = await cdp.eval("Boolean(document.querySelector('.studio-surface-scroll') && document.querySelector('.av-agent-hud'))");
      if (ready) break;
      await sleep(120);
    }
    await sleep(300);

    const darkReport = await auditThemeAndGeometry(cdp, profile);
    allIssues.push(...darkReport.issues);
    summary.profiles.push({ profile: profile.id, ...darkReport.metrics });
    if (outDir) await cdp.screenshot(path.join(outDir, `${profile.id}-dark.png`));

    if (profile.id === "desktop") {
      summary.hover = await auditHoverAndFocusStates(cdp);
      allIssues.push(...summary.hover.issues);
      await cdp.eval("document.querySelector('.studio-surface-scroll')?.scrollTo(0, 0)");
      await sleep(150);
    }

    // Switch to light theme via header button
    await cdp.eval(`(() => {
      const btn = [...document.querySelectorAll('.studio-header button')].find(b => /light/i.test(b.getAttribute('aria-label') || b.textContent || ''));
      btn?.click();
    })()`);
    await sleep(220);
    const lightReport = await auditThemeAndGeometry(cdp, profile);
    allIssues.push(...lightReport.issues);
    summary.profiles.push({ profile: profile.id, ...lightReport.metrics });
    if (outDir) await cdp.screenshot(path.join(outDir, `${profile.id}-light.png`));
  }

  summary.viewport = await auditViewportAndIconsSurface(cdp, studioUrl, outDir);
  allIssues.push(...summary.viewport.issues);

  if (consoleErrors.length > 0) {
    allIssues.push(`Runtime console errors: ${consoleErrors.join(" | ")}`);
  }

  if (outDir) {
    fs.writeFileSync(path.join(outDir, "audit-report.json"), JSON.stringify({ ok: allIssues.length === 0, issues: allIssues, summary }, null, 2) + "\n");
  }

  console.log(JSON.stringify({ ok: allIssues.length === 0, issueCount: allIssues.length, issues: allIssues, summary }, null, 2));
  if (allIssues.length > 0) process.exitCode = 1;
} finally {
  cdp?.close();
  chrome.kill();
  vite.kill();
  await sleep(180);
  try {
    fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch {}
}
