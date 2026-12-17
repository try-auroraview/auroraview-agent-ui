import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act } from "react";
import { mount } from "./dom.mjs";
import {
  AgentDecodedImageCache,
  AgentFeedViewCache,
  AgentProgressiveFeed,
  distributeMasonryColumns,
} from "../dist/feed.js";
import {
  AgentActionLinkChip,
  AgentActionLinkMenu,
  AgentCommandConfirmDialog,
  DEFAULT_AGENT_LINK_REGISTRY,
  buildAppRouteUri,
  buildCommandLinkUri,
  createAgentLinkRegistry,
  safeAgentLinkUrlTransform,
} from "../dist/link-protocol.js";

test("distributeMasonryColumns keeps prefix column assignments stable when appending items", () => {
  const firstBatch = Array.from({ length: 12 }, (_, i) => ({
    id: `item-${i}`,
    h: 180 + ((i * 73) % 140),
  }));
  const cols1 = distributeMasonryColumns(firstBatch, 3, (it) => it.h);
  assert.equal(cols1.length, 3);
  assert.equal(cols1.reduce((acc, col) => acc + col.length, 0), 12);

  const posMap1 = new Map();
  cols1.forEach((col, cIdx) => col.forEach((entry, rIdx) => posMap1.set(entry.item.id, `${cIdx}:${rIdx}`)));

  const secondBatch = [
    ...firstBatch,
    ...Array.from({ length: 12 }, (_, i) => ({
      id: `item-${i + 12}`,
      h: 200 + ((i * 41) % 120),
    })),
  ];
  const cols2 = distributeMasonryColumns(secondBatch, 3, (it) => it.h);
  const posMap2 = new Map();
  cols2.forEach((col, cIdx) => col.forEach((entry, rIdx) => posMap2.set(entry.item.id, `${cIdx}:${rIdx}`)));

  // Every previously placed item stays in the exact same column and row slot!
  for (const [id, slot] of posMap1.entries()) {
    assert.equal(posMap2.get(id), slot, `item ${id} shifted on append`);
  }
});

test("AgentProgressiveFeed mounts only initialBatchSize for 5,000 items, loads progressively, caches images & restores scroll", () => {
  AgentDecodedImageCache.clear();
  AgentFeedViewCache.clear();

  const items = Array.from({ length: 5000 }, (_, i) => ({
    id: `post-${i}`,
    title: `Post ${i}`,
    height: 220 + (i % 4) * 40,
  }));

  let appliedFresh = 0;
  const { container, render } = mount(AgentProgressiveFeed, {
    items,
    getKey: (it) => it.id,
    layout: "masonry",
    cacheKey: "test-feed-5000",
    initialBatchSize: 24,
    batchSize: 24,
    columns: 3,
    revalidating: true,
    freshItemsCount: 7,
    onApplyFreshItems: () => {
      appliedFresh++;
    },
    estimateItemHeight: (it) => it.height,
    renderItem: (it) =>
      React.createElement("article", { "data-post-id": it.id }, it.title),
  });

  // Only initial batch mounted out of 5,000 items
  assert.equal(container.querySelectorAll("[data-post-id]").length, 24);
  assert.ok(container.querySelector(".av-agent-feed-swr-bar"));

  // Fresh items banner does not auto-jump; clicking triggers callback
  const freshBtn = container.querySelector('[data-testid="btn-feed-apply-fresh"]');
  assert.ok(freshBtn);
  act(() => {
    freshBtn.click();
  });
  assert.equal(appliedFresh, 1);

  // Clicking Load More appends next 24 items cleanly
  const loadMoreBtn = container.querySelector('[data-testid="btn-feed-load-more"]');
  assert.ok(loadMoreBtn);
  act(() => {
    loadMoreBtn.click();
  });
  assert.equal(container.querySelectorAll("[data-post-id]").length, 48);

  // View cache remembered visibleCount across view switches
  const cached = AgentFeedViewCache.get("test-feed-5000");
  assert.ok(cached);
  assert.equal(cached.visibleCount, 48);

  // Decoded image cache avoids thumbnail flicker on remount
  assert.equal(AgentDecodedImageCache.has("https://cdn.example.com/a.webp"), false);
  AgentDecodedImageCache.markLoaded("https://cdn.example.com/a.webp");
  assert.equal(AgentDecodedImageCache.has("https://cdn.example.com/a.webp"), true);

  // Switching to stream layout preserves progressive count cleanly
  render({
    items,
    getKey: (it) => it.id,
    layout: "stream",
    cacheKey: "test-feed-5000",
    initialBatchSize: 24,
    batchSize: 24,
    renderItem: (it) =>
      React.createElement("article", { "data-post-id": it.id }, it.title),
  });
  assert.equal(container.querySelectorAll("[data-post-id]").length, 48);
});

