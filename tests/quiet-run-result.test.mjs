import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";
import { createElement, act } from "react";
import { mount, window } from "./dom.mjs";
import {
  AgentQuietRunResult,
  AgentQuietRunResultList,
} from "../dist/quiet-run-result.js";
import {
  blendOverBackground,
  computeContrastRatio,
  parseCssColor,
} from "../dist/ui-audit.js";
import * as rootExports from "../dist/index.js";

const UNCHANGED_RUN = {
  id: "run-unchanged",
  taskLabel: "Nightly repo audit",
  outcome: "unchanged",
  lastCheckedLabel: "Checked 09:42",
  summary: "Nothing new",
  lastResult: "Scanned 14 packages. No outdated dependencies or security alerts.",
};

const SUPPRESSED_RUN = {
  id: "run-suppressed",
  taskLabel: "Hourly asset sync",
  outcome: "suppressed",
  lastCheckedLabel: "Checked 10:00",
  summary: "Matched last digest",
  lastResult: "Digest sha256:abc123 matched previous run. Host suppressed notification.",
};

const CHANGED_RUN = {
  id: "run-changed",
  taskLabel: "PR review monitor",
  outcome: "changed",
  lastCheckedLabel: "Checked 10:05",
  summary: "2 new review comments",
  lastResult: "Reviewer requested changes on src/quiet-run-result.tsx.",
};

test("AgentQuietRunResult and AgentQuietRunResultList export from subpath and package root", () => {
  assert.equal(rootExports.AgentQuietRunResult, AgentQuietRunResult);
  assert.equal(rootExports.AgentQuietRunResultList, AgentQuietRunResultList);
});

test("unchanged and suppressed runs render as quiet inline records without banner, toast, or nudge semantics", () => {
  for (const [item, expectedOutcomeLabel] of [
    [UNCHANGED_RUN, "No changes"],
    [SUPPRESSED_RUN, "Suppressed"],
  ]) {
    const { container } = mount(AgentQuietRunResult, { item });
    const record = container.querySelector('[data-slot="quiet-run-result"]');
    assert.ok(record);
    assert.equal(record.tagName.toLowerCase(), "article");
    assert.equal(record.getAttribute("data-outcome"), item.outcome);
    assert.equal(record.getAttribute("data-quiet"), "true");
    assert.equal(record.getAttribute("data-expanded"), "false");

    // Must not use attention-grabbing roles.
    assert.equal(container.querySelector('[role="alert"]'), null);
    assert.equal(container.querySelector('[role="status"]'), null);
    assert.equal(container.querySelector('[role="alertdialog"]'), null);
    assert.equal(container.querySelector('[data-slot="proactive-nudge-card"]'), null);
    assert.equal(container.querySelector('[data-slot="hud-alert-banner"]'), null);

    // Accessible name states task label and quiet outcome.
    const label = record.getAttribute("aria-label");
    assert.ok(label.includes(item.taskLabel));
    assert.ok(label.includes(expectedOutcomeLabel));
    assert.ok(label.includes(item.lastCheckedLabel));

    assert.equal(container.querySelector('[data-slot="quiet-run-task"]').textContent, item.taskLabel);
    assert.equal(container.querySelector('[data-slot="quiet-run-summary"]').textContent, item.summary);
    assert.equal(container.querySelector('[data-slot="quiet-run-checked"]').textContent, item.lastCheckedLabel);
    assert.equal(container.querySelector('[data-slot="quiet-run-outcome"]').textContent, expectedOutcomeLabel);

    // Details start collapsed.
    const details = container.querySelector('[data-slot="quiet-run-details"]');
    assert.ok(details);
    assert.equal(details.hidden, true);

    // No intent callbacks -> actions omitted.
    assert.equal(container.querySelector('[data-slot="quiet-run-actions"]'), null);
  }
});

