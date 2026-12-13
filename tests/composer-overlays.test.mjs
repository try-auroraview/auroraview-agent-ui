import assert from "node:assert/strict";
import test from "node:test";
import React, { act, useState } from "react";
import { input, mount, window } from "./dom.mjs";
import { AgentOverlayProvider } from "../dist/overlay-context.js";
import {
  AGENT_DEFAULT_EFFORT_OPTIONS,
  AgentComposerChips,
  AgentContextMeter,
  AgentEffortPicker,
  AgentEffortSignalBars,
  AgentModeSelector,
  AgentOptionPicker,
  AgentPromptQueue,
  AgentPromptSuggestions,
} from "../dist/composer-pickers.js";
import {
  AgentContextMenu,
  AgentDialog,
  AgentDrawer,
} from "../dist/overlays.js";

function pressKey(target, key) {
  act(() => {
    target.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  });
}

function pointerDown(target) {
  act(() => {
    target.dispatchEvent(new window.Event("pointerdown", { bubbles: true, cancelable: true }));
  });
}

test("AgentOptionPicker supports search, grouping, keyboard navigation, Escape, outside dismiss, and overlay occlusion", () => {
  const occlusionEvents = [];
  const selected = [];
  const items = [
    { id: "claude-sonnet", label: "Claude Sonnet", group: "Anthropic", description: "Fast daily driver", keywords: ["fast"] },
    { id: "claude-opus", label: "Claude Opus", group: "Anthropic", disabled: true, description: "Unavailable" },
    { id: "gpt-5", label: "GPT-5", group: "OpenAI", badge: "New", keywords: ["codex"] },
    { id: "gemini-pro", label: "Gemini Pro", group: "Google", keywords: ["multimodal"] },
  ];

  function Harness() {
    const [current, setCurrent] = useState("claude-sonnet");
    return React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occluded, count) => occlusionEvents.push([occluded, count]) },
      React.createElement(
        "div",
        null,
        React.createElement("button", { type: "button", id: "outside-btn" }, "Outside"),
        React.createElement(AgentOptionPicker, {
          items,
          selectedId: current,
          searchable: true,
          header: React.createElement("div", { "data-testid": "picker-header" }, "Backend: Cloud"),
          footer: React.createElement("div", { "data-testid": "picker-footer" }, "Manage providers"),
          onSelect: (item) => {
            selected.push(item.id);
            setCurrent(item.id);
          },
        }),
      ),
    );
  }

  const { container } = mount(Harness);
  const trigger = container.querySelector(".av-agent-picker-trigger");
  assert.equal(trigger.getAttribute("aria-haspopup"), "listbox");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.match(trigger.textContent, /Claude Sonnet/);

  // Open picker -> occlusion turns true
  act(() => trigger.click());
  assert.equal(trigger.getAttribute("aria-expanded"), "true");
  assert.deepEqual(occlusionEvents.at(-1), [true, 1]);
  assert.ok(container.querySelector('[role="listbox"]'));
  assert.equal(container.querySelectorAll('[role="group"]').length, 3);
  assert.ok(container.querySelector('[data-testid="picker-header"]'));
  assert.ok(container.querySelector('[data-testid="picker-footer"]'));

  // ArrowDown skips disabled claude-opus and highlights gpt-5, Enter selects it
  const searchInput = container.querySelector(".av-agent-picker-search");
  assert.ok(searchInput);
  pressKey(searchInput, "ArrowDown");
  const highlighted = container.querySelector('[role="option"][data-highlighted="true"]');
  assert.match(highlighted.textContent, /GPT-5/);
  pressKey(searchInput, "Enter");

  assert.deepEqual(selected, ["gpt-5"]);
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.deepEqual(occlusionEvents.at(-1), [false, 0]);
  assert.equal(document.activeElement, trigger);

  // Reopen, search by keyword, test empty state, then Escape restores focus
  act(() => trigger.click());
  const search2 = container.querySelector(".av-agent-picker-search");
  input(search2, "multimodal");
  const filteredOptions = container.querySelectorAll('[role="option"]');
  assert.equal(filteredOptions.length, 1);
  assert.match(filteredOptions[0].textContent, /Gemini Pro/);

  input(search2, "nonexistent-model");
  assert.equal(container.querySelectorAll('[role="option"]').length, 0);
  assert.equal(container.querySelector('[role="status"]').textContent, "No matching options");

  pressKey(search2, "Escape");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.equal(document.activeElement, trigger);
  assert.deepEqual(occlusionEvents.at(-1), [false, 0]);

  // Reopen and close via outside pointerdown
  act(() => trigger.click());
  assert.deepEqual(occlusionEvents.at(-1), [true, 1]);
  pointerDown(container.querySelector("#outside-btn"));
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.deepEqual(occlusionEvents.at(-1), [false, 0]);
});

