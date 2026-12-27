import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act } from "react";
import { mount, window } from "./dom.mjs";
import {
  AgentQuotaPauseCard,
  AgentQuotaPauseList,
} from "../dist/quota-pause.js";
import {
  blendOverBackground,
  computeContrastRatio,
  parseCssColor,
} from "../dist/ui-audit.js";
import * as rootExports from "../dist/index.js";

const QUOTA_PAUSED_TASK = {
  id: "task-1",
  taskLabel: "Nightly asset validation",
  taskKind: "scheduled",
  status: "paused_for_quota",
  detail: "Held until the host releases the quota window.",
  quotaWindowLabel: "Weekly limit",
  quotaUsedPercent: 98,
  resetLabel: "Resets Dec 30 09:00",
  resumeAtLabel: "Expected resume Dec 30 09:05",
};

test("AgentQuotaPauseCard and AgentQuotaPauseList export from subpath and package root", () => {
  assert.equal(rootExports.AgentQuotaPauseCard, AgentQuotaPauseCard);
  assert.equal(rootExports.AgentQuotaPauseList, AgentQuotaPauseList);
});

test("Paused-for-quota card renders task label, kind, quota window, meter, and host-formatted times", () => {
  const { container } = mount(AgentQuotaPauseCard, {
    item: QUOTA_PAUSED_TASK,
  });

  const card = container.querySelector('[data-slot="quota-pause-card"]');
  assert.ok(card);
  assert.equal(card.getAttribute("data-status"), "paused_for_quota");
  assert.equal(card.getAttribute("data-quota-hold"), "true");
  assert.equal(card.getAttribute("data-task-kind"), "scheduled");

  assert.match(container.querySelector('[data-slot="quota-pause-task"]').textContent, /Nightly asset validation/);
  assert.match(container.querySelector('[data-slot="quota-pause-kind"]').textContent, /Scheduled job/);
  assert.match(container.querySelector('[data-slot="quota-pause-status"]').textContent, /Paused for quota/);
  assert.match(container.querySelector('[data-slot="quota-pause-window"]').textContent, /Weekly limit/);
  assert.match(container.querySelector('[data-slot="quota-pause-reset"]').textContent, /Resets Dec 30 09:00/);
  assert.match(container.querySelector('[data-slot="quota-pause-resume-at"]').textContent, /Expected resume Dec 30 09:05/);

  const progress = container.querySelector('[role="progressbar"]');
  assert.ok(progress);
  assert.equal(progress.getAttribute("aria-valuenow"), "98");
  assert.equal(progress.getAttribute("aria-label"), "Weekly limit");

  // No intent callbacks supplied -> omit actions row completely.
  assert.equal(container.querySelector('[data-slot="quota-pause-actions"]'), null);
});

test("Missing or blank optional quota window, reset, and resume labels are omitted without inventing times", () => {
  const { container } = mount(AgentQuotaPauseCard, {
    item: {
      id: "task-min",
      taskLabel: "Queued thumbnail render",
      quotaWindowLabel: "   ",
      resetLabel: "",
      resumeAtLabel: undefined,
    },
  });

  const card = container.querySelector('[data-slot="quota-pause-card"]');
  assert.equal(card.getAttribute("data-status"), "paused_for_quota");
  assert.equal(card.getAttribute("data-quota-hold"), "true");
  assert.equal(container.querySelector('[data-slot="quota-pause-kind"]'), null);
  assert.equal(container.querySelector('[data-slot="quota-pause-detail"]'), null);
  assert.equal(container.querySelector('[data-slot="quota-pause-meta"]'), null);
  assert.equal(container.querySelector('[data-slot="quota-pause-window"]'), null);
  assert.equal(container.querySelector('[data-slot="quota-pause-reset"]'), null);
  assert.equal(container.querySelector('[data-slot="quota-pause-resume-at"]'), null);
  assert.equal(container.querySelector('[data-slot="quota-pause-meter"]'), null);
  assert.doesNotMatch(container.textContent, /Reset|Resume|:\d{2}|in \d+/i);
});