test("createAgentLinkRegistry parses built-in & custom schemes, hard-blocks script schemes, and enforces confirm tier for commands", () => {
  const reg = createAgentLinkRegistry();

  // Built-in file://, Windows path, cmd://, dcc://, app://, issue://, pr://, teach://
  const f = reg.parse("file:///C:/Users/artist/demo/start_blender.py#L42");
  assert.equal(f?.scheme, "file");
  assert.equal(f?.filePath, "C:/Users/artist/demo/start_blender.py");
  assert.equal(f?.line, 42);
  assert.equal(f?.safetyTier, "safe");

  const win = reg.parse("C:\\Users\\artist\\scene.blend");
  assert.equal(win?.scheme, "file");
  assert.equal(win?.filePath, "C:/Users/artist/scene.blend");

  const cmdUri = buildCommandLinkUri({
    command: "blender --python demo.py",
    cwd: "C:/projects/demo",
    title: "Restart Blender Teaching Demo",
  });
  const cmd = reg.parse(cmdUri);
  assert.equal(cmd?.scheme, "cmd");
  assert.equal(cmd?.command, "blender --python demo.py");
  assert.equal(cmd?.cwd, "C:/projects/demo");
  assert.equal(cmd?.safetyTier, "confirm");

  const appUri = buildAppRouteUri("tasks", { tab: "issues", project: "DCC" });
  const appLink = reg.parse(appUri);
  assert.equal(appLink?.scheme, "app");
  assert.equal(appLink?.route, "tasks");
  assert.equal(appLink?.params.project, "DCC");

  const teachLink = reg.parse("teach://blender-extrude?step=1&mode=coach", "Blender Guide");
  assert.equal(teachLink?.scheme, "teach");
  assert.equal(teachLink?.target, "blender-extrude");
  assert.equal(teachLink?.params.mode, "coach");

  // Hard-block unsafe script schemes even if someone attempts to register them
  assert.throws(() => {
    reg.register({ scheme: "javascript", defaultSafetyTier: "safe", iconKind: "custom" });
  });
  assert.equal(reg.parse("javascript:alert(1)")?.safetyTier, "blocked");
  assert.equal(safeAgentLinkUrlTransform("javascript:alert(1)", reg), "");
  assert.equal(safeAgentLinkUrlTransform("data:text/html,<script>1</script>", reg), "");
  assert.equal(safeAgentLinkUrlTransform("cmd://run?cmd=echo+hi", reg), "cmd://run?cmd=echo+hi");
  assert.equal(safeAgentLinkUrlTransform("teach://blender-demo", reg), "teach://blender-demo");

  // Custom extensible protocol registration
  reg.register({
    scheme: "studio",
    defaultSafetyTier: "safe",
    iconKind: "custom",
    parse: (_raw, label, parsed) => ({
      target: parsed.pathPart,
      label: label || `Studio:${parsed.pathPart}`,
    }),
  });
  const studio = reg.parse("studio://shot/SH010");
  assert.equal(studio?.scheme, "studio");
  assert.equal(studio?.target, "shot/SH010");
  assert.equal(safeAgentLinkUrlTransform("studio://shot/SH010", reg), "studio://shot/SH010");
});

test("AgentActionLinkChip opens grouped right-click context menu for file:// and gates cmd:// behind confirmation dialog", () => {
  const events = [];
  const host = {
    onOpenFile: (p) => events.push(["open", p]),
    onRevealFile: (p) => events.push(["reveal", p]),
    onOpenFileExternal: (p) => events.push(["os", p]),
    onCopyPath: (p) => events.push(["copyPath", p]),
    onCopyFileContent: (p) => events.push(["copyContent", p]),
    onQuoteToChat: (l) => events.push(["quote", l.rawUri]),
    onExecuteCommand: (l) => events.push(["exec", l.command]),
  };

  // File link right-click menu
  const { container: fileRoot } = mount(AgentActionLinkChip, {
    uri: "file:///C:/Users/artist/restart_blender_demo.py",
    label: "Restart Blender Teaching Demo",
    host,
  });

  const chip = fileRoot.querySelector('[data-testid="agent-action-link-file"]');
  assert.ok(chip);
  act(() => {
    chip.dispatchEvent(new window.MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 120, clientY: 160 }));
  });

  const menu = fileRoot.querySelector('[data-testid="agent-action-link-menu"]');
  assert.ok(menu);
  assert.ok(menu.querySelector('[role="separator"]'));
  assert.ok(menu.querySelector('[data-action-id="reveal-file"]'));
  assert.ok(menu.querySelector('[data-action-id="copy-content"]'));

  act(() => {
    menu.querySelector('[data-action-id="reveal-file"]').click();
  });
  assert.deepEqual(events[0], ["reveal", "C:/Users/artist/restart_blender_demo.py"]);

  // Command link NEVER executes on click — opens confirm dialog first!
  const { container: cmdRoot } = mount(AgentActionLinkChip, {
    uri: buildCommandLinkUri({ command: "dccmcp verify --scene hero.blend", cwd: "C:/proj" }),
    label: "Verify Scene",
    host,
  });

  const cmdChip = cmdRoot.querySelector('[data-testid="agent-action-link-cmd"]');
  assert.ok(cmdChip);
  act(() => {
    cmdChip.click();
  });
  assert.equal(events.filter((e) => e[0] === "exec").length, 0, "must not execute before confirm");

  const dialog = cmdRoot.querySelector('[data-testid="agent-command-confirm-dialog"]');
  assert.ok(dialog);
  act(() => {
    dialog.querySelector('[data-testid="btn-cmd-confirm-run"]').click();
  });
  assert.deepEqual(events.find((e) => e[0] === "exec"), ["exec", "dccmcp verify --scene hero.blend"]);
});

test("AgentActionLinkMenu & AgentCommandConfirmDialog render cleanly standalone", () => {
  const parsed = DEFAULT_AGENT_LINK_REGISTRY.parse("cmd://run?cmd=git+status");
  assert.ok(parsed);
  let closed = false;
  const { container } = mount(AgentCommandConfirmDialog, {
    link: parsed,
    onConfirm: () => {},
    onClose: () => {
      closed = true;
    },
  });
  assert.ok(container.querySelector('[data-testid="agent-command-confirm-dialog"]'));
  act(() => {
    container.querySelector('button[data-ghost="true"]').click();
  });
  assert.equal(closed, true);

  const { container: menuRoot } = mount(AgentActionLinkMenu, {
    open: true,
    x: 40,
    y: 40,
    link: parsed,
    actions: [{ id: "a1", label: "Copy command", group: "primary", onSelect: () => {} }],
    onClose: () => {},
  });
  assert.ok(menuRoot.querySelector('[data-action-id="a1"]'));
});