test("changed run delegates to host renderChanged attention surface when provided", () => {
  const { container, render } = mount(AgentQuietRunResult, {
    item: CHANGED_RUN,
    renderChanged: (item) =>
      createElement("div", { role: "alert", "data-slot": "host-banner" }, `${item.taskLabel}: ${item.summary}`),
  });

  const banner = container.querySelector('[data-slot="host-banner"]');
  assert.ok(banner);
  assert.equal(banner.getAttribute("role"), "alert");
  assert.match(banner.textContent, /PR review monitor: 2 new review comments/);
  assert.equal(container.querySelector('[data-slot="quiet-run-result"]'), null);

  // Without renderChanged, renders an inline non-quiet record without raising an alert/toast.
  render({ item: CHANGED_RUN });
  const record = container.querySelector('[data-slot="quiet-run-result"]');
  assert.ok(record);
  assert.equal(record.getAttribute("data-outcome"), "changed");
  assert.equal(record.getAttribute("data-quiet"), "false");
  assert.equal(container.querySelector('[role="alert"]'), null);
  assert.equal(container.querySelector('[data-slot="quiet-run-outcome"]').textContent, "Updated");
});

test("missing or blank optional lastCheckedLabel and lastResult are omitted without inventing data", () => {
  const { container } = mount(AgentQuietRunResult, {
    item: {
      id: "run-min",
      taskLabel: "Cache integrity check",
      outcome: "unchanged",
      lastCheckedLabel: "   ",
      summary: "",
      lastResult: "   ",
    },
  });

  assert.equal(container.querySelector('[data-slot="quiet-run-checked"]'), null);
  assert.equal(container.querySelector('[data-slot="quiet-run-toggle"]'), null);
  assert.equal(container.querySelector('[data-slot="quiet-run-details"]'), null);
  assert.equal(container.querySelector('[data-slot="quiet-run-summary"]').textContent, "Nothing new");
  assert.doesNotMatch(container.textContent, /\d{2}:\d{2}|ago/i);
});

test("uncontrolled and controlled expansion reveals the last result and keeps keyboard semantics", () => {
  const changes = [];
  const { container, render } = mount(AgentQuietRunResult, {
    item: UNCHANGED_RUN,
    onExpandedChange: (expanded, item) => changes.push([expanded, item.id]),
  });

  const toggle = container.querySelector('[data-slot="quiet-run-toggle"]');
  const details = container.querySelector('[data-slot="quiet-run-details"]');
  assert.equal(toggle.getAttribute("type"), "button");
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  assert.equal(toggle.getAttribute("aria-controls"), details.id);
  assert.ok(toggle.getAttribute("aria-label").includes("No changes"));
  assert.ok(toggle.getAttribute("aria-label").includes("Show last result"));

  toggle.focus();
  assert.equal(window.document.activeElement, toggle);

  act(() => {
    toggle.click();
  });
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  assert.equal(details.hidden, false);
  assert.match(details.textContent, /Scanned 14 packages/);
  assert.ok(toggle.getAttribute("aria-label").includes("Hide last result"));
  assert.deepEqual(changes, [[true, "run-unchanged"]]);

  // Controlled mode keeps host in charge.
  render({
    item: {
      ...UNCHANGED_RUN,
      lastResultContent: createElement("code", { "data-slot": "custom-result" }, "OK (0 diffs)"),
    },
    expanded: false,
    onExpandedChange: (expanded, item) => changes.push([expanded, item.id]),
  });
  assert.equal(container.querySelector('[data-slot="quiet-run-details"]').hidden, true);

  act(() => {
    container.querySelector('[data-slot="quiet-run-toggle"]').click();
  });
  // Still collapsed until host updates prop.
  assert.equal(container.querySelector('[data-slot="quiet-run-details"]').hidden, true);
  assert.deepEqual(changes, [
    [true, "run-unchanged"],
    [true, "run-unchanged"],
  ]);

  render({
    item: {
      ...UNCHANGED_RUN,
      lastResultContent: createElement("code", { "data-slot": "custom-result" }, "OK (0 diffs)"),
    },
    expanded: true,
  });
  assert.equal(container.querySelector('[data-slot="quiet-run-details"]').hidden, false);
  assert.equal(container.querySelector('[data-slot="custom-result"]').textContent, "OK (0 diffs)");
});