test("AgentEffortSignalBars & AgentEffortPicker render bars and update effort level", () => {
  const { container: barsRoot, render: renderBars } = mount(AgentEffortSignalBars, { level: "low" });
  assert.equal(barsRoot.querySelector("svg").dataset.activeBars, "1");
  assert.equal(barsRoot.querySelectorAll(".av-agent-effort-bar-active").length, 1);

  renderBars({ level: "max" });
  assert.equal(barsRoot.querySelector("svg").dataset.activeBars, "4");
  assert.equal(barsRoot.querySelectorAll(".av-agent-effort-bar-active").length, 4);

  const changes = [];
  function EffortHarness() {
    const [level, setLevel] = useState("medium");
    return React.createElement(AgentEffortPicker, {
      value: level,
      onChange: (next) => {
        changes.push(next);
        setLevel(next);
      },
    });
  }

  const { container } = mount(EffortHarness);
  const trigger = container.querySelector(".av-agent-picker-trigger");
  assert.equal(trigger.querySelector("svg").dataset.activeBars, "2");
  act(() => trigger.click());
  const options = container.querySelectorAll('[role="option"]');
  assert.equal(options.length, AGENT_DEFAULT_EFFORT_OPTIONS.length);
  act(() => options[3].click());
  assert.deepEqual(changes, ["xhigh"]);
  assert.equal(trigger.querySelector("svg").dataset.activeBars, "4");
});

test("AgentModeSelector supports segmented and picker variants with accessible state", () => {
  const modes = [
    { id: "ask", label: "Ask", description: "Ask before actions", tone: "neutral" },
    { id: "plan", label: "Plan", description: "Plan only", tone: "info" },
    { id: "auto", label: "Auto", description: "Auto approve safe tools", tone: "warning" },
    { id: "bypass", label: "Bypass", description: "Skip prompts", tone: "danger" },
  ];

  const segmentedChanges = [];
  const { container: segRoot } = mount(AgentModeSelector, {
    modes,
    value: "plan",
    variant: "segmented",
    onChange: (id) => segmentedChanges.push(id),
  });
  const group = segRoot.querySelector('[role="radiogroup"]');
  assert.ok(group);
  assert.equal(group.dataset.tone, "info");
  const radios = segRoot.querySelectorAll('[role="radio"]');
  assert.equal(radios.length, 4);
  assert.equal(radios[1].getAttribute("aria-checked"), "true");
  assert.equal(radios[3].getAttribute("aria-checked"), "false");
  act(() => radios[3].click());
  assert.deepEqual(segmentedChanges, ["bypass"]);

  const pickerChanges = [];
  const occlusion = [];
  function PickerHarness() {
    const [val, setVal] = useState("ask");
    return React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occ) => occlusion.push(occ) },
      React.createElement(AgentModeSelector, {
        modes,
        value: val,
        onChange: (id) => {
          pickerChanges.push(id);
          setVal(id);
        },
      }),
    );
  }
  const { container: pickerRoot } = mount(PickerHarness);
  const trigger = pickerRoot.querySelector(".av-agent-picker-trigger");
  act(() => trigger.click());
  assert.equal(occlusion.at(-1), true);
  const opts = pickerRoot.querySelectorAll('[role="option"]');
  act(() => opts[2].click());
  assert.deepEqual(pickerChanges, ["auto"]);
  assert.equal(pickerRoot.querySelector(".av-agent-mode-picker-wrap").dataset.tone, "warning");
  assert.equal(occlusion.at(-1), false);
});

