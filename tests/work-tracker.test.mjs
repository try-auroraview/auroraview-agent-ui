import assert from "node:assert/strict";
import { test } from "node:test";
import { act } from "react";
import { input, mount, window } from "./dom.mjs";
import {
  WorkItemDetailDrawer,
  WorkItemsWorkspace,
  WorkKindBadge,
  WorkPriorityBars,
  WorkStatusGlyph,
  filterWorkItems,
  isSafeWorkUrl,
  parseWorkStructuredQuery,
} from "../dist/work-tracker.js";

const sampleItems = [
  {
    id: "wi-1",
    key: "ART-101",
    title: "Fix hero rig shoulder deformation",
    description: "Corrective blendshape pops at 90deg elevation in Maya 2025.",
    kind: "bug",
    status: "in_progress",
    priority: "urgent",
    assignee: "alice",
    project: "hero-rig",
    dccApp: "maya",
    labels: ["rigging", "shot-010"],
    subtaskCount: 2,
    linkedPrs: [
      {
        id: "pr-1",
        repo: "studio/hero-rig",
        number: 42,
        title: "Adjust clavicle corrective sculpt",
        url: "https://github.com/studio/hero-rig/pull/42",
        branch: "fix/clavicle-sculpt",
        status: "open",
        ciStatus: "passed",
      },
      {
        id: "pr-unsafe",
        repo: "studio/hero-rig",
        number: 99,
        title: "Unsafe script link",
        url: "javascript:alert(1)",
        status: "open",
        ciStatus: "failed",
      },
    ],
    boundSessions: [
      {
        sessionId: "sess-rig-1",
        agentId: "rig-specialist",
        label: "Rigging Worker",
        role: "subagent",
        state: "running",
      },
    ],
    linkedArtifacts: [
      {
        outputId: "out-1",
        kind: "video",
        title: "turntable_v04.mp4",
        path: "renders/turntable_v04.mp4",
      },
    ],
    externalBindings: [
      {
        trackerId: "jira-prod",
        driver: "jira",
        externalId: "10042",
        externalKey: "PROD-101",
        syncDirection: "bidirectional",
        syncState: "synced",
      },
    ],
    comments: [
      {
        id: "c-1",
        author: "lead-td",
        body: "Please verify viewport playback at 24fps.",
        createdAt: "2026-12-16T10:00:00Z",
      },
    ],
  },
  {
    id: "wi-2",
    key: "ART-102",
    title: "Export LOD0 USD mesh from Blender",
    kind: "dcc_task",
    status: "todo",
    priority: "high",
    assignee: "bob",
    project: "env-forest",
    dccApp: "blender",
    labels: ["usd"],
  },
  {
    id: "wi-3",
    key: "ART-103",
    title: "Archive deprecated shader library",
    kind: "task",
    status: "done",
    priority: "low",
    assignee: "alice",
    project: "hero-rig",
    dccApp: "maya",
  },
];

const sampleSubtasks = [
  {
    id: "wi-1-sub-1",
    key: "ART-101.1",
    title: "Bake corrective pose driver",
    kind: "subtask",
    parentId: "wi-1",
    parentKey: "ART-101",
    status: "done",
    priority: "high",
  },
  {
    id: "wi-1-sub-2",
    key: "ART-101.2",
    title: "Run Maya skin-weight validation",
    kind: "subtask",
    parentId: "wi-1",
    parentKey: "ART-101",
    status: "in_progress",
    priority: "medium",
  },
];

test("parseWorkStructuredQuery and filterWorkItems handle qualifiers and free text", () => {
  const parsed = parseWorkStructuredQuery("is:open type:dcc_task dcc:blender LOD0");
  assert.equal(parsed.isState, "open");
  assert.equal(parsed.kind, "dcc_task");
  assert.equal(parsed.dccApp, "blender");
  assert.equal(parsed.freeText, "lod0");

  const matched = filterWorkItems(sampleItems, {
    query: "is:open type:dcc_task dcc:blender LOD0",
  });
  assert.deepEqual(matched.map((i) => i.key), ["ART-102"]);

  const closed = filterWorkItems(sampleItems, {
    query: "is:closed project:hero-rig",
  });
  assert.deepEqual(closed.map((i) => i.key), ["ART-103"]);

  const urgent = filterWorkItems(sampleItems, {
    query: "priority:urgent has:pr shoulder",
  });
  assert.deepEqual(urgent.map((i) => i.key), ["ART-101"]);
});