test("action intents emit inspect, open_details, and dismiss without mutating outcome, and disabled blocks them", () => {
  const calls = [];
  const intents = [];
  const { container, render } = mount(AgentQuietRunResult, {
    item: UNCHANGED_RUN,
    defaultExpanded: true,
    onInspect: (item) => calls.push(["inspect", item.id]),
    onOpenDetails: (item) => calls.push(["open_details", item.id]),
    onDismiss: (item) => calls.push(["dismiss", item.id]),
    onIntent: (intent, item) => intents.push([intent, item.id]),
  });

  const inspectBtn = container.querySelector('[data-slot="quiet-run-action-inspect"]');
  const openBtn = container.querySelector('[data-slot="quiet-run-action-open-details"]');
  const dismissBtn = container.querySelector('[data-slot="quiet-run-action-dismiss"]');

  for (const btn of [inspectBtn, openBtn, dismissBtn]) {
    assert.equal(btn.getAttribute("type"), "button");
    assert.ok(btn.getAttribute("aria-label").includes(UNCHANGED_RUN.taskLabel));
    btn.focus();
    assert.equal(window.document.activeElement, btn);
  }

  act(() => {
    inspectBtn.click();
    openBtn.click();
    dismissBtn.click();
  });

  assert.deepEqual(calls, [
    ["inspect", "run-unchanged"],
    ["open_details", "run-unchanged"],
    ["dismiss", "run-unchanged"],
  ]);
  assert.deepEqual(intents, [
    ["inspect", "run-unchanged"],
    ["open_details", "run-unchanged"],
    ["dismiss", "run-unchanged"],
  ]);
  assert.equal(
    container.querySelector('[data-slot="quiet-run-result"]').getAttribute("data-outcome"),
    "unchanged",
  );

  // Disabled state blocks toggle and intent actions.
  render({
    item: { ...UNCHANGED_RUN, disabled: true },
    defaultExpanded: true,
    onIntent: (intent, item) => intents.push([intent, item.id]),
  });
  container.querySelectorAll("button").forEach((btn) => {
    assert.equal(btn.disabled, true);
    act(() => btn.click());
  });
  assert.equal(intents.length, 3);
});

test("AgentQuietRunResultList renders distinct glyphs for each outcome, supports expandedIds, and empty state", () => {
  const crossRealmSet = vm.runInNewContext('new Set(["run-suppressed"])');
  const { container, render } = mount(AgentQuietRunResultList, {
    items: [UNCHANGED_RUN, SUPPRESSED_RUN, CHANGED_RUN],
    expandedIds: crossRealmSet,
  });

  const list = container.querySelector('[data-slot="quiet-run-result-list"]');
  assert.equal(list.getAttribute("data-empty"), "false");

  const rows = Array.from(container.querySelectorAll('[data-slot="quiet-run-result"]'));
  assert.equal(rows.length, 3);
  assert.equal(rows[0].getAttribute("data-expanded"), "false");
  assert.equal(rows[1].getAttribute("data-expanded"), "true");
  assert.equal(rows[2].getAttribute("data-expanded"), "false");

  const icons = new Set(rows.map((row) => row.querySelector(".av-agent-quiet-run-icon").innerHTML));
  assert.equal(icons.size, 3, "Each outcome should render a distinct glyph");

  render({
    items: [],
    labels: { empty: "All background checks idle." },
  });
  assert.equal(container.querySelector('[data-slot="quiet-run-result-list"]').getAttribute("data-empty"), "true");
  assert.match(container.textContent, /All background checks idle\./);
});