test("AgentContextMeter reflects thresholds, formats tokens, and triggers callbacks", () => {
  const events = [];
  const occlusion = [];
  const baseUsage = {
    usedTokens: 128_000,
    maxTokens: 200_000,
    inputTokens: 100_000,
    outputTokens: 28_000,
    cachedTokens: 60_000,
    reasoningTokens: 12_000,
    estimatedCostUsd: 0.42,
    rateLimitPercent: 45,
  };

  function Harness(props) {
    return React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occ, count) => occlusion.push([occ, count]) },
      React.createElement(AgentContextMeter, props),
    );
  }

  const { container, render } = mount(Harness, {
    usage: baseUsage,
    autoCompact: false,
    onToggleAutoCompact: (enabled) => events.push(["autoCompact", enabled]),
    onCompact: () => events.push(["compact"]),
    onOpenMemory: () => events.push(["memory"]),
  });

  const trigger = container.querySelector(".av-agent-context-trigger");
  assert.equal(trigger.dataset.tone, "normal");
  assert.match(trigger.textContent, /64%/);

  // Warning threshold (>= 80%)
  render({
    usage: { ...baseUsage, usedTokens: 160_000 },
    autoCompact: false,
    onToggleAutoCompact: (enabled) => events.push(["autoCompact", enabled]),
    onCompact: () => events.push(["compact"]),
    onOpenMemory: () => events.push(["memory"]),
  });
  assert.equal(container.querySelector(".av-agent-context-trigger").dataset.tone, "warning");
  assert.match(container.querySelector(".av-agent-context-trigger").textContent, /80%/);

  // Danger threshold (>= 90%)
  render({
    usage: { ...baseUsage, usedTokens: 184_000 },
    autoCompact: true,
    onToggleAutoCompact: (enabled) => events.push(["autoCompact", enabled]),
    onCompact: () => events.push(["compact"]),
    onOpenMemory: () => events.push(["memory"]),
  });
  assert.equal(container.querySelector(".av-agent-context-trigger").dataset.tone, "danger");
  assert.match(container.querySelector(".av-agent-context-trigger").textContent, /92%/);

  // Open popover and verify details + actions
  act(() => container.querySelector(".av-agent-context-trigger").click());
  assert.deepEqual(occlusion.at(-1), [true, 1]);
  const popover = container.querySelector(".av-agent-context-popover");
  assert.ok(popover);
  assert.match(popover.textContent, /184k \/ 200k/);
  assert.match(popover.textContent, /60k \(60%\)/);
  assert.match(popover.textContent, /\$0\.42/);
  assert.match(popover.textContent, /45%/);

  const toggle = popover.querySelector('[role="switch"]');
  assert.equal(toggle.getAttribute("aria-checked"), "true");
  act(() => toggle.click());
  assert.deepEqual(events[0], ["autoCompact", false]);

  const buttons = popover.querySelectorAll(".av-agent-context-action");
  act(() => buttons[0].click());
  assert.deepEqual(events[1], ["compact"]);

  // While compacting, compact button is disabled and shows compacting copy
  render({
    usage: { ...baseUsage, usedTokens: 184_000 },
    autoCompact: true,
    compacting: true,
    onToggleAutoCompact: (enabled) => events.push(["autoCompact", enabled]),
    onCompact: () => events.push(["compact"]),
    onOpenMemory: () => events.push(["memory"]),
  });
  const compactBtn = container.querySelector(".av-agent-context-action-primary");
  assert.equal(compactBtn.disabled, true);
  assert.match(compactBtn.textContent, /Compacting/);

  act(() => container.querySelectorAll(".av-agent-context-action")[1].click());
  assert.deepEqual(events[2], ["memory"]);
  assert.deepEqual(occlusion.at(-1), [false, 0]);
});

