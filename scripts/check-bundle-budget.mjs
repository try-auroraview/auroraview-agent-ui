/**
 * Consumer Tree-Shaking & Minified+Gzip Bundle Budget Gate.
 *
 * Uses Vite/Rollup in-memory lib bundling against the built ESM outputs of
 * `@auroraview/agent-ui` and `@auroraview/icons`, keeping React peer deps
 * external, to enforce:
 *   1. Strict minified + gzipped byte budgets per granular subpath
 *   2. Zero leakage of heavy dependencies (`papaparse`, `react-markdown`,
 *      `@lobehub/streamdown`, `@modelcontextprotocol/sdk`, `open-bot-avatar`)
 *      into lightweight HUD, observability, icon, or live-viewport subpaths.
 */

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "vite";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const FORBIDDEN_HEAVY_DEPS = [
  "papaparse",
  "react-markdown",
  "@lobehub/streamdown",
  "@modelcontextprotocol/sdk",
  "open-bot-avatar",
  "remark-gfm",
];

const BUDGETS = [
  {
    name: "@auroraview/agent-ui/a2ui-model",
    entry: path.join(ROOT, "dist/a2ui-model.js"),
    maxRawBytes: 5_000,
    maxGzipBytes: 2_000,
  },
  {
    name: "@auroraview/agent-ui/a2ui",
    entry: path.join(ROOT, "dist/a2ui.js"),
    maxRawBytes: 19_000,
    maxGzipBytes: 6_000,
  },
  {
    name: "@auroraview/agent-ui/surface-controls",
    entry: path.join(ROOT, "dist/surface-controls.js"),
    maxRawBytes: 15_000,
    maxGzipBytes: 5_000,
  },
  {
    name: "@auroraview/agent-ui/live-workspace-model",
    entry: path.join(ROOT, "dist/live-workspace-model.js"),
    maxRawBytes: 15_000,
    maxGzipBytes: 4_300,
  },
  {
    name: "@auroraview/agent-ui/icon-pack",
    entry: path.join(ROOT, "dist/icon-pack.js"),
    maxRawBytes: 9_500,
    maxGzipBytes: 3_800,
  },
  {
    name: "@auroraview/agent-ui/format",
    entry: path.join(ROOT, "dist/format.js"),
    maxRawBytes: 3_500,
    maxGzipBytes: 1_800,
  },
  {
    name: "@auroraview/agent-ui/hud",
    entry: path.join(ROOT, "dist/hud.js"),
    maxRawBytes: 8_500,
    maxGzipBytes: 3_200,
  },
  {
    name: "@auroraview/agent-ui/usage-meter",
    entry: path.join(ROOT, "dist/usage-meter.js"),
    maxRawBytes: 9_000,
    maxGzipBytes: 3_500,
  },
  {
    name: "@auroraview/agent-ui/observability",
    entry: path.join(ROOT, "dist/observability.js"),
    maxRawBytes: 12_000,
    maxGzipBytes: 4_500,
  },
  {
    name: "@auroraview/agent-ui/icons-catalog",
    entry: path.join(ROOT, "dist/icons-catalog.js"),
    maxRawBytes: 8_500,
    maxGzipBytes: 3_500,
  },
  {
    name: "@auroraview/agent-ui/icons",
    entry: path.join(ROOT, "dist/icons.js"),
    maxRawBytes: 30_000,
    maxGzipBytes: 9_000,
    allowBrandLockup: true,
  },
  {
    name: "@auroraview/agent-ui/remote-display",
    entry: path.join(ROOT, "dist/remote-display.js"),
    maxRawBytes: 26_000,
    maxGzipBytes: 8_200,
  },
  {
    name: "@auroraview/agent-ui/live-viewport",
    entry: path.join(ROOT, "dist/live-viewport.js"),
    maxRawBytes: 48_000,
    maxGzipBytes: 13_500,
  },
  {
    name: "@auroraview/agent-ui/browser-extras",
    entry: path.join(ROOT, "dist/browser-extras.js"),
    maxRawBytes: 14_000,
    maxGzipBytes: 4_200,
  },
  {
    name: "@auroraview/icons/catalog (standalone)",
    entry: path.join(ROOT, "packages/icons/dist/catalog.js"),
    maxRawBytes: 8_200,
    maxGzipBytes: 3_300,
  },
  {
    name: "@auroraview/icons/dcc/maya (single icon)",
    entry: path.join(ROOT, "packages/icons/dist/dcc/maya.js"),
    maxRawBytes: 1_100,
    maxGzipBytes: 600,
  },
];

const report = [];

for (const item of BUDGETS) {
  assert.ok(existsSync(item.entry), `Missing build artifact for budget check: ${item.entry}`);

  const importedExternalIds = new Set();
  const output = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: "esbuild",
      sourcemap: false,
      lib: {
        entry: item.entry,
        formats: ["es"],
        fileName: "bundle",
      },
      rollupOptions: {
        external(id) {
          if (id === "react" || id === "react-dom" || id.startsWith("react/")) return true;
          if (FORBIDDEN_HEAVY_DEPS.some((dep) => id === dep || id.startsWith(`${dep}/`))) {
            importedExternalIds.add(id);
            return true;
          }
          return false;
        },
      },
    },
  });

  const chunks = (Array.isArray(output) ? output : [output]).flatMap((o) =>
    "output" in o ? o.output.filter((c) => c.type === "chunk") : [],
  );
  assert.ok(chunks.length > 0, `No JS chunk emitted for ${item.name}`);
  const code = chunks.map((c) => c.code).join("\n");
  const rawBytes = Buffer.byteLength(code, "utf8");
  const gzipBytes = gzipSync(code, { level: 9 }).length;

  assert.equal(
    importedExternalIds.size,
    0,
    `${item.name} leaked heavy dependency imports: ${[...importedExternalIds].join(", ")}`,
  );
  for (const dep of FORBIDDEN_HEAVY_DEPS) {
    assert.ok(!code.includes(dep), `${item.name} bundled forbidden heavy dependency string: ${dep}`);
  }
  if (!item.allowBrandLockup) {
    assert.ok(!code.includes("dcc-buddy-lockup"), `${item.name} failed to tree-shake brand lockup vectors`);
  }

  assert.ok(
    rawBytes <= item.maxRawBytes,
    `${item.name}: minified ${rawBytes} B exceeds budget ${item.maxRawBytes} B`,
  );
  assert.ok(
    gzipBytes <= item.maxGzipBytes,
    `${item.name}: gzipped ${gzipBytes} B exceeds budget ${item.maxGzipBytes} B`,
  );

  report.push({
    subpath: item.name,
    rawBytes,
    gzipBytes,
    budgetGzipBytes: item.maxGzipBytes,
    headroomPct: Math.round(((item.maxGzipBytes - gzipBytes) / item.maxGzipBytes) * 100),
  });
}

console.log(JSON.stringify({ ok: true, count: report.length, bundles: report }, null, 2));
