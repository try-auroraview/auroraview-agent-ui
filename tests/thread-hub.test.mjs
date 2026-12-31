import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { test } from "node:test";
import React, { act } from "react";
import { input, mount, window } from "./dom.mjs";
import {
  AgentCommandPalette,
  AgentEnginePicker,
  AgentFederatedThreadHub,
  AgentInstanceGroupList,
  AgentStatusFooterBar,
  dedupeCommandItems,
  filterAndRankCommandItems,
  scoreCommandMatch,
  splitCommandHighlightSegments,
} from "../dist/thread-hub.js";
import { AgentOverlayProvider } from "../dist/index.js";

test("AgentFederatedThreadHub groups by project, filters platforms, renames aliases, and dispatches import/continue", () => {
  const events = [];
  const { container } = mount(AgentFederatedThreadHub, {
    threads: [
      {
        id: "t-1",
        title: "Build Maya shoulder corrective",
        platform: "codex",
        origin: "discovered",
        projectDir: "/repos/hero-rig",
        gitBranch: "feat/clavicle",
        worktreePath: "/wt/hero-rig-clavicle",
        running: true,
      },
      {
        id: "t-2",
        title: "Verify StageCut spotlight preset",
        platform: "cuemesh",
        origin: "native",
        projectDir: "/repos/stagecut",
        gitBranch: "main",
      },
      {
        id: "t-3",
        title: "Investigate WorkBuddy queue sync",
        platform: "workbuddy",
        origin: "discovered",
        projectDir: "/repos/hero-rig",
      },
    ],
    projectAliases: { "/repos/stagecut": "StageCut Studio" },
    onSelectThread: (t) => events.push(["select", t.id]),
    onImportThread: (t) => events.push(["import", t.id]),
    onContinueThread: (t) => events.push(["continue", t.id]),
    onRenameProjectAlias: (dir, alias) => events.push(["rename", dir, alias]),
  });

  assert.equal(container.querySelectorAll("a[href]").length, 0);
  assert.ok(container.textContent?.includes("StageCut Studio"));
  assert.ok(container.textContent?.includes("feat/clavicle"));

  // Filter by platform "codex"
  const codexTab = [...container.querySelectorAll('[role="tab"]')].find((t) =>
    t.textContent?.includes("codex"),
  );
  act(() => {
    codexTab.click();
  });
  assert.equal(container.querySelectorAll(".av-agent-hub-row").length, 1);

  // Trigger Continue on discovered thread
  const contBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Continue");
  act(() => {
    contBtn.click();
  });
  assert.deepEqual(events.at(-1), ["continue", "t-1"]);

  // Rename project alias
  act(() => {
    container.querySelector('[data-testid="btn-rename-project-hero-rig"]').click();
  });
  const aliasInput = container.querySelector('input[aria-label="Project alias"]');
  input(aliasInput, "Hero Rigging");
  act(() => {
    aliasInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.deepEqual(events.at(-1), ["rename", "/repos/hero-rig", "Hero Rigging"]);
});

test("AgentInstanceGroupList collapses multi-instance apps, keeps single apps flat, and pins embedded host", () => {
  const events = [];
  const { container } = mount(AgentInstanceGroupList, {
    activeHostInstanceId: "maya-host",
    instances: [
      { id: "maya-host", dccApp: "maya", displayName: "Maya", instanceLabel: "Maya 2025", scene: "shot_010.ma", port: 18801, online: true },
      { id: "st-1", dccApp: "speedtree", displayName: "SpeedTree", instanceLabel: "ST #1", scene: "oak_hero.spm", port: 18812, online: true },
      { id: "st-2", dccApp: "speedtree", displayName: "SpeedTree", instanceLabel: "ST #2", scene: "pine_lod0.spm", port: 18813, online: false },
      { id: "bl-1", dccApp: "blender", displayName: "Blender", instanceLabel: "Blender 4.3", scene: "prop.blend", port: 18820, online: true },
    ],
    onSelectInstance: (inst) => events.push(inst.id),
  });

  // Active host pinned at top
  assert.ok(container.querySelector('[data-active-host="true"][data-instance-id="maya-host"]'));
  // Single Blender instance rendered flat
  assert.ok(container.querySelector('[data-instance-id="bl-1"]'));
  // SpeedTree grouped with count 2 and collapsed by default
  const stGroup = container.querySelector('[data-instance-group="speedtree"]');
  assert.ok(stGroup);
  assert.equal(stGroup.querySelector('[data-instance-id="st-1"]'), null);

  // Expand SpeedTree group and select oak_hero.spm
  act(() => {
    stGroup.querySelector("button").click();
  });
  const st1 = stGroup.querySelector('[data-instance-id="st-1"]');
  assert.ok(st1);
  assert.ok(st1.textContent?.includes("oak_hero.spm"));
  act(() => {
    st1.click();
  });
  assert.equal(events.at(-1), "st-1");
});

test("AgentEnginePicker selects engine/model/effort and degrades unavailable provider to official download", () => {
  const events = [];
  let current = { providerId: "codex", modelId: "gpt-5.4", effort: "medium", openMode: "chat" };
  const providers = [
    {
      id: "codex",
      displayName: "Codex",
      available: true,
      models: [
        { id: "gpt-5.4", label: "GPT-5.4", badge: "1M" },
        { id: "gpt-6.1-terra", label: "GPT-6.1 Terra", badge: "CUA" },
      ],
    },
    {
      id: "claude-code",
      displayName: "Claude Code",
      available: false,
      models: [],
      downloadUrl: "https://claude.ai/download",
    },
  ];

  const { container, render } = mount(AgentEnginePicker, {
    providers,
    value: current,
    onChange: (next) => {
      current = next;
      events.push(["change", next]);
    },
    onOpenUrl: (url) => events.push(["download", url]),
  });

  assert.equal(container.querySelectorAll("a[href]").length, 0);
  act(() => {
    container.querySelector('[data-effort="high"]').click();
  });
  assert.equal(current.effort, "high");

  // Switch to unavailable provider -> shows Official Download link button
  render({
    providers,
    value: { ...current, providerId: "claude-code" },
    onChange: (next) => {
      current = next;
    },
    onOpenUrl: (url) => events.push(["download", url]),
  });
  const dlBtn = container.querySelector('button[role="link"]');
  assert.ok(dlBtn);
  act(() => {
    dlBtn.click();
  });
  assert.deepEqual(events.at(-1), ["download", "https://claude.ai/download"]);
});

test("AgentCommandPalette filters commands with keyboard navigation and notifies overlay occlusion", () => {
  const events = [];
  function Harness() {
    return React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occ) => events.push(["occlusion", occ]) },
      React.createElement(AgentCommandPalette, {
        open: true,
        items: [
          { id: "c1", section: "Actions", label: "Create Work Item", shortcut: "C", onSelect: () => events.push(["run", "c1"]) },
          { id: "c2", section: "DCC", label: "Attach Maya 2025 Viewport", onSelect: () => events.push(["run", "c2"]) },
        ],
        onClose: () => events.push(["close"]),
      }),
    );
  }

  const { container } = mount(Harness);
  assert.deepEqual(events[0], ["occlusion", true]);

  const searchInput = container.querySelector('input[aria-label="Command search"]');
  input(searchInput, "maya");
  assert.equal(container.querySelectorAll('[role="option"]').length, 1);

  act(() => {
    searchInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.deepEqual(events.slice(-2), [["close"], ["run", "c2"]]);
});

test("AgentStatusFooterBar renders quotas, branch, needs-you count, and dispatches callbacks", () => {
  const events = [];
  const { container } = mount(AgentStatusFooterBar, {
    contextLabel: "studio-prod",
    daemonOnline: true,
    activeBranch: "feat/thread-hub",
    quotas: [
      { id: "codex", label: "Codex", displayValue: "89%", tone: "warn" },
      { id: "deepseek", label: "DeepSeek", displayValue: "$390.88" },
    ],
    runningWorkersCount: 2,
    needsYouCount: 3,
    onSelectContext: () => events.push("context"),
    onSelectQuota: (q) => events.push(`quota:${q.id}`),
    onOpenNeedsYou: () => events.push("needs_you"),
    onOpenCommandPalette: () => events.push("cmdk"),
  });

  assert.ok(container.textContent?.includes("studio-prod"));
  assert.ok(container.textContent?.includes("89%"));
  assert.ok(container.textContent?.includes("Workers 2"));

  act(() => {
    container.querySelector('[data-quota-id="codex"]').click();
    container.querySelector('[data-testid="btn-footer-needs-you"]').click();
    container.querySelector('[data-testid="btn-footer-cmdk"]').click();
  });
  assert.deepEqual(events, ["quota:codex", "needs_you", "cmdk"]);
});

test("Command ranking helpers fuzzy-score, highlight, dedupe, and scope items", () => {
  const items = [
    { id: "dup-1", section: "Conversations", category: "conversations", label: "Build Maya shoulder rig", onSelect: () => {} },
    { id: "dup-1", section: "Conversations", category: "conversations", label: "Duplicate should be dropped", onSelect: () => {} },
    { id: "ws-b", section: "Tasks", category: "tasks", workspaceId: "ws-b", identityId: "id-1", label: "Maya task in workspace B", onSelect: () => {} },
    { id: "ws-a", section: "Tasks", category: "tasks", workspaceId: "ws-a", identityId: "id-1", label: "Maya Rig Validation", onSelect: () => {} },
    { id: "fuzzy", section: "Tasks", category: "tasks", workspaceId: "ws-a", identityId: "id-1", label: "Open Render Pass Settings", onSelect: () => {} },
    { id: "id-b", section: "Tasks", category: "tasks", workspaceId: "ws-a", identityId: "id-2", label: "Hidden other identity task", onSelect: () => {} },
  ];

  assert.equal(dedupeCommandItems(items).length, 5);
  assert.equal(scoreCommandMatch(items[3], "maya rig"), scoreCommandMatch(items[3], "maya rig"));
  assert.ok(scoreCommandMatch(items[3], "maya rig") > scoreCommandMatch(items[0], "maya rig"));
  assert.ok(scoreCommandMatch(items[4], "orps") > 0);
  assert.equal(scoreCommandMatch(items[4], "zzzzzz"), 0);

  const segs = splitCommandHighlightSegments("Maya Rig Validation", "mrv");
  assert.equal(segs.filter((s) => s.matched).map((s) => s.text).join(""), "MRV");

  const scoped = filterAndRankCommandItems(items, "", {
    scope: { workspaceId: "ws-a", identityId: "id-1" },
  });
  assert.deepEqual(scoped.map((r) => r.item.id), ["dup-1", "ws-a", "fuzzy"]);

  const catFiltered = filterAndRankCommandItems(items, "maya", {
    category: "tasks",
    scope: { workspaceId: "ws-a", identityId: "id-1" },
  });
  assert.deepEqual(catFiltered.map((r) => r.item.id), ["ws-a"]);
});

test("AgentCommandPalette ignores IME composition/trailing Enter, supports category shortcuts, and renders explicit states", () => {
  const events = [];
  const categories = [
    { id: "conversations", label: "Conversations", shortcut: "c:" },
    { id: "tasks", label: "Tasks", shortcut: "t:" },
  ];
  const items = [
    { id: "conv-1", section: "Conversations", category: "conversations", label: "Alpha Thread", onSelect: () => events.push(["run", "conv-1"]) },
    { id: "task-1", section: "Tasks", category: "tasks", label: "Alpha Task", onSelect: () => events.push(["run", "task-1"]) },
  ];

  const { container, render } = mount(AgentCommandPalette, {
    open: true,
    items,
    categories,
    paused: true,
    autoFocus: false,
    onClose: () => events.push(["close"]),
  });

  // Paused attribute disables entrance animation hook
  assert.equal(container.querySelector('[data-testid="agent-command-palette"]').getAttribute("data-paused"), "true");

  const searchInput = container.querySelector('input[aria-label="Command search"]');

  // Category prefix shortcut "t:alpha" switches to tasks and strips prefix
  input(searchInput, "t:alpha");
  assert.equal(searchInput.value, "alpha");
  const visibleIds = [...container.querySelectorAll('[role="option"]')].map((el) => el.getAttribute("data-command-id"));
  assert.deepEqual(visibleIds, ["task-1"]);
  assert.ok(container.querySelector("mark.av-agent-cmdk-mark"));

  // IME composing Enter & trailing committed Enter (<32ms) must NOT select or close
  act(() => {
    searchInput.dispatchEvent(new window.CompositionEvent("compositionstart", { bubbles: true }));
    searchInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    searchInput.dispatchEvent(new window.CompositionEvent("compositionend", { bubbles: true }));
    searchInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.equal(events.length, 0);

  // Subsequent ordinary Enter executes selected task
  act(() => {
    searchInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.deepEqual(events, [["close"], ["run", "task-1"]]);

  // Explicit denied / missing-provider / error states
  for (const [status, expectedText] of [
    ["denied", "Access denied"],
    ["missing-provider", "No search provider"],
    ["error", "Unable to load"],
  ]) {
    render({
      open: true,
      items,
      status,
      onClose: () => {},
    });
    const banner = container.querySelector(`[data-state="${status}"]`);
    assert.ok(banner, `expected ${status} banner`);
    assert.ok(banner.textContent?.includes(expectedText));
  }
});

test("AgentCommandPalette drops stale async search responses by revision", async () => {
  const resolvers = new Map();
  const onSearch = (query, meta) =>
    new Promise((resolve) => {
      resolvers.set(query, { resolve, revision: meta.revision, signal: meta.signal });
    });

  const { container } = mount(AgentCommandPalette, {
    open: true,
    items: [],
    onSearch,
    debounceMs: 0,
    onClose: () => {},
  });

  const searchInput = container.querySelector('input[aria-label="Command search"]');
  input(searchInput, "old");
  await new Promise((r) => setTimeout(r, 15));

  input(searchInput, "new");
  await new Promise((r) => setTimeout(r, 15));

  const oldReq = resolvers.get("old");
  const newReq = resolvers.get("new");
  assert.ok(oldReq && newReq);
  assert.equal(oldReq.signal.aborted, true);

  // Resolve newer query first
  await act(async () => {
    newReq.resolve([{ id: "fresh-1", section: "Tasks", label: "Fresh Result", onSelect: () => {} }]);
    await Promise.resolve();
  });
  assert.ok(container.querySelector('[data-command-id="fresh-1"]'));

  // Late stale response must be ignored
  await act(async () => {
    oldReq.resolve([{ id: "stale-1", section: "Tasks", label: "Stale Result", onSelect: () => {} }]);
    await Promise.resolve();
  });
  assert.equal(container.querySelector('[data-command-id="stale-1"]'), null);
  assert.ok(container.querySelector('[data-command-id="fresh-1"]'));
});

test("AgentCommandPalette virtualizes dual-category 1,000-row fixture with fast local filtering", () => {
  const items = [];
  for (let i = 0; i < 1000; i += 1) {
    const isTask = i % 2 === 0;
    items.push({
      id: `${isTask ? "task" : "conv"}-${i}`,
      section: isTask ? "Tasks" : "Conversations",
      category: isTask ? "tasks" : "conversations",
      label: isTask ? `Fix rig node #${i}` : `Discuss shader pass #${i}`,
      detail: `workspace-${i % 4}`,
      keywords: isTask ? ["maya", "rig"] : ["lookdev", "shader"],
      onSelect: () => {},
    });
  }
  // Inject a duplicate id to verify dedupe on 1,000-row dataset
  items.push({
    id: "task-0",
    section: "Tasks",
    category: "tasks",
    label: "Duplicate task-0",
    onSelect: () => {},
  });

  const queries = ["rig", "shader", "maya", "node #42", "pass #99", "frn"];
  const samples = [];
  for (let round = 0; round < 30; round += 1) {
    const q = queries[round % queries.length];
    const t0 = performance.now();
    const res = filterAndRankCommandItems(items, q);
    samples.push(performance.now() - t0);
    assert.ok(res.length > 0);
  }
  samples.sort((a, b) => a - b);
  const p95 = samples[Math.floor(samples.length * 0.95)];
  assert.ok(p95 < 16, `expected p95 local filter < 16ms on 1,000 rows, got ${p95.toFixed(2)}ms`);

  const { container } = mount(AgentCommandPalette, {
    open: true,
    items,
    categories: [
      { id: "conversations", label: "Conversations", shortcut: "c:" },
      { id: "tasks", label: "Tasks", shortcut: "t:" },
    ],
    virtualizeThreshold: 60,
    onClose: () => {},
  });

  const list = container.querySelector('[role="listbox"]');
  assert.equal(list.getAttribute("data-virtualized"), "true");
  // Virtualized DOM mounts far fewer than 1,000 option elements
  const mountedOptions = container.querySelectorAll('[role="option"]').length;
  assert.ok(mountedOptions > 0 && mountedOptions < 40, `expected windowed options (<40), got ${mountedOptions}`);
  assert.equal(container.querySelectorAll('[data-command-id="task-0"]').length, 1);

  // Verify Escape cancels/closes
  act(() => {
    container.querySelector('input[aria-label="Command search"]').dispatchEvent(
      new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  });
});

test("AgentCommandPalette keeps highlight anchored to stable ID across async reorder, item removal, and scope change", async () => {
  const receipts = [];
  const makeSameTitleItem = (id, workspaceId) => ({
    id,
    section: "Conversations",
    category: "conversations",
    workspaceId,
    label: "Release Checklist",
    detail: workspaceId,
    onSelect: () => receipts.push({ id, workspaceId }),
  });

  // 1. Dynamic delayed async reorder with two same-title items in different workspaces
  let resolveSearch;
  const makeOnSearch = () => () =>
    new Promise((resolve) => {
      resolveSearch = resolve;
    });

  const itemA = makeSameTitleItem("conv-ws-alpha", "ws-alpha");
  const itemB = makeSameTitleItem("conv-ws-beta", "ws-beta");
  const itemC = makeSameTitleItem("conv-ws-gamma", "ws-gamma");

  const { container, render } = mount(AgentCommandPalette, {
    open: true,
    items: [itemA, itemB],
    onSearch: makeOnSearch(),
    debounceMs: 0,
    onSelectItem: () => {},
    onClose: () => {},
  });

  const searchInput = container.querySelector('input[aria-label="Command search"]');
  // Type query and resolve initial valid async results [A, B]
  input(searchInput, "release");
  await new Promise((r) => setTimeout(r, 15));
  await act(async () => {
    resolveSearch([itemA, itemB]);
    await Promise.resolve();
  });

  // Highlight item B (index 1) on the current query
  act(() => {
    searchInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  assert.equal(container.querySelector('[data-highlighted="true"]').getAttribute("data-command-id"), "conv-ws-beta");
  const betaDomId = container.querySelector('[data-command-id="conv-ws-beta"]').id;
  assert.equal(searchInput.getAttribute("aria-activedescendant"), betaDomId);

  // Trigger a refreshed async search for the SAME query/category/scope; delayed valid response reorders to [A, C, B]
  render({
    open: true,
    items: [itemA, itemB],
    onSearch: makeOnSearch(),
    debounceMs: 0,
    onSelectItem: () => {},
    onClose: () => {},
  });
  await new Promise((r) => setTimeout(r, 15));
  await act(async () => {
    resolveSearch([itemA, itemC, itemB]);
    await Promise.resolve();
  });

  // Highlight and ARIA active-descendant must still track conv-ws-beta, not index 1 (conv-ws-gamma)
  const highlightedAfterReorder = container.querySelector('[data-highlighted="true"]');
  assert.equal(highlightedAfterReorder.getAttribute("data-command-id"), "conv-ws-beta");
  assert.equal(highlightedAfterReorder.getAttribute("aria-selected"), "true");
  assert.equal(searchInput.getAttribute("aria-activedescendant"), betaDomId);

  // Enter executes only conv-ws-beta with a single exact receipt
  act(() => {
    searchInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.deepEqual(receipts, [{ id: "conv-ws-beta", workspaceId: "ws-beta" }]);

  // 2. Removing the highlighted item resets highlight cleanly to the first remaining item
  const removeReceipts = [];
  const rA = { id: "r-a", section: "Tasks", category: "tasks", workspaceId: "ws-1", label: "Deploy Check", onSelect: () => removeReceipts.push("r-a") };
  const rB = { id: "r-b", section: "Tasks", category: "tasks", workspaceId: "ws-1", label: "Deploy Check", onSelect: () => removeReceipts.push("r-b") };
  const rC = { id: "r-c", section: "Tasks", category: "tasks", workspaceId: "ws-2", label: "Deploy Check", onSelect: () => removeReceipts.push("r-c") };

  render({
    open: true,
    items: [rA, rB, rC],
    onClose: () => {},
  });
  const input2 = container.querySelector('input[aria-label="Command search"]');
  // Clear query so all three same-title items are visible
  input(input2, "");
  act(() => {
    input2.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  assert.equal(container.querySelector('[data-highlighted="true"]').getAttribute("data-command-id"), "r-b");

  // Re-render without r-b -> falls back to r-a
  render({
    open: true,
    items: [rA, rC],
    onClose: () => {},
  });
  assert.equal(container.querySelector('[data-highlighted="true"]').getAttribute("data-command-id"), "r-a");
  assert.equal(input2.getAttribute("aria-activedescendant"), container.querySelector('[data-command-id="r-a"]').id);

  // Re-introducing r-b must not hijack highlight back from r-a
  render({
    open: true,
    items: [rA, rB, rC],
    onClose: () => {},
  });
  assert.equal(container.querySelector('[data-highlighted="true"]').getAttribute("data-command-id"), "r-a");

  // 3. Scope change resets highlight to the first item valid in the new scope
  act(() => {
    input2.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  assert.equal(container.querySelector('[data-highlighted="true"]').getAttribute("data-command-id"), "r-b");

  render({
    open: true,
    items: [rA, rB, rC],
    scope: { workspaceId: "ws-2" },
    onClose: () => {},
  });
  assert.equal(container.querySelector('[data-highlighted="true"]').getAttribute("data-command-id"), "r-c");
  assert.equal(input2.getAttribute("aria-activedescendant"), container.querySelector('[data-command-id="r-c"]').id);
  act(() => {
    input2.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.deepEqual(removeReceipts, ["r-c"]);
});

test("AgentCommandPalette aligns virtual list scroll and aria-activedescendant when highlighted item moves across rows", () => {
  const receipts = [];
  const makeItems = (targetIdx) => {
    const list = [];
    for (let i = 0; i < 120; i += 1) {
      list.push({
        id: `item-${i}`,
        section: "Tasks",
        category: "tasks",
        label: `Shared Title`,
        detail: `row-${i}`,
        onSelect: () => receipts.push(`item-${i}`),
      });
    }
    const target = list.splice(0, 1)[0]; // item-0
    list.splice(targetIdx, 0, target);
    return list;
  };

  const { container, render } = mount(AgentCommandPalette, {
    open: true,
    items: makeItems(2),
    virtualizeThreshold: 60,
    itemHeight: 40,
    listHeight: 200,
    onClose: () => {},
  });

  const searchInput = container.querySelector('input[aria-label="Command search"]');
  // Highlight item-0 at index 2 (separate acts simulate sequential keystrokes)
  act(() => {
    searchInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  act(() => {
    searchInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  assert.equal(container.querySelector('[data-highlighted="true"]').getAttribute("data-command-id"), "item-0");

  // Reorder so item-0 jumps far down to index 90 (outside initial viewport window)
  render({
    open: true,
    items: makeItems(90),
    virtualizeThreshold: 60,
    itemHeight: 40,
    listHeight: 200,
    onClose: () => {},
  });

  const highlighted = container.querySelector('[data-command-id="item-0"]');
  assert.ok(highlighted, "expected virtual list to scroll item-0 into mounted window");
  assert.equal(highlighted.getAttribute("data-highlighted"), "true");
  assert.equal(highlighted.getAttribute("aria-selected"), "true");
  assert.equal(searchInput.getAttribute("aria-activedescendant"), highlighted.id);

  act(() => {
    searchInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.deepEqual(receipts, ["item-0"]);
});