test("AgentPromptQueue hides when empty, expands/collapses, and emits Steer/Edit/Remove/ClearAll", () => {
  const actions = [];
  const items = [
    { id: "q1", text: "Check UV islands on hero mesh", badge: "Next" },
    { id: "q2", text: "Export USD preview" },
  ];

  const { container, render } = mount(AgentPromptQueue, {
    items: [],
    onSteer: (item) => actions.push(["steer", item.id]),
    onEdit: (item) => actions.push(["edit", item.id]),
    onRemove: (item) => actions.push(["remove", item.id]),
    onClearAll: () => actions.push(["clearAll"]),
  });
  assert.equal(container.children.length, 0);

  render({
    items,
    onSteer: (item) => actions.push(["steer", item.id]),
    onEdit: (item) => actions.push(["edit", item.id]),
    onRemove: (item) => actions.push(["remove", item.id]),
    onClearAll: () => actions.push(["clearAll"]),
  });

  const toggle = container.querySelector(".av-agent-queue-toggle");
  assert.match(toggle.textContent, /Queued \(2\)/);
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  assert.equal(container.querySelectorAll(".av-agent-queue-item").length, 2);

  act(() => container.querySelector('[data-queue-action="steer"]').click());
  act(() => container.querySelector('[data-queue-action="edit"]').click());
  act(() => container.querySelector('[data-queue-action="remove"]').click());
  act(() => container.querySelector(".av-agent-queue-clear").click());

  assert.deepEqual(actions, [
    ["steer", "q1"],
    ["edit", "q1"],
    ["remove", "q1"],
    ["clearAll"],
  ]);

  // Collapse & expand
  act(() => toggle.click());
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  assert.equal(container.querySelector(".av-agent-queue-list"), null);
  act(() => toggle.click());
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  assert.ok(container.querySelector(".av-agent-queue-list"));
});

test("AgentComposerChips renders kinds, handles inspect/remove, overflow, and blocks unsafe previewUrl", () => {
  const inspected = [];
  const removed = [];
  const chips = [
    { id: "c1", kind: "image", label: "render.png", previewUrl: "https://cdn.example.com/render.png" },
    { id: "c1b", kind: "image", label: "shot.png", previewUrl: "data:image/png;base64,iVBORw0KGgo=" },
    { id: "c2", kind: "image", label: "xss.png", previewUrl: "javascript:alert(1)" },
    { id: "c3", kind: "image", label: "vbs.png", previewUrl: "vbscript:msgbox(1)" },
    { id: "c4", kind: "image", label: "svg.png", previewUrl: "data:image/svg+xml,<svg onload=alert(1)>" },
    { id: "c5", kind: "target", label: "Maya 2025", online: true, badge: "Live", removable: false },
  ];

  const { container } = mount(AgentComposerChips, {
    chips,
    maxVisible: 5,
    onInspect: (chip) => inspected.push(chip.id),
    onRemove: (chip) => removed.push(chip.id),
  });

  // Only c1 and c1b have safe previewUrls rendered as <img>
  const imgs = container.querySelectorAll("img");
  assert.equal(imgs.length, 2);
  assert.equal(imgs[0].getAttribute("src"), "https://cdn.example.com/render.png");
  assert.equal(imgs[1].getAttribute("src"), "data:image/png;base64,iVBORw0KGgo=");

  // Expand overflow to show c5
  const overflowBtn = container.querySelector(".av-agent-chip-overflow");
  assert.match(overflowBtn.textContent, /\+1 more/);
  act(() => overflowBtn.click());
  assert.equal(container.querySelectorAll('[role="listitem"]').length, 6);

  // Live target dot and non-removable chip
  const chipNodes = container.querySelectorAll('[role="listitem"]');
  assert.equal(chipNodes[5].querySelector(".av-agent-chip-dot").dataset.online, "true");
  assert.equal(chipNodes[5].querySelector(".av-agent-chip-remove"), null);

  // Inspect & remove
  act(() => chipNodes[0].querySelector(".av-agent-chip-interactive").click());
  act(() => chipNodes[0].querySelector(".av-agent-chip-remove").click());
  assert.deepEqual(inspected, ["c1"]);
  assert.deepEqual(removed, ["c1"]);
});

test("AgentPromptSuggestions supports pills and cards variants", () => {
  const picked = [];
  const suggestions = [
    { id: "s1", label: "Inspect scene", prompt: "Inspect active scene", category: "DCC", description: "List selected meshes and shaders" },
    { id: "s2", label: "Run tests", prompt: "Run unit tests", category: "Verify" },
  ];

  const { container, render } = mount(AgentPromptSuggestions, {
    suggestions: [],
    onSelect: (s) => picked.push(s.id),
  });
  assert.equal(container.children.length, 0);

  render({
    suggestions,
    variant: "pills",
    onSelect: (s) => picked.push(s.id),
  });
  assert.equal(container.querySelector("section").dataset.variant, "pills");
  assert.equal(container.querySelector(".av-agent-suggestion-desc"), null);
  act(() => container.querySelectorAll("button")[0].click());
  assert.deepEqual(picked, ["s1"]);

  render({
    suggestions,
    variant: "cards",
    title: "Suggested prompts",
    onSelect: (s) => picked.push(s.id),
  });
  assert.equal(container.querySelector("section").dataset.variant, "cards");
  assert.match(container.textContent, /Suggested prompts/);
  assert.match(container.textContent, /List selected meshes and shaders/);
  act(() => container.querySelectorAll("button")[1].click());
  assert.deepEqual(picked, ["s1", "s2"]);
});