test("Paused-for-quota state is distinct from paused, waiting_approval, blocked, and failed", () => {
  const states = [
    ["paused_for_quota", "Paused for quota", "true"],
    ["paused", "Paused", "false"],
    ["waiting_approval", "Waiting for approval", "false"],
    ["blocked", "Blocked", "false"],
    ["failed", "Failed", "false"],
  ];

  const { container } = mount(AgentQuotaPauseList, {
    items: states.map(([status], idx) => ({
      id: `s-${idx}`,
      taskLabel: `Task ${status}`,
      status,
    })),
    onIntent: () => {},
  });

  const cards = Array.from(container.querySelectorAll('[data-slot="quota-pause-card"]'));
  assert.equal(cards.length, 5);

  const iconMarkups = new Set();
  states.forEach(([status, expectedText, expectedHold], idx) => {
    const card = cards[idx];
    assert.equal(card.getAttribute("data-status"), status);
    assert.equal(card.getAttribute("data-quota-hold"), expectedHold);
    assert.equal(card.querySelector('[data-slot="quota-pause-status"]').textContent, expectedText);
    iconMarkups.add(card.querySelector(".av-agent-quota-pause-icon").innerHTML);

    // Resume anyway / keep paused are only rendered for paused_for_quota.
    const hasResume = Boolean(card.querySelector('[data-slot="quota-pause-action-resume-anyway"]'));
    const hasKeep = Boolean(card.querySelector('[data-slot="quota-pause-action-keep-paused"]'));
    assert.equal(hasResume, status === "paused_for_quota");
    assert.equal(hasKeep, status === "paused_for_quota");
  });

  assert.equal(iconMarkups.size, 5, "Each status should render a distinct icon");
});

test("Action buttons emit intents without mutating status or scheduling internally", () => {
  const calls = [];
  const intents = [];
  const { container } = mount(AgentQuotaPauseCard, {
    item: QUOTA_PAUSED_TASK,
    onViewUsage: (item) => calls.push(["view_usage", item.id]),
    onResumeAnyway: (item) => calls.push(["resume_anyway", item.id]),
    onKeepPaused: (item) => calls.push(["keep_paused", item.id]),
    onIntent: (intent, item) => intents.push([intent, item.id]),
  });

  const viewBtn = container.querySelector('[data-slot="quota-pause-action-view-usage"]');
  const resumeBtn = container.querySelector('[data-slot="quota-pause-action-resume-anyway"]');
  const keepBtn = container.querySelector('[data-slot="quota-pause-action-keep-paused"]');

  assert.ok(viewBtn.getAttribute("aria-label").includes("Nightly asset validation"));
  assert.ok(resumeBtn.getAttribute("aria-label").includes("Nightly asset validation"));
  assert.ok(keepBtn.getAttribute("aria-label").includes("Nightly asset validation"));

  act(() => {
    viewBtn.click();
    resumeBtn.click();
    keepBtn.click();
  });

  assert.deepEqual(calls, [
    ["view_usage", "task-1"],
    ["resume_anyway", "task-1"],
    ["keep_paused", "task-1"],
  ]);
  assert.deepEqual(intents, [
    ["view_usage", "task-1"],
    ["resume_anyway", "task-1"],
    ["keep_paused", "task-1"],
  ]);

  // Controlled component must remain in paused_for_quota.
  assert.equal(
    container.querySelector('[data-slot="quota-pause-card"]').getAttribute("data-status"),
    "paused_for_quota",
  );
});

test("Disabled or busy state blocks intent emission and keyboard focus moves across actions", () => {
  const intents = [];
  const { container, render } = mount(AgentQuotaPauseCard, {
    item: QUOTA_PAUSED_TASK,
    onIntent: (intent) => intents.push(intent),
  });

  const viewBtn = container.querySelector('[data-slot="quota-pause-action-view-usage"]');
  const resumeBtn = container.querySelector('[data-slot="quota-pause-action-resume-anyway"]');
  const keepBtn = container.querySelector('[data-slot="quota-pause-action-keep-paused"]');

  assert.equal(viewBtn.getAttribute("type"), "button");
  assert.equal(resumeBtn.getAttribute("type"), "button");
  assert.equal(keepBtn.getAttribute("type"), "button");

  viewBtn.focus();
  assert.equal(window.document.activeElement, viewBtn);
  resumeBtn.focus();
  assert.equal(window.document.activeElement, resumeBtn);
  keepBtn.focus();
  assert.equal(window.document.activeElement, keepBtn);

  render({
    item: { ...QUOTA_PAUSED_TASK, disabled: true },
    onIntent: (intent) => intents.push(intent),
  });
  const disabledBtns = container.querySelectorAll("button");
  disabledBtns.forEach((btn) => {
    assert.equal(btn.disabled, true);
    act(() => btn.click());
  });
  assert.equal(intents.length, 0);
});

test("AgentQuotaPauseList renders compact items and empty state", () => {
  const { container, render } = mount(AgentQuotaPauseList, {
    items: [QUOTA_PAUSED_TASK],
  });

  const list = container.querySelector('[data-slot="quota-pause-list"]');
  assert.equal(list.getAttribute("data-empty"), "false");
  assert.equal(container.querySelector('[data-slot="quota-pause-card"]').getAttribute("data-compact"), "true");

  render({
    items: [],
    labels: { empty: "All quota windows clear." },
  });
  assert.equal(container.querySelector('[data-slot="quota-pause-list"]').getAttribute("data-empty"), "true");
  assert.match(container.textContent, /All quota windows clear\./);
});

