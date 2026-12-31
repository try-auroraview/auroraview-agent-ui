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

// Dedicated subpaths with no workspace imports.
const standalone = new Set(["src/agent-markdown.tsx", "src/ui-audit.ts"]);

const registry = JSON.parse(readFileSync(resolve(root, "registry.json"), "utf8"));
const registered = new Set(registry.items.flatMap((item) => item.files.map((file) => file.path)));

// Installing the block must also bring every relative TS and CSS import.
for (const item of registry.items) {
  const paths = new Set(item.files.map(file => file.path));
  for (const path of paths) {
    if (!path.startsWith("src/")) continue;
    const text = readFileSync(resolve(root, path), "utf8");
    const localImports = /(?:from\s+|import\s*\(\s*|@import\s+)["']\.\/([^"']+)["']/g;
    for (const [, specifier] of text.matchAll(localImports)) {
      const name = "src/" + specifier.replace(/\.js$/, ".ts");
      assert(paths.has(name) || paths.has(name + "x"), `${item.name}: ${path} needs ${specifier}`);
    }
  }
}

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
  if (!standalone.has(rel)) {
    assert.ok(registered.has(rel), `${rel}: missing from registry.json`);
  }
}

console.log(`Boundary checks passed for ${files.length} source files.`);