test("null or false lastResultContent falls back to lastResult text and omits empty panels when lastResult is absent", () => {
  const { container, render } = mount(AgentQuietRunResult, {
    item: {
      ...UNCHANGED_RUN,
      lastResultContent: null,
    },
    defaultExpanded: true,
  });

  assert.equal(container.querySelector('[data-slot="quiet-run-details"]').hidden, false);
  assert.match(container.querySelector(".av-agent-quiet-run-details-body").textContent, /Scanned 14 packages/);

  render({
    item: {
      ...UNCHANGED_RUN,
      lastResultContent: false,
    },
    defaultExpanded: true,
  });
  assert.match(container.querySelector(".av-agent-quiet-run-details-body").textContent, /Scanned 14 packages/);

  render({
    item: {
      id: "run-empty-node",
      taskLabel: "Empty custom result check",
      outcome: "unchanged",
      lastResultContent: null,
    },
  });
  assert.equal(container.querySelector('[data-slot="quiet-run-toggle"]'), null);
  assert.equal(container.querySelector('[data-slot="quiet-run-details"]'), null);

  render({
    item: {
      id: "run-false-node",
      taskLabel: "False custom result check",
      outcome: "unchanged",
      lastResultContent: false,
    },
  });
  assert.equal(container.querySelector('[data-slot="quiet-run-toggle"]'), null);
  assert.equal(container.querySelector('[data-slot="quiet-run-details"]'), null);
});