test("AgentDialog handles Escape, backdrop click, focus restoration, and overlay occlusion", () => {
  const occlusion = [];

  function DialogHarness() {
    const [open, setOpen] = useState(false);
    return React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occ, count) => occlusion.push([occ, count]) },
      React.createElement(
        "div",
        null,
        React.createElement("button", { type: "button", id: "open-dialog", onClick: () => setOpen(true) }, "Open"),
        React.createElement(
          AgentDialog,
          {
            open,
            onClose: () => setOpen(false),
            title: "Confirm action",
            description: "Review changes before continuing.",
            size: "sm",
          },
          React.createElement("p", null, "Dialog body content"),
        ),
      ),
    );
  }

  const { container } = mount(DialogHarness);
  const opener = container.querySelector("#open-dialog");
  opener.focus();
  act(() => opener.click());

  const dialog = container.querySelector('[role="dialog"]');
  assert.ok(dialog);
  assert.equal(dialog.getAttribute("aria-modal"), "true");
  const titleEl = document.getElementById(dialog.getAttribute("aria-labelledby"));
  assert.equal(titleEl.textContent, "Confirm action");
  assert.deepEqual(occlusion.at(-1), [true, 1]);

  // Escape closes and restores focus to opener
  pressKey(document, "Escape");
  assert.equal(container.querySelector('[role="dialog"]'), null);
  assert.equal(document.activeElement, opener);
  assert.deepEqual(occlusion.at(-1), [false, 0]);

  // Reopen and close via backdrop click
  act(() => opener.click());
  assert.deepEqual(occlusion.at(-1), [true, 1]);
  act(() => container.querySelector('[data-overlay-backdrop="true"]').click());
  assert.equal(container.querySelector('[role="dialog"]'), null);
  assert.deepEqual(occlusion.at(-1), [false, 0]);
});

test("AgentDrawer supports side, width, Escape, backdrop dismiss, and occlusion tracking", () => {
  const occlusion = [];

  function DrawerHarness() {
    const [open, setOpen] = useState(true);
    return React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occ, count) => occlusion.push([occ, count]) },
      React.createElement(
        AgentDrawer,
        {
          open,
          onClose: () => setOpen(false),
          side: "left",
          width: "22rem",
          title: "Inspector",
        },
        React.createElement("div", null, "Inspector fields"),
      ),
    );
  }

  const { container } = mount(DrawerHarness);
  const drawer = container.querySelector('[role="dialog"]');
  assert.ok(drawer);
  assert.equal(drawer.dataset.side, "left");
  assert.equal(drawer.style.getPropertyValue("--av-agent-drawer-width"), "22rem");
  assert.deepEqual(occlusion.at(-1), [true, 1]);

  pressKey(document, "Escape");
  assert.equal(container.querySelector('[role="dialog"]'), null);
  assert.deepEqual(occlusion.at(-1), [false, 0]);
});

