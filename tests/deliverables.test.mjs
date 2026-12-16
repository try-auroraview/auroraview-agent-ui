import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act } from "react";
import { input, mount } from "./dom.mjs";
import {
  AgentDeliverableLibrary,
  AgentThreadIssuePill,
  AgentThreadOutputsPopover,
  isSafeDeliverableUrl,
} from "../dist/deliverables.js";

const sampleDeliverables = [
  {
    id: "out-vid",
    kind: "video",
    title: "shot010_turntable_v04.mp4",
    path: "/api/v1/artifacts/shot010_turntable_v04.mp4",
    previewUrl: "/api/v1/artifacts/shot010_turntable_v04.mp4",
    snippet: "Rendered 30fps preview from Maya viewport.",
    createdAt: "2026-12-16T12:00:00Z",
    sizeBytes: 4_800_000,
    durationMs: 42_000,
    sessionId: "sess-1",
    messageId: "msg-9",
    agentId: "maya-worker",
    issueKey: "ART-101",
  },
  {
    id: "out-img",
    kind: "image",
    title: "hero_lookdev_pass.png",
    path: "/api/v1/artifacts/hero_lookdev_pass.png",
    previewUrl: "https://cdn.example.com/hero_lookdev_pass.png",
    createdAt: "2026-12-16T11:30:00Z",
    sessionId: "sess-1",
    issueKey: "ART-101",
  },
  {
    id: "out-unsafe-img",
    kind: "image",
    title: "unsafe_script_preview.png",
    path: "javascript:alert(1)",
    previewUrl: "javascript:alert(1)",
    createdAt: "2026-12-16T10:00:00Z",
    sessionId: "sess-2",
    issueKey: "ART-202",
  },
  {
    id: "out-space",
    kind: "space",
    title: "Lighting & Blendshape Tweaker",
    path: "/api/v1/artifacts/space-1",
    createdAt: "2026-12-16T09:00:00Z",
    sessionId: "sess-2",
  },
];

test("isSafeDeliverableUrl allows relative, http/https, blob, data:image and blocks unsafe schemes", () => {
  assert.equal(isSafeDeliverableUrl("/api/v1/artifacts/demo.mp4"), true);
  assert.equal(isSafeDeliverableUrl("https://cdn.example.com/a.png"), true);
  assert.equal(isSafeDeliverableUrl("blob:http://localhost/abc"), true);
  assert.equal(isSafeDeliverableUrl("data:image/png;base64,AAAA"), true);
  assert.equal(isSafeDeliverableUrl("javascript:alert(1)"), false);
  assert.equal(isSafeDeliverableUrl("data:text/html,<script>alert(1)</script>"), false);
  assert.equal(isSafeDeliverableUrl("//evil.example/x.png"), false);
  assert.equal(isSafeDeliverableUrl("file:///C:/secret.txt"), false);
});

test("AgentDeliverableLibrary filters facets, blocks unsafe image src, renders systemSlot, and dispatches preview/jump", () => {
  const events = [];
  const { container } = mount(AgentDeliverableLibrary, {
    items: sampleDeliverables,
    systemSlot: React.createElement("div", { "data-testid": "host-system-slot" }, "Live DCC Outliner"),
    onPreview: (item) => events.push(["preview", item.id]),
    onJumpToTurn: (item) => events.push(["jump", item.id, item.sessionId]),
    onSelectionChange: (ids) => events.push(["select", ids]),
    onCreateSpace: () => events.push(["createSpace"]),
  });

  // Zero <a href> host safety
  assert.equal(container.querySelectorAll("a[href]").length, 0);

  // Safe image renders <img>; unsafe javascript: image falls back to SVG icon
  const safeCard = container.querySelector('[data-deliverable-id="out-img"]');
  assert.ok(safeCard.querySelector('img[src="https://cdn.example.com/hero_lookdev_pass.png"]'));
  const unsafeCard = container.querySelector('[data-deliverable-id="out-unsafe-img"]');
  assert.equal(unsafeCard.querySelector("img"), null);

  // Switch to Videos facet
  const videoNav = container.querySelector('.av-agent-deliv-rail [data-facet="video"]');
  act(() => {
    videoNav.click();
  });
  assert.equal(container.querySelectorAll(".av-agent-deliv-card").length, 1);
  assert.ok(container.textContent?.includes("00:42"));

  // Trigger Jump to turn
  const jumpBtn = [...container.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("Locate turn"),
  );
  act(() => {
    jumpBtn.click();
  });
  assert.deepEqual(events.at(-1), ["jump", "out-vid", "sess-1"]);

  // Switch to System files slot
  const sysNav = container.querySelector('.av-agent-deliv-rail [data-facet="system"]');
  act(() => {
    sysNav.click();
  });
  assert.ok(container.querySelector('[data-testid="host-system-slot"]'));
});

test("AgentThreadOutputsPopover searches and jumps to deliverables", () => {
  const events = [];
  const { container } = mount(AgentThreadOutputsPopover, {
    items: sampleDeliverables,
    onPreview: (item) => events.push(["preview", item.id]),
    onJumpToTurn: (item) => events.push(["jump", item.id]),
    onOpenLibrary: () => events.push(["library"]),
  });

  act(() => {
    container.querySelector('[data-testid="btn-thread-outputs-pill"]').click();
  });
  assert.equal(container.querySelectorAll(".av-agent-deliv-popover-row").length, 4);

  const search = container.querySelector('input[type="search"]');
  input(search, "turntable");
  assert.equal(container.querySelectorAll(".av-agent-deliv-popover-row").length, 1);

  const previewBtn = [...container.querySelectorAll(".av-agent-deliv-popover-row button")].find(
    (b) => b.textContent === "Preview",
  );
  act(() => {
    previewBtn.click();
  });
  assert.deepEqual(events.at(-1), ["preview", "out-vid"]);
});

test("AgentThreadIssuePill converts thread to issue or binds existing issue", async () => {
  const events = [];
  const { container, render } = mount(AgentThreadIssuePill, {
    boundIssue: null,
    recentIssues: [
      { id: "i-1", key: "ART-101", title: "Shoulder corrective sculpt", status: "in_progress" },
    ],
    onCreateIssue: () => events.push(["create"]),
    onBindIssue: (iss) => events.push(["bind", iss.key]),
    onOpenTracker: () => events.push(["openBoard"]),
  });

  act(() => {
    container.querySelector('[data-testid="btn-thread-issue-pill"]').click();
  });
  await act(async () => {
    container.querySelector('[data-testid="btn-convert-thread-to-issue"]').click();
  });
  assert.deepEqual(events.at(-1), ["create"]);

  render({
    boundIssue: {
      id: "i-1",
      key: "ART-101",
      title: "Shoulder corrective sculpt",
      status: "in_progress",
      sessionsCount: 2,
      prsCount: 1,
      artifactsCount: 3,
    },
    recentIssues: [],
    onOpenTracker: () => events.push(["openBoard"]),
  });
  assert.equal(
    container.querySelector('[data-testid="btn-thread-issue-pill"]').textContent,
    "ART-101",
  );
});