test("isSafeWorkUrl permits http/https and rejects javascript/data/file protocols", () => {
  assert.equal(isSafeWorkUrl("https://github.com/org/repo/pull/1"), true);
  assert.equal(isSafeWorkUrl("http://localhost:8080/issues/1"), true);
  assert.equal(isSafeWorkUrl("javascript:alert(1)"), false);
  assert.equal(isSafeWorkUrl("data:text/html,<script>alert(1)</script>"), false);
  assert.equal(isSafeWorkUrl("file:///etc/passwd"), false);
  assert.equal(isSafeWorkUrl(""), false);
  assert.equal(isSafeWorkUrl(null), false);
});

test("WorkItemsWorkspace renders grouped list, filters, creates items, and keeps zero a[href]", async () => {
  const events = [];
  const { container } = mount(WorkItemsWorkspace, {
    items: sampleItems,
    prs: [
      {
        ...sampleItems[0].linkedPrs[0],
        issueId: "wi-1",
        issueKey: "ART-101",
        issueTitle: sampleItems[0].title,
        issueStatus: "in_progress",
        project: "hero-rig",
      },
      {
        ...sampleItems[0].linkedPrs[1],
        issueId: "wi-1",
        issueKey: "ART-101",
        issueTitle: sampleItems[0].title,
        issueStatus: "in_progress",
        project: "hero-rig",
      },
    ],
    projects: [
      { id: "hero-rig", name: "hero-rig", count: 2, openCount: 1, doneCount: 1 },
    ],
    sources: [
      { id: "jira-prod", driver: "jira", name: "Studio Jira", enabled: true, healthStatus: "online" },
    ],
    externalItems: [
      {
        trackerId: "jira-prod",
        driver: "jira",
        externalId: "PROD-999",
        title: "Verify Houdini pyro cache paths",
        rawStatus: "Open",
      },
    ],
    needsYouItems: [
      {
        id: "apr-7",
        kind: "approval",
        title: "Approve Maya batch export",
        summary: "Write 12 USD files to shot/010",
      },
    ],
    onSelectItem: (id) => events.push(["select", id]),
    onCreateItem: (draft) => events.push(["create", draft]),
    onOpenUrl: (url) => events.push(["openUrl", url]),
    onImportExternal: (ext) => events.push(["importExt", ext.externalId]),
    onDispatchExternal: (ext) => events.push(["dispatchExt", ext.externalId]),
    onResolveApproval: (id, approve) => events.push(["resolve", id, approve]),
  });

  // Zero <a href> host safety across entire workspace
  assert.equal(container.querySelectorAll("a[href]").length, 0);

  // List renders items and allows selecting one
  const row = container.querySelector('[data-testid="issue-card-ART-101"]');
  assert.ok(row, "expected ART-101 row in list");
  act(() => {
    row.click();
  });
  assert.deepEqual(events.at(-1), ["select", "wi-1"]);

  // Open new issue modal and submit
  const newBtn = [...container.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === "New" || b.textContent?.includes("New"),
  );
  assert.ok(newBtn);
  act(() => {
    newBtn.click();
  });
  const form = container.querySelector('[data-testid="create-issue-form"]');
  assert.ok(form, "expected create modal form");
  const titleInput = form.querySelector("input");
  input(titleInput, "Build quadruped auto-rig");
  await act(async () => {
    form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  });
  assert.equal(events.at(-1)[0], "create");
  assert.equal(events.at(-1)[1].title, "Build quadruped auto-rig");

  // Switch to PRs tab: safe URL is a button[role=link], unsafe URL is plain span
  const prsTab = [...container.querySelectorAll('[role="tab"]')].find((t) =>
    t.textContent?.includes("PRs"),
  );
  assert.ok(prsTab);
  act(() => {
    prsTab.click();
  });
  assert.equal(container.querySelectorAll("a[href]").length, 0);
  const safePrBtn = container.querySelector(
    'button[role="link"][data-url="https://github.com/studio/hero-rig/pull/42"]',
  );
  assert.ok(safePrBtn, "expected safe PR button link");
  assert.equal(
    container.querySelector('button[role="link"][data-url^="javascript:"]'),
    null,
    "unsafe PR URL must not render interactive link",
  );
  act(() => {
    safePrBtn.click();
  });
  assert.deepEqual(events.at(-1), ["openUrl", "https://github.com/studio/hero-rig/pull/42"]);

  // Switch to Projects tab and trigger external import
  const projectsTab = [...container.querySelectorAll('[role="tab"]')].find((t) =>
    t.textContent?.includes("Projects"),
  );
  assert.ok(projectsTab);
  act(() => {
    projectsTab.click();
  });
  const importBtn = [...container.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("Import as Issue"),
  );
  assert.ok(importBtn);
  act(() => {
    importBtn.click();
  });
  assert.deepEqual(events.at(-1), ["importExt", "PROD-999"]);

  // Switch to Board tab and verify Kanban columns exist
  const boardTab = [...container.querySelectorAll('[role="tab"]')].find((t) =>
    t.textContent?.includes("Board"),
  );
  assert.ok(boardTab);
  act(() => {
    boardTab.click();
  });
  assert.ok(container.querySelectorAll(".av-agent-wt-col").length >= 4);

  // Switch to Needs You tab and approve item
  const needsYouTab = [...container.querySelectorAll('[role="tab"]')].find((t) =>
    t.textContent?.includes("Needs You"),
  );
  assert.ok(needsYouTab);
  act(() => {
    needsYouTab.click();
  });
  const approveBtn = [...container.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("Approve & Execute"),
  );
  assert.ok(approveBtn);
  act(() => {
    approveBtn.click();
  });
  assert.deepEqual(events.at(-1), ["resolve", "apr-7", true]);
});