test("AgentContextMenu clamps position, navigates via keyboard, dismisses outside, and tracks occlusion", () => {
  const occlusion = [];
  const selected = [];
  const items = [
    { id: "copy", label: "Copy", shortcut: "Ctrl+C" },
    { id: "disabled-item", label: "Disabled", disabled: true },
    { id: "delete", label: "Delete", tone: "danger", separatorBefore: true },
  ];

  function MenuHarness() {
    const [open, setOpen] = useState(true);
    return React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occ, count) => occlusion.push([occ, count]) },
      React.createElement(
        "div",
        null,
        React.createElement("div", { id: "canvas-area" }, "Workspace"),
        React.createElement(AgentContextMenu, {
          open,
          x: 9999,
          y: 9999,
          items,
          onSelect: (item) => selected.push(item.id),
          onClose: () => setOpen(false),
        }),
      ),
    );
  }

  const { container } = mount(MenuHarness);
  const menu = container.querySelector('[role="menu"]');
  assert.ok(menu);
  assert.deepEqual(occlusion.at(-1), [true, 1]);
  assert.ok(menu.querySelector('[role="separator"]'));

  // Position clamped inside viewport
  const leftPx = Number.parseFloat(menu.style.left);
  const topPx = Number.parseFloat(menu.style.top);
  assert.ok(leftPx < 9999 && leftPx >= 8);
  assert.ok(topPx < 9999 && topPx >= 8);

  // ArrowDown skips disabled-item to highlight "delete", then Enter selects and closes
  pressKey(menu, "ArrowDown");
  const highlighted = menu.querySelector('[role="menuitem"][data-highlighted="true"]');
  assert.match(highlighted.textContent, /Delete/);
  pressKey(menu, "Enter");

  assert.deepEqual(selected, ["delete"]);
  assert.equal(container.querySelector('[role="menu"]'), null);
  assert.deepEqual(occlusion.at(-1), [false, 0]);

  // Verify outside pointerdown dismisses an open context menu
  const dismissReasons = [];
  const { container: outsideRoot } = mount(() => {
    const [open, setOpen] = useState(true);
    return React.createElement(
      "div",
      null,
      React.createElement("div", { id: "outside-surface" }, "Surface"),
      React.createElement(AgentContextMenu, {
        open,
        x: 24,
        y: 24,
        items,
        onSelect: () => {},
        onClose: () => {
          dismissReasons.push("closed");
          setOpen(false);
        },
      }),
    );
  });
  assert.ok(outsideRoot.querySelector('[role="menu"]'));
  pointerDown(outsideRoot.querySelector("#outside-surface"));
  assert.equal(outsideRoot.querySelector('[role="menu"]'), null);
  assert.deepEqual(dismissReasons, ["closed"]);
});

test("AgentOptionPicker defaults searchable based on item count (> 6)", () => {
  const shortItems = Array.from({ length: 6 }, (_, i) => ({ id: `i${i}`, label: `Item ${i}` }));
  const longItems = Array.from({ length: 7 }, (_, i) => ({ id: `i${i}`, label: `Item ${i}` }));

  const { container: shortRoot } = mount(AgentOptionPicker, { items: shortItems, onSelect: () => {} });
  act(() => shortRoot.querySelector(".av-agent-picker-trigger").click());
  assert.equal(shortRoot.querySelector(".av-agent-picker-search"), null);

  const { container: longRoot } = mount(AgentOptionPicker, { items: longItems, onSelect: () => {} });
  act(() => longRoot.querySelector(".av-agent-picker-trigger").click());
  assert.ok(longRoot.querySelector(".av-agent-picker-search"));
});

test("Stacked overlays keep occlusion active until the last overlay closes", () => {
  const occlusion = [];

  function StackedHarness() {
    const [dialogOpen, setDialogOpen] = useState(true);
    return React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occ, count) => occlusion.push([occ, count]) },
      React.createElement(
        AgentDialog,
        { open: dialogOpen, onClose: () => setDialogOpen(false), title: "Settings" },
        React.createElement(AgentOptionPicker, {
          items: [
            { id: "a", label: "Alpha" },
            { id: "b", label: "Beta" },
          ],
          selectedId: "a",
          onSelect: () => {},
        }),
      ),
    );
  }

  const { container } = mount(StackedHarness);
  assert.deepEqual(occlusion.at(-1), [true, 1]);

  // Open picker inside dialog -> activeCount becomes 2
  const trigger = container.querySelector(".av-agent-picker-trigger");
  act(() => trigger.click());
  assert.deepEqual(occlusion.at(-1), [true, 2]);

  // Pressing Escape closes picker first, leaving dialog open (count 1, still occluded)
  const listbox = container.querySelector('[role="listbox"]');
  pressKey(listbox, "Escape");
  assert.equal(trigger.getAttribute("aria-expanded"), "false");
  assert.ok(container.querySelector('[role="dialog"]'));
  assert.deepEqual(occlusion.at(-1), [true, 1]);

  // Second Escape closes dialog -> count 0, occluded false
  pressKey(document, "Escape");
  assert.equal(container.querySelector('[role="dialog"]'), null);
  assert.deepEqual(occlusion.at(-1), [false, 0]);
});
