import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, createElement } from "react";
import { mount, window } from "./dom.mjs";
import {
  createIdentitySelectorFixtures,
  filterIdentities,
  formatTeamActivitySummary,
  groupIdentities,
  identityInitials,
  isIdentityComposingKey,
  isIdentitySelectable,
  isSafeIdentityAvatarUrl,
  moveActiveIdentityIndex,
  summarizeTeamActivity,
} from "../dist/identity-selector-model.js";
import {
  AgentIdentityRoster,
  AgentIdentitySelector,
  AgentTeamActivitySummary,
} from "../dist/identity-selector.js";
import {
  blendOverBackground,
  computeContrastRatio,
  parseCssColor,
} from "../dist/ui-audit.js";
import * as rootExports from "../dist/index.js";

test("identity selector exports from both subpath and package root", () => {
  assert.equal(rootExports.AgentIdentitySelector, AgentIdentitySelector);
  assert.equal(rootExports.AgentIdentityRoster, AgentIdentityRoster);
  assert.equal(rootExports.AgentTeamActivitySummary, AgentTeamActivitySummary);
  assert.equal(rootExports.createIdentitySelectorFixtures, createIdentitySelectorFixtures);
});

test("model helpers stay pure, group canonically, filter across localized text, and validate avatars", () => {
  const { identities, teamActivity } = createIdentitySelectorFixtures();
  const groups = groupIdentities(identities);
  assert.deepEqual(
    groups.map((g) => g.kind),
    ["primary", "team", "bot"],
  );
  assert.equal(filterIdentities(identities, "检查与验证").length, 1);
  assert.equal(filterIdentities(identities, "nonexistent-xyz").length, 0);
  assert.equal(identityInitials("Project Alpha Team"), "PA");
  assert.equal(identityInitials(""), "?");
  assert.equal(isSafeIdentityAvatarUrl("https://example.com/a.png"), true);
  assert.equal(isSafeIdentityAvatarUrl("/assets/bot.png"), true);
  assert.equal(isSafeIdentityAvatarUrl("javascript:alert(1)"), false);
  assert.equal(isSafeIdentityAvatarUrl("//evil.example/a.png"), false);
  assert.equal(isIdentityComposingKey({ isComposing: true }), true);
  assert.equal(isIdentityComposingKey({ keyCode: 229 }), true);
  assert.equal(isIdentityComposingKey({ isComposing: false, keyCode: 13 }), false);

  const unavailable = identities.find((item) => item.availability === "unavailable");
  const disconnected = identities.find((item) => item.availability === "disconnected");
  assert.equal(isIdentitySelectable(unavailable), false);
  assert.equal(isIdentitySelectable(disconnected), false);

  const counts = summarizeTeamActivity(teamActivity);
  assert.equal(counts.running, 2);
  assert.equal(counts.waiting, 1);
  assert.equal(counts.approvals, 1);
  assert.equal(formatTeamActivitySummary(counts), "2 running · 1 waiting · 1 needs approval");

  // moveActiveIdentityIndex skips disabled/unavailable/disconnected entries.
  const ordered = groups.flatMap((g) => g.items);
  assert.equal(moveActiveIdentityIndex(ordered, 1, "next"), 3);
  assert.equal(moveActiveIdentityIndex(ordered, 3, "prev"), 1);
  assert.equal(moveActiveIdentityIndex(ordered, -1, "first"), 0);
  assert.equal(moveActiveIdentityIndex(ordered, -1, "last"), 4);
  assert.equal(moveActiveIdentityIndex([unavailable, disconnected], -1, "next"), -1);
});

