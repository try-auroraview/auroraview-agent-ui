import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const srcDir = resolve(root, "src");
const maxLines = 500;
const forbiddenImports = [
  /from\s+["']@tauri-apps\//,
  /from\s+["']node:/,
  /from\s+["'](?:fs|path|os|child_process)["']/,
];

// Pre-existing modules exceeding 500 lines before the boundary gate was added.
// New modules must stay within the limit.
const legacyOverLimit = new Set([
  "src/agent-install-panel.tsx",
  "src/app-shell.tsx",
  "src/composer-pickers.tsx",
  "src/creative-media.tsx",
  "src/data-widgets.tsx",
  "src/dcc-primitives.tsx",
  "src/deliverables.tsx",
  "src/diagrams.tsx",
  "src/index.ts",
  "src/link-protocol.tsx",
  "src/marketplace.tsx",
  "src/media-gallery.tsx",
  "src/media-preview.tsx",
  "src/navigation-feedback.tsx",
  "src/node-canvas.tsx",
  "src/onboarding.tsx",
  "src/overlays.tsx",
  "src/session-tree.tsx",
  "src/streaming-cards.tsx",
  "src/subagents.tsx",
  "src/teaching-coach.tsx",
  "src/theme-config.tsx",
  "src/thread-hub.tsx",
  "src/thread.tsx",
  "src/ui-audit.ts",
  "src/ui-primitives.tsx",
  "src/work-tracker.tsx",
]);

// Pre-existing modules not yet listed in registry.json before the boundary gate was added.
// New modules must be registered.
const legacyUnregistered = new Set([
  "src/agent-markdown.tsx",
  "src/bot-workspace.tsx",
  "src/composer-slash.tsx",
  "src/composer-status-tray.tsx",
  "src/engine-picker.tsx",
  "src/error-report.ts",
  "src/media-preview-frame.ts",
  "src/media-preview.tsx",
  "src/proactive-nudge.tsx",
  "src/ui-audit.ts",
  "src/windowed-rows.tsx",
]);

const registry = JSON.parse(readFileSync(resolve(root, "registry.json"), "utf8"));
const registered = new Set(registry.items.flatMap((item) => item.files.map((file) => file.path)));

const files = readdirSync(srcDir, { withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name))
  .map((entry) => entry.name)
  .sort();

for (const name of files) {
  const rel = `src/${name}`;
  const text = readFileSync(resolve(srcDir, name), "utf8");
  const lines = text.split(/\r?\n/).length;
  if (!legacyOverLimit.has(rel)) {
    assert.ok(lines <= maxLines, `${rel}: ${lines} lines exceeds limit of ${maxLines}`);
  }
  for (const pattern of forbiddenImports) {
    assert.ok(!pattern.test(text), `${rel}: contains forbidden host/node import matching ${pattern}`);
  }
  if (!legacyUnregistered.has(rel)) {
    assert.ok(registered.has(rel), `${rel}: missing from registry.json`);
  }
}

console.log(`Boundary checks passed for ${files.length} source files.`);