test("WorkItemDetailDrawer supports subtasks, PR url safety, sync preview, and custom labels", async () => {
  const events = [];
  const { container } = mount(WorkItemDetailDrawer, {
    item: sampleItems[0],
    subtasks: sampleSubtasks,
    syncPreview: {
      issueId: "wi-1",
      externalId: "PROD-101",
      targetStatus: "Done",
      summary: "Will close linked sprint subtask",
    },
    labels: {
      subtasksHeading: "Child Tasks",
      executeSync: "Confirm Push",
    },
    onClose: () => events.push(["close"]),
    onCreateSubtask: (parent, title) => events.push(["subtask", parent.key, title]),
    onOpenSession: (sess) => events.push(["session", sess.sessionId]),
    onLocateArtifact: (art) => events.push(["artifact", art.outputId]),
    onExecuteSync: (item, target) => events.push(["sync", item.key, target]),
    onOpenUrl: (url) => events.push(["openUrl", url]),
  });

  // Zero <a href> host safety
  assert.equal(container.querySelectorAll("a[href]").length, 0);

  // Custom labels rendered
  assert.ok(container.textContent?.includes("Child Tasks"));
  assert.ok(container.textContent?.includes("Confirm Push"));

  // Safe PR opens via callback; unsafe javascript: PR is not a role=link button
  const prBtn = container.querySelector(
    'button[role="link"][data-url="https://github.com/studio/hero-rig/pull/42"]',
  );
  assert.ok(prBtn);
  act(() => {
    prBtn.click();
  });
  assert.deepEqual(events.at(-1), ["openUrl", "https://github.com/studio/hero-rig/pull/42"]);
  assert.equal(
    container.querySelector('button[role="link"][data-url^="javascript:"]'),
    null,
  );

  // Execute sync preview callback
  const syncBtn = container.querySelector('[data-testid="btn-execute-sync"]');
  assert.ok(syncBtn);
  act(() => {
    syncBtn.click();
  });
  assert.deepEqual(events.at(-1), ["sync", "ART-101", "Done"]);

  // Add inline subtask
  const addSubBtn = [...container.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("Add sub-task"),
  );
  assert.ok(addSubBtn);
  act(() => {
    addSubBtn.click();
  });
  const subInput = container.querySelector('input[placeholder*="sub-task" i]');
  assert.ok(subInput);
  input(subInput, "Verify clavicle weight normalization");
  const subForm = subInput.closest("form");
  await act(async () => {
    subForm.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  });
  assert.deepEqual(events.at(-1), [
    "subtask",
    "ART-101",
    "Verify clavicle weight normalization",
  ]);

  // Trigger artifact locate
  const artBtn = [...container.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("Locate turn"),
  );
  assert.ok(artBtn);
  act(() => {
    artBtn.click();
  });
  assert.deepEqual(events.at(-1), ["artifact", "out-1"]);
});

test("WorkStatusGlyph, WorkPriorityBars, and WorkKindBadge render accessible visual indicators", () => {
  const { container: g } = mount(WorkStatusGlyph, { status: "in_progress" });
  assert.ok(g.querySelector("svg"));

  const { container: p } = mount(WorkPriorityBars, { priority: "urgent" });
  assert.ok(p.querySelector("svg"));

  const { container: k } = mount(WorkKindBadge, { kind: "dcc_task" });
  assert.ok(k.textContent?.toLowerCase().includes("dcc"));
});