test("controlled selection never mutates active identity locally and preserves previous selection on pending or error", () => {
  const { identities } = createIdentitySelectorFixtures();
  const emitted = [];
  const primaryRef = { id: "assistant-primary", kind: "primary" };
  const teamRef = { id: "team-project-alpha", kind: "team" };

  const { container, render } = mount(AgentIdentitySelector, {
    items: identities,
    selected: primaryRef,
    defaultOpen: true,
    onSelect: (ref) => emitted.push(ref),
  });

  // Trigger shows host-selected primary assistant.
  const trigger = container.querySelector('[data-slot="identity-trigger"]');
  assert.match(trigger.textContent, /Primary Assistant/);

  // Click team option -> emits callback, does NOT locally switch active state.
  const teamOpt = container.querySelector('[data-identity-id="team-project-alpha"]');
  act(() => teamOpt.click());
  assert.deepEqual(emitted, [teamRef]);
  assert.equal(
    container.querySelector('[data-identity-id="assistant-primary"]').getAttribute("aria-selected"),
    "true",
  );
  assert.equal(teamOpt.getAttribute("aria-selected"), "false");

  // Pending state preserves previous selection and shows pending indicator.
  render({
    items: identities,
    selected: primaryRef,
    pendingSelection: teamRef,
    defaultOpen: true,
    onSelect: (ref) => emitted.push(ref),
  });
  assert.equal(
    container.querySelector('[data-identity-id="assistant-primary"]').getAttribute("aria-selected"),
    "true",
  );
  assert.equal(
    container.querySelector('[data-identity-id="team-project-alpha"]').getAttribute("data-pending"),
    "true",
  );
  assert.ok(container.querySelector('[data-slot="identity-pending-badge"]'));
  assert.equal(trigger.getAttribute("aria-busy"), "true");

  // Failed/refused selection surfaces alert and still preserves previous selection.
  render({
    items: identities,
    selected: primaryRef,
    selectionError: { target: teamRef, message: "Permission denied for team context" },
    defaultOpen: true,
    onSelect: (ref) => emitted.push(ref),
  });
  const errEl = container.querySelector('[data-slot="identity-selection-error"]');
  assert.ok(errEl);
  assert.equal(errEl.getAttribute("role"), "alert");
  assert.match(errEl.textContent, /Permission denied/);
  assert.equal(
    container.querySelector('[data-identity-id="assistant-primary"]').getAttribute("aria-selected"),
    "true",
  );
});

test("separate profile/settings/create/manage callbacks fire without changing selection", () => {
  const { identities } = createIdentitySelectorFixtures();
  const events = [];
  const primaryRef = { id: "assistant-primary", kind: "primary" };

  const { container } = mount(AgentIdentitySelector, {
    items: identities,
    selected: primaryRef,
    defaultOpen: true,
    onSelect: (ref) => events.push(["select", ref.id]),
    onOpenProfile: (ref) => events.push(["profile", ref.id]),
    onOpenSettings: (ref) => events.push(["settings", ref.id]),
    onCreate: () => events.push(["create"]),
    onManage: () => events.push(["manage"]),
  });

  act(() => {
    container.querySelector('[data-slot="identity-profile-action"]').click();
    container.querySelector('[data-slot="identity-settings-action"]').click();
    container.querySelector('[data-slot="identity-create"]').click();
    container.querySelector('[data-slot="identity-manage"]').click();
  });

  assert.deepEqual(events, [
    ["profile", "assistant-primary"],
    ["settings", "assistant-primary"],
    ["create"],
    ["manage"],
  ]);
});