test("Quota pause CSS covers all distinct states, light/dark tokens, focus rings, and narrow container layout", () => {
  const css = readFileSync(resolve(import.meta.dirname, "../src/quota-pause.css"), "utf8");
  for (const status of ["paused_for_quota", "paused", "waiting_approval", "blocked", "failed"]) {
    assert.match(css, new RegExp(`data-status="${status}"`));
  }
  assert.match(css, /var\(--av-agent-warning/);
  assert.match(css, /var\(--av-agent-info/);
  assert.match(css, /var\(--av-agent-error/);
  assert.match(css, /var\(--av-agent-card-bg/);
  assert.match(css, /var\(--av-agent-text/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /@container\s*\(max-width:\s*300px\)/);

  const themesCss = readFileSync(resolve(import.meta.dirname, "../src/themes.css"), "utf8");
  assert.match(themesCss, /\[data-agent-theme="dark"\][\s\S]*--av-agent-warning:/);
  assert.match(themesCss, /\[data-agent-theme="light"\][\s\S]*--av-agent-warning:/);

  const source = readFileSync(resolve(import.meta.dirname, "../src/quota-pause.tsx"), "utf8");
  assert.doesNotMatch(source, /\bsetTimeout\b|\bsetInterval\b|\bDate\.now\b|\bnew Date\b/);
});

test("Quota pause text and status badges meet WCAG 2.2 AA (>=4.5:1) contrast in light and dark themes", () => {
  const themesCss = readFileSync(resolve(import.meta.dirname, "../src/themes.css"), "utf8");
  const cardCss = readFileSync(resolve(import.meta.dirname, "../src/quota-pause.css"), "utf8");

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

  function resolveColor(expr, tokens, baseBg) {
    const trimmed = expr.trim();
    if (trimmed === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
    const varMatch = trimmed.match(/^var\((--av-agent-[\w-]+)(?:,\s*(.+))?\)$/);
    if (varMatch) {
      const value = tokens[varMatch[1]] ?? varMatch[2];
      assert.ok(value, `Unknown CSS token ${varMatch[1]}`);
      return resolveColor(value, tokens, baseBg);
    }
    const mixMatch = trimmed.match(/^color-mix\(\s*in srgb\s*,\s*(.+?)\s+([\d.]+)%\s*,\s*(.+)\s*\)$/);
    if (mixMatch) {
      const pct = Number(mixMatch[2]) / 100;
      const c1 = resolveColor(mixMatch[1], tokens, baseBg);
      const c2Expr = mixMatch[3].trim();
      if (c2Expr === "transparent") {
        return { r: c1.r, g: c1.g, b: c1.b, a: c1.a * pct };
      }
      const c2 = resolveColor(c2Expr, tokens, baseBg);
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

  const statuses = ["paused_for_quota", "paused", "waiting_approval", "blocked", "failed"];

  for (const { name, tokens } of themeSets) {
    const canvas = resolveColor(tokens["--av-agent-canvas"], tokens, null);
    for (const status of statuses) {
      const cardSel = `.av-agent-quota-pause-card[data-status="${status}"]`;
      const badgeSel = `.av-agent-quota-pause-status[data-status="${status}"]`;
      const cardBg = blendOverBackground(
        resolveColor(readRuleDecl(cardSel, "background"), tokens, canvas),
        canvas,
      );
      const badgeBg = blendOverBackground(
        resolveColor(readRuleDecl(badgeSel, "background"), tokens, cardBg),
        cardBg,
      );
      const badgeFg = resolveColor(readRuleDecl(badgeSel, "color"), tokens, badgeBg);

      const pairs = [
        ["title", resolveColor(readRuleDecl(".av-agent-quota-pause-title", "color"), tokens, cardBg), cardBg],
        ["kind", resolveColor(readRuleDecl(".av-agent-quota-pause-kind", "color"), tokens, cardBg), cardBg],
        ["detail", resolveColor(readRuleDecl(".av-agent-quota-pause-detail", "color"), tokens, cardBg), cardBg],
        ["meta-label", resolveColor(readRuleDecl(".av-agent-quota-pause-meta-label", "color"), tokens, cardBg), cardBg],
        ["meta-value", resolveColor(readRuleDecl(".av-agent-quota-pause-meta-value", "color"), tokens, cardBg), cardBg],
        ["badge", badgeFg, badgeBg],
        ["ghost-button", resolveColor(readRuleDecl(".av-agent-quota-pause-btn--ghost", "color"), tokens, cardBg), cardBg],
      ];
      if (status === "paused_for_quota") {
        pairs.push([
          "meter-pct",
          resolveColor(readRuleDecl(".av-agent-quota-pause-meter-pct", "color"), tokens, cardBg),
          cardBg,
        ]);
      }

      for (const [label, fg, bg] of pairs) {
        const ratio = computeContrastRatio(fg, bg);
        assert.ok(
          ratio >= 4.5,
          `${name} ${status} ${label} contrast ${ratio}:1 is below WCAG AA 4.5:1`,
        );
      }
    }
  }
});