test("quiet-run-result CSS covers all outcomes, theme tokens, narrow sidebar layout, and stays pure of timers/clocks", () => {
  const css = readFileSync(resolve(import.meta.dirname, "../src/quiet-run-result.css"), "utf8");
  for (const outcome of ["unchanged", "suppressed", "changed"]) {
    assert.match(css, new RegExp(`data-outcome="${outcome}"`));
  }
  assert.match(css, /var\(--av-agent-wash/);
  assert.match(css, /var\(--av-agent-border/);
  assert.match(css, /var\(--av-agent-text/);
  assert.match(css, /var\(--av-agent-muted/);
  assert.match(css, /var\(--av-agent-info/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /@container\s*\(max-width:\s*320px\)/);
  assert.match(css, /\.av-agent-quiet-run-main\s*\{[^}]*flex:\s*0 1 auto/);
  assert.match(css, /\.av-agent-quiet-run-meta\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(css, /\.av-agent-quiet-run-checked\s*\{[^}]*white-space:\s*normal/);
  assert.match(css, /\.av-agent-quiet-run-chevron\s*\{[^}]*flex:\s*none/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);

  const source = readFileSync(resolve(import.meta.dirname, "../src/quiet-run-result.tsx"), "utf8");
  assert.doesNotMatch(source, /\bsetTimeout\b|\bsetInterval\b|\bDate\.now\b|\bnew Date\b/);
});

test("quiet-run-result text and outcome badges meet WCAG 2.2 AA (>=4.5:1) contrast in light and dark themes", () => {
  const themesCss = readFileSync(resolve(import.meta.dirname, "../src/themes.css"), "utf8");
  const cardCss = readFileSync(resolve(import.meta.dirname, "../src/quiet-run-result.css"), "utf8");

  function readTokens(selector) {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const block = themesCss.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`));
    assert.ok(block, `Missing theme block for ${selector}`);
    const tokens = {};
    for (const m of block[1].matchAll(/(--av-agent-[\w-]+)\s*:\s*([^;]+);/g)) {
      tokens[m[1]] = m[2].trim();
    }
    return tokens;
  }

  function readRuleDecl(selector, prop) {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const block = cardCss.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`));
    assert.ok(block, `Missing CSS rule for ${selector}`);
    const m = block[1].match(new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+);`));
    assert.ok(m, `Missing property ${prop} in ${selector}`);
    return m[1].trim();
  }

  function resolveColor(expr, tokens) {
    const trimmed = expr.trim();
    if (trimmed === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
    const varMatch = trimmed.match(/^var\((--av-agent-[\w-]+)(?:,\s*(.+))?\)$/);
    if (varMatch) {
      const value = tokens[varMatch[1]] ?? varMatch[2];
      assert.ok(value, `Unknown CSS token ${varMatch[1]}`);
      return resolveColor(value, tokens);
    }
    const mixMatch = trimmed.match(/^color-mix\(\s*in srgb\s*,\s*(.+?)\s+([\d.]+)%\s*,\s*(.+)\s*\)$/);
    if (mixMatch) {
      const pct = Number(mixMatch[2]) / 100;
      const c1 = resolveColor(mixMatch[1], tokens);
      const c2Expr = mixMatch[3].trim();
      if (c2Expr === "transparent") {
        return { r: c1.r, g: c1.g, b: c1.b, a: c1.a * pct };
      }
      const c2 = resolveColor(c2Expr, tokens);
      return {
        r: c1.r * pct + c2.r * (1 - pct),
        g: c1.g * pct + c2.g * (1 - pct),
        b: c1.b * pct + c2.b * (1 - pct),
        a: c1.a * pct + c2.a * (1 - pct),
      };
    }
    const parsed = parseCssColor(trimmed);
    assert.ok(parsed, `Unable to parse CSS color: ${trimmed}`);
    return parsed;
  }

  const themeSets = [
    { name: "dark (default)", tokens: readTokens('[data-agent-theme="dark"]') },
    { name: "light (default)", tokens: readTokens('[data-agent-theme="light"]') },
    {
      name: "dark (warm)",
      tokens: {
        ...readTokens('[data-agent-theme="dark"]'),
        ...readTokens('[data-agent-theme="dark"][data-agent-palette="warm"]'),
      },
    },
    {
      name: "light (warm)",
      tokens: {
        ...readTokens('[data-agent-theme="light"]'),
        ...readTokens('[data-agent-theme="light"][data-agent-palette="warm"]'),
      },
    },
    {
      name: "dark (cool)",
      tokens: {
        ...readTokens('[data-agent-theme="dark"]'),
        ...readTokens('[data-agent-theme="dark"][data-agent-palette="cool"]'),
      },
    },
    {
      name: "light (cool)",
      tokens: {
        ...readTokens('[data-agent-theme="light"]'),
        ...readTokens('[data-agent-theme="light"][data-agent-palette="cool"]'),
      },
    },
  ];

  for (const { name, tokens } of themeSets) {
    const canvas = resolveColor(tokens["--av-agent-canvas"], tokens);
    for (const outcome of ["unchanged", "suppressed", "changed"]) {
      const rowSel = `.av-agent-quiet-run[data-outcome="${outcome}"]`;
      const badgeSel = `.av-agent-quiet-run-outcome[data-outcome="${outcome}"]`;
      const rowBg = blendOverBackground(
        resolveColor(readRuleDecl(rowSel, "background"), tokens),
        canvas,
      );
      const badgeBg = blendOverBackground(
        resolveColor(readRuleDecl(badgeSel, "background"), tokens),
        rowBg,
      );
      const badgeFg = resolveColor(readRuleDecl(badgeSel, "color"), tokens);

      const pairs = [
        ["task", resolveColor(readRuleDecl(".av-agent-quiet-run-task", "color"), tokens), rowBg],
        ["summary", resolveColor(readRuleDecl(".av-agent-quiet-run-summary", "color"), tokens), rowBg],
        ["checked", resolveColor(readRuleDecl(".av-agent-quiet-run-checked", "color"), tokens), rowBg],
        ["badge", badgeFg, badgeBg],
        ["details-heading", resolveColor(readRuleDecl(".av-agent-quiet-run-details-heading", "color"), tokens), rowBg],
        ["details-body", resolveColor(readRuleDecl(".av-agent-quiet-run-details-body", "color"), tokens), rowBg],
        ["ghost-button", resolveColor(readRuleDecl(".av-agent-quiet-run-btn--ghost", "color"), tokens), rowBg],
      ];

      for (const [label, fg, bg] of pairs) {
        const ratio = computeContrastRatio(fg, bg);
        assert.ok(
          ratio >= 4.5,
          `${name} ${outcome} ${label} contrast ${ratio}:1 is below WCAG AA 4.5:1`,
        );
      }
    }
  }
});