test("keyboard navigation, search filtering, IME composition guard, and Escape closing work cleanly", () => {
  const { identities } = createIdentitySelectorFixtures();
  const selectedCalls = [];
  const openChanges = [];

  const { container } = mount(AgentIdentitySelector, {
    items: identities,
    selected: { id: "assistant-primary", kind: "primary" },
    defaultOpen: true,
    onSelect: (ref) => selectedCalls.push(ref),
    onOpenChange: (open) => openChanges.push(open),
  });

  const roster = container.querySelector('[data-slot="identity-roster"]');
  const search = container.querySelector('[data-slot="identity-search"]');
  assert.ok(search);

  // Move down twice (primary -> team-project-alpha) and press Enter.
  act(() => {
    roster.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  act(() => {
    roster.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  // IME composing Enter must be ignored.
  act(() => {
    roster.dispatchEvent(
      new window.KeyboardEvent("keydown", { key: "Enter", keyCode: 229, bubbles: true }),
    );
  });
  assert.equal(selectedCalls.length, 0);

  act(() => {
    roster.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.deepEqual(selectedCalls, [{ id: "team-project-alpha", kind: "team" }]);

  // Escape requests close.
  act(() => {
    roster.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  assert.deepEqual(openChanges, [false]);
  assert.equal(container.querySelector('[data-slot="identity-panel"]'), null);
});

test("outside click closes popover, searchable={false} supports keyboard navigation and Escape, and avatar recovers on switch", () => {
  const openChanges = [];
  const selectedCalls = [];
  const items = [
    {
      id: "broken-agent",
      kind: "primary",
      name: "Broken Avatar",
      avatar: "https://example.com/broken.png",
      availability: "available",
    },
    {
      id: "valid-agent",
      kind: "bot",
      name: "Valid Avatar",
      avatar: "https://example.com/valid.png",
      availability: "available",
    },
  ];

  const { container, render } = mount(AgentIdentitySelector, {
    items,
    selected: { id: "broken-agent", kind: "primary" },
    defaultOpen: true,
    searchable: false,
    onSelect: (ref) => selectedCalls.push(ref),
    onOpenChange: (open) => openChanges.push(open),
  });

  // Inside pointerdown must NOT close the popover.
  const panel = container.querySelector('[data-slot="identity-panel"]');
  assert.ok(panel);
  act(() => {
    panel.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true }));
  });
  assert.ok(container.querySelector('[data-slot="identity-panel"]'));

  // Non-searchable mode moves focus to listbox so ArrowDown/Enter/Escape work.
  const listbox = container.querySelector('[role="listbox"]');
  assert.equal(window.document.activeElement, listbox);
  act(() => {
    listbox.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  act(() => {
    listbox.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.deepEqual(selectedCalls, [{ id: "broken-agent", kind: "primary" }]);

  // Document-level Escape closes even if focus is on the trigger button.
  const trigger = container.querySelector('[data-slot="identity-trigger"]');
  trigger.focus();
  act(() => {
    trigger.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  assert.deepEqual(openChanges, [false]);
  assert.equal(container.querySelector('[data-slot="identity-panel"]'), null);

  // Reopen and verify outside click closes.
  act(() => trigger.click());
  assert.ok(container.querySelector('[data-slot="identity-panel"]'));
  act(() => {
    window.document.body.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true }));
  });
  assert.equal(container.querySelector('[data-slot="identity-panel"]'), null);

  // Avatar error on broken-agent falls back to initials, then switching to valid-agent renders <img> again.
  const firstImg = container.querySelector('[data-slot="identity-trigger"] img');
  assert.ok(firstImg);
  assert.equal(firstImg.getAttribute("src"), "https://example.com/broken.png");
  act(() => {
    firstImg.dispatchEvent(new window.Event("error"));
  });
  assert.equal(container.querySelector('[data-slot="identity-trigger"] img'), null);
  assert.ok(container.querySelector('[data-slot="identity-trigger"] .av-id-avatar-initials'));

  render({
    items,
    selected: { id: "valid-agent", kind: "bot" },
    searchable: false,
    onSelect: (ref) => selectedCalls.push(ref),
    onOpenChange: (open) => openChanges.push(open),
  });
  const recoveredImg = container.querySelector('[data-slot="identity-trigger"] img');
  assert.ok(recoveredImg);
  assert.equal(recoveredImg.getAttribute("src"), "https://example.com/valid.png");
});

test("empty roster, unavailable options, sheet surface, and presentation mode behave safely", () => {
  const events = [];
  const { container, render } = mount(AgentIdentitySelector, {
    items: [],
    selected: { id: "assistant-primary", kind: "primary" },
    surface: "sheet",
    mode: "minimal",
    defaultOpen: true,
    onSelect: (ref) => events.push(ref),
  });

  assert.equal(container.querySelector('[data-slot="identity-panel"]').getAttribute("data-surface"), "sheet");
  assert.equal(container.querySelector('[data-slot="identity-empty"]').getAttribute("role"), "status");

  // Switching presentation mode does not emit any selection change.
  render({
    items: [],
    selected: { id: "assistant-primary", kind: "primary" },
    surface: "sheet",
    mode: "multi-bot",
    defaultOpen: true,
    onSelect: (ref) => events.push(ref),
  });
  assert.equal(events.length, 0);
  assert.equal(container.querySelector('[data-slot="identity-selector"]').getAttribute("data-mode"), "multi-bot");

  // Unavailable/disconnected options are disabled and never emit onSelect.
  const { identities } = createIdentitySelectorFixtures();
  render({
    items: identities,
    selected: { id: "assistant-primary", kind: "primary" },
    surface: "popover",
    mode: "multi-bot",
    defaultOpen: true,
    onSelect: (ref) => events.push(ref),
  });
  const unavailableBtn = container.querySelector('[data-identity-id="bot-unavailable"]');
  assert.equal(unavailableBtn.disabled, true);
  assert.equal(unavailableBtn.getAttribute("aria-disabled"), "true");
  act(() => unavailableBtn.click());
  assert.equal(events.length, 0);
});

test("AgentTeamActivitySummary expands receipts/approvals and targets a member without changing main identity", () => {
  const { teamActivity } = createIdentitySelectorFixtures();
  const targeted = [];
  const receipts = [];

  const { container, render } = mount(AgentTeamActivitySummary, {
    members: teamActivity,
    renderAvatar: (member) => member.id === "m-1" ? createElement("span", { "data-test-avatar": true }) : null,
    onTargetMember: (m) => targeted.push(m.id),
    onOpenReceipt: (m) => receipts.push(m.receiptId),
  });

  const counts = container.querySelector('[data-slot="team-activity-counts"]');
  assert.match(counts.textContent, /31$/);
  assert.doesNotMatch(counts.textContent, /running|waiting|approval/);
  assert.equal(counts.querySelectorAll(".av-id-activity-avatar").length, 3);
  assert.ok(counts.querySelector("[data-test-avatar]"));
  assert.match(container.querySelector('[data-slot="team-activity-toggle"]').getAttribute("aria-label"), /2 running · 1 waiting · 1 needs approval/);
  assert.equal(container.querySelector('[data-slot="team-activity-details"]').hidden, true);

  act(() => {
    container.querySelector('[data-slot="team-activity-toggle"]').click();
  });
  assert.equal(container.querySelector('[data-slot="team-activity-details"]').hidden, false);
  assert.equal(container.querySelectorAll('[data-slot="team-activity-row"]').length, 3);
  assert.equal(container.querySelectorAll('[data-slot="team-activity-approval"]').length, 1);

  act(() => {
    container.querySelector('[data-slot="team-activity-receipt"]').click();
    container.querySelector('[data-slot="team-activity-target"]').click();
  });
  assert.equal(container.querySelector('[data-slot="team-activity-receipt"]').title, "Open receipt: rcpt-101");
  assert.match(container.querySelector('[data-slot="team-activity-target"]').getAttribute("aria-label"), /^Target: /);
  assert.deepEqual(receipts, ["rcpt-101"]);
  assert.deepEqual(targeted, ["m-1"]);

  // Empty state renders cleanly.
  render({ members: [] });
  assert.equal(container.querySelector('[data-slot="team-activity-summary"]').getAttribute("data-empty"), "true");
});

test("collapsed team activity exposes critical counts beyond the avatar limit", () => {
  const members = Array.from({ length: 6 }, (_, i) => ({
    id: String(i), name: String(i + 1), status: i === 5 ? "blocked" : "idle", needsApproval: i === 4,
  }));
  const { container } = mount(AgentTeamActivitySummary, { members });
  assert.equal(container.querySelectorAll(".av-id-activity-avatar").length, 4);
  for (const kind of ["approval", "blocked"]) {
    const count = container.querySelector(`[data-slot="team-activity-${kind}-count"]`);
    assert.equal(count.textContent, "1");
    assert.ok(count.title);
  }
  const name = container.querySelector('[data-slot="team-activity-toggle"]').getAttribute("aria-label");
  assert.match(name, /^6\./);
  assert.match(name, /1 blocked/);
  assert.match(name, /1 needs approval/);
});

test("identity selector source has no timers/clocks and CSS covers narrow widths, reduced motion, and WCAG AA contrast", () => {
  for (const rel of [
    "../src/identity-selector-model.ts",
    "../src/identity-selector.tsx",
    "../src/identity-team-activity.tsx",
  ]) {
    const src = readFileSync(resolve(import.meta.dirname, rel), "utf8");
    assert.doesNotMatch(src, /\bsetTimeout\b|\bsetInterval\b|\bDate\.now\b|\bnew Date\b/);
  }

  const stylesCss = readFileSync(resolve(import.meta.dirname, "../src/styles.css"), "utf8");
  const themesCss = readFileSync(resolve(import.meta.dirname, "../src/themes.css"), "utf8");
  const css = readFileSync(resolve(import.meta.dirname, "../src/identity-selector.css"), "utf8");
  assert.match(stylesCss, /@import\s+"\.\/identity-selector\.css";/);
  assert.match(css, /@container\s*\(max-width:\s*390px\)/);
  assert.match(css, /@container\s*\(max-width:\s*390px\)[\s\S]*?\.av-id-activity-main\s*\{\s*flex:\s*1 1 auto;/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /:focus-visible/);
  const selectorRule = css.match(/\.av-id-selector\s*\{([\s\S]*?)\}/);
  assert.ok(selectorRule);
  assert.doesNotMatch(selectorRule[1], /container-type\s*:\s*inline-size/);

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
    const block = css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`));
    assert.ok(block, `Missing CSS rule for ${selector}`);
    const m = block[1].match(new RegExp(`(?:^|;|\\s)${prop}\\s*:\\s*([^;]+);`));
    assert.ok(m, `Missing property ${prop} in ${selector}`);
    return m[1].trim();
  }

  function resolveColor(expr, tokens) {
    const trimmed = expr.trim();
    const varMatch = trimmed.match(/^var\((--av-agent-[\w-]+)(?:,\s*(.+))?\)$/);
    if (varMatch) {
      const value = tokens[varMatch[1]] ?? varMatch[2];
      assert.ok(value, `Unknown CSS token ${varMatch[1]}`);
      return resolveColor(value, tokens);
    }
    const parsed = parseCssColor(trimmed);
    assert.ok(parsed, `Unable to parse CSS color: ${trimmed}`);
    return parsed;
  }

  const themeSets = [
    { name: "dark", tokens: readTokens('[data-agent-theme="dark"]') },
    { name: "light", tokens: readTokens('[data-agent-theme="light"]') },
    {
      name: "dark-warm",
      tokens: {
        ...readTokens('[data-agent-theme="dark"]'),
        ...readTokens('[data-agent-theme="dark"][data-agent-palette="warm"]'),
      },
    },
    {
      name: "light-warm",
      tokens: {
        ...readTokens('[data-agent-theme="light"]'),
        ...readTokens('[data-agent-theme="light"][data-agent-palette="warm"]'),
      },
    },
    {
      name: "dark-cool",
      tokens: {
        ...readTokens('[data-agent-theme="dark"]'),
        ...readTokens('[data-agent-theme="dark"][data-agent-palette="cool"]'),
      },
    },
    {
      name: "light-cool",
      tokens: {
        ...readTokens('[data-agent-theme="light"]'),
        ...readTokens('[data-agent-theme="light"][data-agent-palette="cool"]'),
      },
    },
  ];

  for (const { name, tokens } of themeSets) {
    const overlayBg = resolveColor(tokens["--av-agent-overlay-bg"], tokens);
    const canvas = resolveColor(tokens["--av-agent-canvas"], tokens);
    const text = resolveColor(tokens["--av-agent-text"], tokens);
    const muted = resolveColor(tokens["--av-agent-muted"], tokens);
    const triggerBg = blendOverBackground(
      resolveColor(readRuleDecl(".av-id-trigger", "background"), tokens),
      canvas,
    );
    const selectedBg = blendOverBackground(
      resolveColor(readRuleDecl('.av-id-option[data-selected="true"]', "background"), tokens),
      overlayBg,
    );

    const pairs = [
      ["trigger-text", text, triggerBg],
      ["option-name", text, overlayBg],
      ["option-meta", muted, overlayBg],
      ["selected-name", text, selectedBg],
      ["group-heading", muted, overlayBg],
      ["activity-task", muted, canvas],
    ];
    for (const [label, fg, bg] of pairs) {
      const ratio = computeContrastRatio(fg, bg);
      assert.ok(ratio >= 4.5, `${name} ${label} contrast ${ratio}:1 is below WCAG AA 4.5:1`);
    }
  }
});
