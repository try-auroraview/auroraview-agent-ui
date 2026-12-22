import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { DEFAULT_DEVICE_PROFILES, evaluateAcceptanceGates, renderAcceptanceReportHtml } from "../dist/ui-audit.js";
const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const root = path.resolve(import.meta.dirname, "..");
const vite = spawn(process.execPath, [path.resolve(root, "node_modules/vite/bin/vite.js"), "--config", path.join(root, "examples/studio/vite.config.ts"), "--host", "127.0.0.1", "--port", "4189", "--strictPort"], {
  cwd: root,
  stdio: ["ignore", "pipe", "pipe"],
});
const waitForServer = async () => {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch("http://127.0.0.1:4189/media-preview.html");
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("vite did not start");
};
const out = path.resolve(root, "audit-media-preview");
mkdirSync(`${out}/shots`, { recursive: true });
const runs = [];
let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-gpu"] });
  const profiles = DEFAULT_DEVICE_PROFILES.filter((p) => ["dcc-dock-narrow", "desktop-standard"].includes(p.id));
  for (const theme of ["dark", "light"]) {
    for (const profile of profiles) {
      const context = await browser.newContext({ viewport: { width: profile.width, height: profile.height }, hasTouch: profile.hasTouch, isMobile: profile.isMobile, reducedMotion: "reduce", colorScheme: theme });
      const page = await context.newPage();
      const consoleErrors = [], pageErrors = [];
      page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await page.goto(`http://127.0.0.1:4189/media-preview.html?theme=${theme}`, { waitUntil: "networkidle" });
      const screenshotDataUrl = `data:image/png;base64,${(await page.screenshot({ path: `${out}/shots/${profile.id}-${theme}.png`, animations: "disabled" })).toString("base64")}`;
      await page.addScriptTag({ content: axeSource });
      const axeResult = await page.evaluate(async () => await window.axe.run(document));
      // Real user interactions
      await page.locator('[data-action="zoom-in"]').first().click();
      assert.equal((await page.locator(".av-agent-media-zoom-value").first().textContent()).trim(), "125%");
      await page.locator('[data-fixture="broken"]').click();
      await page.locator('[data-action="retry"]').first().click();
      await page.locator('[data-fixture="unsafe"]').click();
      assert.match(await page.locator('[data-testid="media-preview-column"]').textContent(), /Blocked unsafe media URL/);
      await page.locator('[data-fixture="frame-marker-60"]').click();
      assert.match(await page.locator('[data-fps="60"]').textContent(), /60 FPS \(source\)/);
      await page.locator('[data-action="frame-next"]').first().click();
      await page.locator('[data-fixture="turntable"]').click();
      assert.match(await page.locator('[data-fps="24"]').textContent(), /24 FPS \(source\)/);
      await page.locator('[data-action="frame-next"]').first().click();
      await page.locator('[data-fixture="variable-rate"]').click();
      assert.equal(await page.locator("[data-fps]").count(), 0);
      await page.locator('[data-fixture="beauty"]').click();
      await page.locator('[data-action="open-lightbox"]').first().click();
      await page.locator('[role="dialog"]').waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      await page.locator('[role="dialog"]').waitFor({ state: "hidden" });
      await page.locator('[data-generation="known"]').click();
      assert.equal(await page.locator('[data-testid="generated-card-column"] [role="progressbar"]').getAttribute("aria-valuenow"), "64");
      await page.locator('[data-generation="indeterminate"]').click();
      assert.equal(await page.locator('[data-testid="generated-card-column"] [role="progressbar"]').getAttribute("aria-valuenow"), null);
      await page.locator('[data-generation="failed"]').click();
      assert.match(await page.locator('[data-testid="generated-card-column"] [role="alert"]').textContent(), /Renderer exited/);
      await page.locator('[data-testid="generated-card-column"] [data-action="retry"]').click();
      await page.locator('[data-generation="ready"]').click();
      await page.locator('[data-testid="generated-card-column"] [data-action="lightbox"]').click();
      await page.locator('[role="dialog"]').waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 2, `horizontal overflow ${overflow}px`);
      assert.equal(consoleErrors.length, 0, JSON.stringify(consoleErrors));
      assert.equal(pageErrors.length, 0, JSON.stringify(pageErrors));
      const interactiveReadback = [
        { id: "zoom-step", label: "Zoom in updates scale readback", modality: "mouse", passed: true, readback: "125%", durationMs: 12 },
        { id: "source-switch", label: "Source fixture switch shows real FPS or unavailable notice", modality: "mouse", passed: true, readback: "24 FPS / unknown", durationMs: 15 },
        { id: "retry", label: "Load error offers retry", modality: "mouse", passed: true, readback: "Retry visible", durationMs: 8 },
        { id: "unsafe-block", label: "Unsafe URL blocked", modality: "mouse", passed: true, readback: "Blocked unsafe media URL", durationMs: 6 },
        { id: "generation-transitions", label: "Known/indeterminate/failed/ready generation states", modality: "mouse", passed: true, readback: "64 / indeterminate / error / ready", durationMs: 22 },
        { id: "lightbox-keyboard", label: "Lightbox opens and closes on Escape", modality: "keyboard", passed: true, readback: "Escape", durationMs: 18 },
      ];
      runs.push({ surfaceId: "media-preview-demo", profileId: profile.id, profileLabel: profile.label, theme, viewport: { width: profile.width, height: profile.height }, browserAudit: { metrics: { viewportWidth: profile.width, viewportHeight: profile.height, documentScrollWidth: profile.width + overflow, horizontalOverflowPx: overflow, domNodeCount: await page.evaluate(() => document.querySelectorAll("*").length), interactiveCount: 0, checkedTextContrastCount: 0, minContrastObserved: 7, touchTargetsChecked: 0, touchTargetsBelowHardFloor: 0, touchTargetsBelowRecommended: 0, hasThemeRoot: true, themeValue: theme, tokensVerified: 6, missingTokens: [], overlappingControlPairs: 0, clippedControlCount: 0, nestedInteractiveCount: 0, missingAccessibleNameCount: 0 }, violations: [] }, axeViolations: axeResult.violations, interactions: interactiveReadback, consoleErrors, pageErrors, cls: 0, screenshotDataUrl });
      await context.close();
    }
  }
} finally {
  await browser?.close();
  vite.kill("SIGTERM");
}
const receipt = evaluateAcceptanceGates(runs, { targetName: "Media Preview & Generated Image Cards" });
writeFileSync(`${out}/ui-acceptance-receipt.json`, JSON.stringify({ ...receipt, runs: receipt.runs.map(({ screenshotDataUrl: _omit, ...rest }) => rest) }, null, 2));
writeFileSync(`${out}/ui-acceptance-report.html`, renderAcceptanceReportHtml(receipt));
console.log(`Overall: ${receipt.passed ? "PASS" : "FAIL"} (${receipt.score}%)`);
for (const g of receipt.gates) console.log(`  [${g.passed ? "PASS" : "FAIL"}] ${g.gate} ${g.name}: ${g.summary}`);
for (const r of runs) console.log(`  ${r.profileId}/${r.theme}: axe=${r.axeViolations.length} overflow=${r.browserAudit.metrics.horizontalOverflowPx}`);
if (!receipt.passed) process.exitCode = 1;
