import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import React, { act } from "react";
import { mount } from "./dom.mjs";
import {
  AGENT_DEFAULT_UI_CONFIG,
  AGENT_PALETTE_PRESETS,
  AGENT_SKIN_PRESETS,
  AgentAppearancePanel,
  AgentThemeProvider,
  useAgentUiConfig,
} from "../dist/theme-config.js";
import { useOverlayOcclusion } from "../dist/overlay-context.js";
import {
  CompositionBoundary,
  editsText,
  formatElapsedDuration,
} from "../dist/input-boundary.js";
import {
  computeContrastRatioUnrounded,
  parseCssColor,
} from "../dist/ui-audit.js";

test("preset metadata covers all skins, palettes, and defaults", () => {
  assert.deepEqual(AGENT_DEFAULT_UI_CONFIG, {
    theme: "dark",
    palette: "neutral",
    skin: "minimal",
    density: "comfortable",
    radius: "medium",
    weight: "450",
    decoration: "none",
    activityMode: "cards",
  });
  assert.deepEqual(
    AGENT_SKIN_PRESETS.map((preset) => preset.id),
    ["minimal", "studio", "claude", "graphite", "compact-td", "editorial"],
  );
  for (const skin of AGENT_SKIN_PRESETS) {
    assert.ok(skin.label.length > 0);
    assert.ok(skin.description.length > 0);
    assert.match(skin.previewAccent, /^#[0-9a-fA-F]{6}$/);
  }
  assert.deepEqual(
    AGENT_PALETTE_PRESETS.map((preset) => preset.id),
    ["neutral", "warm", "cool", "high-contrast"],
  );
  for (const palette of AGENT_PALETTE_PRESETS) {
    assert.equal(palette.darkSwatches.length, 3);
    assert.equal(palette.lightSwatches.length, 3);
  }
});

test("useAgentUiConfig falls back safely to defaults outside a provider", () => {
  let observed = null;
  function Probe() {
    observed = useAgentUiConfig();
    return null;
  }
  mount(Probe);
  assert.deepEqual(observed, AGENT_DEFAULT_UI_CONFIG);
});

test("AgentThemeProvider sets all data-agent-* attributes, optional dock, and wrapper tag", () => {
  const { container, render } = mount(AgentThemeProvider, {
    as: "section",
    className: "custom-shell",
    config: {
      theme: "light",
      palette: "warm",
      skin: "claude",
      density: "spacious",
      radius: "soft",
      weight: "500",
      decoration: "constellation",
      activityMode: "trace",
      dock: "bottom",
    },
    children: React.createElement("span", null, "Body"),
  });

  const root = container.firstElementChild;
  assert.equal(root.tagName, "SECTION");
  assert.ok(root.classList.contains("av-agent-theme-root"));
  assert.ok(root.classList.contains("custom-shell"));
  assert.equal(root.dataset.agentTheme, "light");
  assert.equal(root.dataset.agentPalette, "warm");
  assert.equal(root.dataset.agentSkin, "claude");
  assert.equal(root.dataset.agentDensity, "spacious");
  assert.equal(root.dataset.agentRadius, "soft");
  assert.equal(root.dataset.agentWeight, "500");
  assert.equal(root.dataset.agentDecoration, "constellation");
  assert.equal(root.dataset.agentActivityMode, "trace");
  assert.equal(root.dataset.dccDock, "bottom");

  render({
    config: { theme: "dark" },
    children: React.createElement("span", null, "Reset"),
  });
  const updated = container.firstElementChild;
  assert.equal(updated.tagName, "DIV");
  assert.equal(updated.dataset.agentTheme, "dark");
  assert.equal(updated.dataset.agentPalette, "neutral");
  assert.equal(updated.dataset.agentSkin, "minimal");
  assert.equal(updated.hasAttribute("data-dcc-dock"), false);
});

test("AgentThemeProvider merges nested providers and filters unsafe custom tokens", () => {
  let innerConfig = null;
  function Probe() {
    innerConfig = useAgentUiConfig();
    return React.createElement("div", { id: "probe" }, innerConfig.skin);
  }

  function Tree() {
    return React.createElement(
      AgentThemeProvider,
      {
        config: {
          theme: "light",
          palette: "cool",
          skin: "studio",
          density: "compact",
          dock: "left",
          tokens: {
            "--av-agent-accent": "#2563eb",
            "--outer-token": "12px",
            background: "red",
            position: "fixed",
          },
        },
      },
      React.createElement(
        AgentThemeProvider,
        {
          config: {
            skin: "editorial",
            radius: "sharp",
            tokens: {
              "--av-agent-accent": "#0ea5e9",
              "--inner-token": "24px",
              color: "magenta",
              "--bad;injection": "1px",
            },
          },
        },
        React.createElement(Probe),
      ),
    );
  }

  const { container } = mount(Tree);
  const outer = container.firstElementChild;
  const inner = outer.firstElementChild;

  // Outer inherits defaults and ignores unsafe inline properties.
  assert.equal(outer.style.getPropertyValue("--av-agent-accent"), "#2563eb");
  assert.equal(outer.style.getPropertyValue("--outer-token"), "12px");
  assert.equal(outer.style.background, "");
  assert.equal(outer.style.position, "");

  // Inner merges parent context + overrides cleanly.
  assert.equal(inner.dataset.agentTheme, "light");
  assert.equal(inner.dataset.agentPalette, "cool");
  assert.equal(inner.dataset.agentSkin, "editorial");
  assert.equal(inner.dataset.agentDensity, "compact");
  assert.equal(inner.dataset.agentRadius, "sharp");
  assert.equal(inner.dataset.dccDock, "left");
  assert.equal(inner.style.getPropertyValue("--av-agent-accent"), "#0ea5e9");
  assert.equal(inner.style.getPropertyValue("--outer-token"), "12px");
  assert.equal(inner.style.getPropertyValue("--inner-token"), "24px");
  assert.equal(inner.style.color, "");
  assert.equal(inner.style.getPropertyValue("--bad;injection"), "");

  assert.deepEqual(innerConfig, {
    theme: "light",
    palette: "cool",
    skin: "editorial",
    density: "compact",
    radius: "sharp",
    weight: "450",
    decoration: "none",
    activityMode: "cards",
    dock: "left",
    tokens: {
      "--av-agent-accent": "#0ea5e9",
      "--outer-token": "12px",
      "--inner-token": "24px",
    },
  });
});

test("AgentThemeProvider wires onOcclusionChange through useOverlayOcclusion", () => {
  const events = [];
  function OverlayChild({ open }) {
    useOverlayOcclusion(open);
    return React.createElement("div", null, open ? "open" : "closed");
  }

  function Harness({ open }) {
    return React.createElement(
      AgentThemeProvider,
      {
        onOcclusionChange: (occluded, count) => events.push([occluded, count]),
      },
      React.createElement(OverlayChild, { open }),
    );
  }

  const { render, unmount } = mount(Harness, { open: false });
  assert.deepEqual(events, []);

  render({ open: true });
  assert.deepEqual(events, [[true, 1]]);

  render({ open: false });
  assert.deepEqual(events, [
    [true, 1],
    [false, 0],
  ]);

  render({ open: true });
  unmount();
  assert.deepEqual(events, [
    [true, 1],
    [false, 0],
    [true, 1],
    [false, 0],
  ]);
});

test("AgentAppearancePanel renders all controls and emits exact onChange patches and reset", () => {
  const patches = [];
  let resetCalls = 0;

  const { container, render } = mount(AgentAppearancePanel, {
    value: {
      theme: "dark",
      palette: "neutral",
      skin: "minimal",
      density: "comfortable",
      radius: "medium",
      activityMode: "cards",
      decoration: "none",
    },
    onChange: (patch) => patches.push(patch),
    onReset: () => {
      resetCalls += 1;
    },
  });

  // Semantic structure and visual swatch counts.
  assert.ok(container.querySelector("section.av-agent-appearance-panel"));
  assert.equal(container.querySelectorAll("fieldset.av-agent-appearance-group").length, 7);
  assert.equal(container.querySelectorAll('[data-group="palette"] button').length, 4);
  assert.equal(container.querySelectorAll(".av-agent-appearance-swatch").length, 12);
  assert.equal(container.querySelectorAll('[data-group="skin"] button').length, 6);

  // Active aria-pressed state reflects current value.
  assert.equal(
    container.querySelector('[data-group="theme"] [data-option="dark"]').getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    container.querySelector('[data-group="theme"] [data-option="light"]').getAttribute("aria-pressed"),
    "false",
  );

  // Click each control group and check emitted patch payloads.
  const clicks = [
    ['[data-group="theme"] [data-option="light"]', { theme: "light" }],
    ['[data-group="palette"] [data-option="warm"]', { palette: "warm" }],
    ['[data-group="skin"] [data-option="claude"]', { skin: "claude" }],
    ['[data-group="skin"] [data-option="compact-td"]', { skin: "compact-td" }],
    ['[data-group="density"] [data-option="compact"]', { density: "compact" }],
    ['[data-group="radius"] [data-option="sharp"]', { radius: "sharp" }],
    ['[data-group="activityMode"] [data-option="trace"]', { activityMode: "trace" }],
    ['[data-group="decoration"] [data-option="constellation"]', { decoration: "constellation" }],
  ];

  for (const [selector, expected] of clicks) {
    patches.length = 0;
    const button = container.querySelector(selector);
    assert.ok(button, `Expected button for ${selector}`);
    act(() => button.click());
    assert.deepEqual(patches, [expected]);
  }

  // Reset button invokes onReset.
  const resetBtn = container.querySelector(".av-agent-appearance-reset");
  assert.ok(resetBtn);
  act(() => resetBtn.click());
  assert.equal(resetCalls, 1);

  // Optional sections can be hidden and labels customized.
  render({
    value: { theme: "light", palette: "cool", skin: "editorial" },
    onChange: () => {},
    showActivityMode: false,
    showDecoration: false,
    labels: { heading: "Workspace Style", themeLight: "Day" },
  });
  assert.equal(container.querySelector('[data-group="activityMode"]'), null);
  assert.equal(container.querySelector('[data-group="decoration"]'), null);
  assert.equal(container.querySelector(".av-agent-appearance-reset"), null);
  assert.equal(container.querySelector(".av-agent-appearance-title").textContent, "Workspace Style");
  assert.equal(
    container.querySelector('[data-group="theme"] [data-option="light"]').textContent,
    "Day",
  );
  assert.equal(
    container.querySelector('[data-group="theme"] [data-option="light"]').getAttribute("aria-pressed"),
    "true",
  );
});

test("input-boundary: editsText classifies text-editing keys vs host shortcuts", () => {
  const key = (overrides) => ({
    key: "",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    timeStamp: 0,
    isComposing: false,
    keyCode: 0,
    ...overrides,
  });

  // Printable characters and text editing keys edit text.
  assert.equal(editsText(key({ key: "a" })), true);
  assert.equal(editsText(key({ key: "中" })), true);
  assert.equal(editsText(key({ key: "Backspace" })), true);
  assert.equal(editsText(key({ key: "Delete" })), true);
  assert.equal(editsText(key({ key: "Enter" })), true);
  assert.equal(editsText(key({ key: "ArrowLeft" })), true);
  assert.equal(editsText(key({ key: "Home" })), true);
  assert.equal(editsText(key({ key: "Space" })), true);

  // IME composing always edits text.
  assert.equal(editsText(key({ key: "Process", isComposing: true })), true);
  assert.equal(editsText(key({ key: "Process", keyCode: 229 })), true);

  // Standard clipboard / undo / selection shortcuts edit text.
  assert.equal(editsText(key({ key: "c", ctrlKey: true })), true);
  assert.equal(editsText(key({ key: "V", metaKey: true })), true);
  assert.equal(editsText(key({ key: "z", ctrlKey: true })), true);
  assert.equal(editsText(key({ key: "Backspace", metaKey: true })), true);

  // Host shortcuts & non-editing keys do not edit text.
  assert.equal(editsText(key({ key: "s", ctrlKey: true })), false);
  assert.equal(editsText(key({ key: "k", metaKey: true })), false);
  assert.equal(editsText(key({ key: "a", ctrlKey: true, altKey: true })), false);
  assert.equal(editsText(key({ key: "a", altKey: true })), false);
  assert.equal(editsText(key({ key: "Escape" })), false);
  assert.equal(editsText(key({ key: "Tab" })), false);
  assert.equal(editsText(key({ key: "F5" })), false);
});

test("input-boundary: CompositionBoundary distinguishes candidate, <32ms committed Enter, and ordinary keys", () => {
  const evt = (overrides) => ({
    key: "Enter",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    timeStamp: 1000,
    isComposing: false,
    keyCode: 13,
    ...overrides,
  });

  const boundary = new CompositionBoundary();

  // Ordinary Enter before any composition.
  assert.equal(boundary.key(evt({ timeStamp: 100 })), "ordinary");

  // Active IME composition reports candidate.
  boundary.start();
  assert.equal(boundary.key(evt({ timeStamp: 200 })), "candidate");
  assert.equal(boundary.key(evt({ timeStamp: 205, isComposing: true })), "candidate");
  assert.equal(boundary.key(evt({ timeStamp: 210, keyCode: 229 })), "candidate");

  // Trailing Enter within <32ms of compositionend is consumed once as committed.
  boundary.finish(1000);
  assert.equal(boundary.key(evt({ timeStamp: 1015 })), "committed");
  // Next Enter immediately after is already released -> ordinary.
  assert.equal(boundary.key(evt({ timeStamp: 1020 })), "ordinary");

  // Enter at >=32ms after compositionend is ordinary.
  boundary.start();
  boundary.finish(2000);
  assert.equal(boundary.key(evt({ timeStamp: 2032 })), "ordinary");

  boundary.start();
  boundary.finish(3000);
  assert.equal(boundary.key(evt({ timeStamp: 3100 })), "ordinary");

  // Non-Enter key within <32ms is ordinary and releases boundary.
  boundary.start();
  boundary.finish(4000);
  assert.equal(boundary.key(evt({ key: "a", timeStamp: 4005 })), "ordinary");
  assert.equal(boundary.key(evt({ key: "Enter", timeStamp: 4010 })), "ordinary");

  // reset() clears active composition.
  boundary.start();
  boundary.reset();
  assert.equal(boundary.key(evt({ timeStamp: 5000 })), "ordinary");
});

test("input-boundary: formatElapsedDuration formats sub-minute and minute durations calmly", () => {
  assert.equal(formatElapsedDuration(-50), "0.0s");
  assert.equal(formatElapsedDuration(Number.NaN), "0.0s");
  assert.equal(formatElapsedDuration(0), "0.0s");
  assert.equal(formatElapsedDuration(400), "0.4s");
  assert.equal(formatElapsedDuration(9_900), "9.9s");
  assert.equal(formatElapsedDuration(10_000), "10s");
  assert.equal(formatElapsedDuration(42_400), "42s");
  assert.equal(formatElapsedDuration(60_000), "1m 00s");
  assert.equal(formatElapsedDuration(65_000), "1m 05s");
  assert.equal(formatElapsedDuration(125_000), "2m 05s");
});

test("themes.css defines semantic tokens, specialist roles, palettes, densities, radii, weights, and motion", () => {
  const css = readFileSync(new URL("../src/themes.css", import.meta.url), "utf8");

  // Existing dark/light blocks remain intact with required semantic tokens.
  for (const theme of ["dark", "light"]) {
    const block =
      new RegExp(`\\[data-agent-theme="${theme}"\\]\\s*\\{([\\s\\S]*?)\\}`).exec(css)?.[1] ?? "";
    for (const token of [
      "--av-agent-code-bg:",
      "--av-agent-link:",
      "--av-agent-text:",
      "--av-agent-surface-elevated:",
      "--av-agent-overlay-bg:",
      "--av-agent-overlay-shadow:",
      "--av-agent-success:",
      "--av-agent-warning:",
      "--av-agent-info:",
      "--av-agent-badge-bg:",
      "--av-agent-input-bg:",
    ]) {
      assert.ok(block.includes(token), `Missing ${token} in [data-agent-theme="${theme}"]`);
    }
  }

  // 8 DCC Studio specialist role tokens.
  for (const roleToken of [
    "--av-agent-role-lead: #16b9e6;",
    "--av-agent-role-model: #3b82f6;",
    "--av-agent-role-rig: #8b5cf6;",
    "--av-agent-role-skin: #10b981;",
    "--av-agent-role-anim: #f43f5e;",
    "--av-agent-role-param: #f59e0b;",
    "--av-agent-role-lookdev: #f97316;",
    "--av-agent-role-code: #ec4899;",
  ]) {
    assert.ok(css.includes(roleToken), `Missing specialist role token ${roleToken}`);
  }

  // Palette overrides for dark & light.
  for (const palette of ["warm", "cool", "high-contrast"]) {
    assert.match(css, new RegExp(`\\[data-agent-theme="dark"\\]\\[data-agent-palette="${palette}"\\]`));
    assert.match(css, new RegExp(`\\[data-agent-theme="light"\\]\\[data-agent-palette="${palette}"\\]`));
  }

  // Density, radius, font weight, and reduced-motion rules.
  for (const density of ["compact", "comfortable", "spacious"]) {
    assert.match(css, new RegExp(`\\[data-agent-density="${density}"\\]`));
  }
  for (const radius of ["sharp", "medium", "soft"]) {
    assert.match(css, new RegExp(`\\[data-agent-radius="${radius}"\\]`));
  }
  for (const weight of ["440", "450", "500"]) {
    assert.match(css, new RegExp(`\\[data-agent-weight="${weight}"\\]`));
  }
  assert.match(css, /--av-agent-ease-out:\s*cubic-bezier\(0\.23,\s*1,\s*0\.32,\s*1\)/);
  assert.match(css, /--av-agent-dur-press:\s*100ms/);
  assert.match(css, /--av-agent-dur-hover:\s*110ms/);
  assert.match(css, /--av-agent-dur-exit:\s*110ms/);
  assert.match(css, /--av-agent-dur-focus:\s*140ms/);
  assert.match(css, /--av-agent-dur-enter:\s*180ms/);
  assert.match(css, /--av-agent-dur-panel:\s*240ms/);
  assert.match(css, /--av-agent-dur-tooltip-delay:\s*300ms/);
  assert.match(css, /--av-agent-dur-activity:\s*1\.6s/);
  assert.match(css, /--av-agent-press-scale:\s*0\.98/);
  assert.match(css, /--av-agent-enter-scale:\s*0\.985/);
  assert.match(css, /--av-agent-enter-shift:\s*4px/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test("motion contract tokens stay within measurable budgets and core surfaces avoid raw drift", () => {
  const themesCss = readFileSync(new URL("../src/themes.css", import.meta.url), "utf8");
  const reducedBlock =
    /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*\[data-agent-theme\]\s*\{([\s\S]*?)\}\s*\}/.exec(
      themesCss,
    )?.[1] ?? "";

  const motionBudgets = [
    ["--av-agent-dur-press", 80, 100, "0ms"],
    ["--av-agent-dur-hover", 90, 130, "0ms"],
    ["--av-agent-dur-exit", 90, 120, "0ms"],
    ["--av-agent-dur-focus", 100, 160, "0ms"],
    ["--av-agent-dur-enter", 140, 200, "0ms"],
    ["--av-agent-dur-panel", 220, 280, "0ms"],
    ["--av-agent-dur-tooltip-delay", 250, 350, "0ms"],
  ];

  for (const [token, minMs, maxMs, reducedValue] of motionBudgets) {
    const match = new RegExp(`${token}:\\s*([0-9.]+)ms`).exec(themesCss);
    assert.ok(match, `Missing numeric ms value for ${token}`);
    const value = Number(match[1]);
    assert.ok(value >= minMs && value <= maxMs, `${token}=${value}ms outside [${minMs}, ${maxMs}]ms`);
    assert.match(reducedBlock, new RegExp(`${token}:\\s*${reducedValue}`), `Missing reduced-motion override for ${token}`);
  }

  // Activity loop stays within 1.4-2.0s and neutralizes under reduced motion.
  const activityMatch = /--av-agent-dur-activity:\s*([0-9.]+)s/.exec(themesCss);
  assert.ok(activityMatch, "Missing --av-agent-dur-activity");
  const activitySeconds = Number(activityMatch[1]);
  assert.ok(activitySeconds >= 1.4 && activitySeconds <= 2.0, `activity=${activitySeconds}s outside [1.4, 2.0]s`);
  assert.match(reducedBlock, /--av-agent-dur-activity:\s*0ms/);

  // Spatial tokens neutralize cleanly under reduced motion.
  assert.match(reducedBlock, /--av-agent-press-scale:\s*1\b/);
  assert.match(reducedBlock, /--av-agent-enter-scale:\s*1\b/);
  assert.match(reducedBlock, /--av-agent-enter-shift:\s*0px\b/);

  // Core shared surfaces consume shared tokens instead of local hardcoded durations/scales.
  const surfaceChecks = [
    ["../src/navigation-feedback.css", /var\(--av-agent-dur-hover,\s*110ms\)/],
    ["../src/navigation-feedback.css", /var\(--av-agent-dur-focus,\s*140ms\)/],
    ["../src/ui-primitives.css", /scale\(var\(--av-agent-press-scale,\s*0\.98\)\)/],
    ["../src/ui-primitives.css", /var\(--av-agent-dur-hover,\s*110ms\)/],
    ["../src/ui-primitives.css", /var\(--av-agent-dur-focus,\s*140ms\)/],
    ["../src/ui-primitives.css", /var\(--av-agent-dur-enter,\s*180ms\)/],
    ["../src/ui-primitives.css", /var\(--av-agent-dur-activity,\s*1\.6s\)/],
    ["../src/app-shell.css", /var\(--av-agent-dur-enter,\s*180ms\)/],
    ["../src/app-shell.css", /var\(--av-agent-dur-hover,\s*110ms\)/],
    ["../src/composer-status-tray.css", /var\(--av-agent-dur-panel,\s*240ms\)/],
    ["../src/composer-status-tray.css", /var\(--av-agent-dur-hover,\s*110ms\)/],
  ];
  for (const [relPath, pattern] of surfaceChecks) {
    const css = readFileSync(new URL(relPath, import.meta.url), "utf8");
    assert.match(css, pattern, `Expected ${relPath} to match ${pattern}`);
  }
});

test("skins.css preserves existing skins and defines claude, compact-td, editorial, bottom dock, and appearance panel", () => {
  const css = readFileSync(new URL("../src/skins.css", import.meta.url), "utf8");

  for (const skin of ["minimal", "studio", "graphite", "claude", "compact-td", "editorial"]) {
    assert.match(css, new RegExp(`\\.av-agent-thread\\[data-agent-skin="${skin}"\\]`));
  }
  assert.match(css, /\.av-agent-thread\[data-agent-decoration="constellation"\]/);
  assert.match(css, /\[data-dcc-dock="bottom"\]/);
  assert.match(css, /@container\s*\(min-width:\s*560px\)/);
  assert.match(css, /\.av-agent-appearance-panel\s*\{/);
  assert.match(css, /\.av-agent-appearance-swatch\s*\{/);
  assert.match(css, /\.av-agent-appearance-skin-card\s*\{/);
  assert.match(css, /\.av-agent-appearance-panel button:focus-visible/);
});

test("themes.css aligns neutral matte tokens with pinned Artwork lock and passes unrounded WCAG 2.2 AA across all palettes", () => {
  const lock = JSON.parse(readFileSync(new URL("../packages/icons/artwork.lock.json", import.meta.url), "utf8"));
  assert.equal(lock.source, "dcc-mcp/artwork");
  assert.equal(lock.revision, "6b6e864bd9c1ca37f58436f9a176d1c01db9d7a8");
  assert.match(lock.sha256["studio/system.json"], /^[a-f0-9]{64}$/);
  assert.match(lock.sha256["studio/ui/tokens.css"], /^[a-f0-9]{64}$/);

  const css = readFileSync(new URL("../src/themes.css", import.meta.url), "utf8");
  const extractBlock = (selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const body = new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`).exec(css)?.[1] ?? "";
    const tokens = {};
    for (const line of body.split(/\r?\n/)) {
      const match = /^\s*(--av-agent-[\w-]+):\s*([^;]+);/.exec(line);
      if (match) tokens[match[1]] = match[2].trim();
    }
    return tokens;
  };

  // Neutral matte tokens match Artwork studio/ui/tokens.css contract.
  const darkNeutral = extractBlock('[data-agent-theme="dark"]');
  const lightNeutral = extractBlock('[data-agent-theme="light"]');
  assert.equal(darkNeutral["--av-agent-subtle"], "#929299");
  assert.equal(darkNeutral["--av-agent-control-border"], "#74747d");
  assert.equal(darkNeutral["--av-agent-focus-ring"], "#7da2d6");
  assert.equal(lightNeutral["--av-agent-subtle"], "#67676d");
  assert.equal(lightNeutral["--av-agent-control-border"], "#7b7b83");
  assert.equal(lightNeutral["--av-agent-focus-ring"], "#2a62b0");

  // Unrounded alpha-composited contrast across all palettes × themes × surfaces.
  const backgrounds = [
    "--av-agent-canvas",
    "--av-agent-card-bg",
    "--av-agent-input-bg",
    "--av-agent-surface-elevated",
  ];
  const foregroundChecks = [
    ["--av-agent-text", 4.5],
    ["--av-agent-muted", 4.5],
    ["--av-agent-subtle", 4.5],
    ["--av-agent-link", 4.5],
    ["--av-agent-control-border", 3.0],
    ["--av-agent-focus-border", 3.0],
    ["--av-agent-focus-ring", 3.0],
  ];

  for (const theme of ["dark", "light"]) {
    const base = extractBlock(`[data-agent-theme="${theme}"]`);
    for (const palette of ["neutral", "warm", "cool", "high-contrast"]) {
      const override = palette === "neutral" ? {} : extractBlock(`[data-agent-theme="${theme}"][data-agent-palette="${palette}"]`);
      const merged = { ...base, ...override };
      for (const [fgToken, minRatio] of foregroundChecks) {
        const fg = parseCssColor(merged[fgToken] ?? "");
        assert.ok(fg, `Unparseable foreground ${theme}/${palette} ${fgToken}=${merged[fgToken]}`);
        for (const bgToken of backgrounds) {
          const bg = parseCssColor(merged[bgToken] ?? "");
          assert.ok(bg, `Unparseable background ${theme}/${palette} ${bgToken}=${merged[bgToken]}`);
          const ratio = computeContrastRatioUnrounded(fg, bg);
          assert.ok(
            ratio >= minRatio,
            `${theme}/${palette} ${fgToken} (${merged[fgToken]}) on ${bgToken} (${merged[bgToken]}) = ${ratio.toFixed(4)} < ${minRatio}`,
          );
        }
      }
    }
  }
});
