import assert from "node:assert/strict";
import test from "node:test";
import { act, createElement as h, useState } from "react";
import { mount, input, window } from "./dom.mjs";

if (!globalThis.DOMRect && window.DOMRect) {
  globalThis.DOMRect = window.DOMRect;
}
import {
  AGENT_LIVE_WORKSPACE_SCHEMA,
  AgentLiveWorkspace,
  applyAgentLiveWorkspaceEvent,
  createAgentLiveWorkspaceState,
  inspectAgentLiveWorkspace,
  validatePluginSurfaceDescriptor,
} from "@auroraview/agent-ui";

function makeSampleSurface(overrides = {}) {
  return {
    id: "surface-1",
    title: "Lookdev review",
    sessionId: "sess-1",
    taskId: "task-1",
    revision: 1,
    saveState: "idle",
    nodes: [
      {
        id: "gallery-1",
        kind: "image-gallery",
        title: "Renders",
        images: [{ id: "img-1", src: "https://example.invalid/a.png", alt: "Render A" }],
      },
      {
        id: "table-1",
        kind: "data-table",
        title: "Metrics",
        columns: [
          { id: "name", label: "Name" },
          { id: "value", label: "Value" },
        ],
        rows: [{ id: "row-1", name: "Exposure", value: 0.25 }],
      },
      {
        id: "form-1",
        kind: "parameter-form",
        title: "Controls",
        fields: [
          { id: "exposure", label: "Exposure", kind: "number", min: -4, max: 4, step: 0.1 },
          { id: "note", label: "Note", kind: "text" },
        ],
        values: { exposure: 0.25, note: "Initial" },
      },
    ],
    ...overrides,
  };
}

test("live workspace starts chat-first, promotes a surface, docks chat, and restores", () => {
  let state = createAgentLiveWorkspaceState({ surfaces: [makeSampleSurface()] });
  assert.equal(state.schema, AGENT_LIVE_WORKSPACE_SCHEMA);
  assert.equal(state.layout.mode, "chat-first");
  assert.equal(state.layout.promotedSurfaceId, null);

  const promoted = applyAgentLiveWorkspaceEvent(state, {
    eventId: "e-promote",
    source: "user",
    type: "layout.propose",
    surfaceId: "surface-1",
    mode: "surface-focus",
    dockSide: "left",
  });
  assert.equal(promoted.receipt.status, "applied");
  state = promoted.state;
  assert.equal(state.layout.mode, "surface-focus");
  assert.equal(state.layout.promotedSurfaceId, "surface-1");
  assert.equal(state.layout.dockSide, "left");

  const restored = applyAgentLiveWorkspaceEvent(state, {
    eventId: "e-restore",
    source: "user",
    type: "layout.restore",
  });
  assert.equal(restored.receipt.status, "applied");
  assert.equal(restored.state.layout.mode, "chat-first");
  assert.equal(restored.state.layout.promotedSurfaceId, null);
});

test("user pin blocks automatic agent layout proposals until unpinned", () => {
  let state = createAgentLiveWorkspaceState({ surfaces: [makeSampleSurface()] });
  state = applyAgentLiveWorkspaceEvent(state, {
    eventId: "e-pin",
    source: "user",
    type: "layout.pin",
  }).state;
  assert.equal(state.layout.pinned, true);

  const blocked = applyAgentLiveWorkspaceEvent(state, {
    eventId: "e-agent-propose",
    source: "agent",
    type: "layout.propose",
    surfaceId: "surface-1",
  });
  assert.equal(blocked.receipt.status, "rejected");
  assert.equal(blocked.receipt.reason, "layout-pinned");
  assert.equal(blocked.state.layout.mode, "chat-first");

  const noop = applyAgentLiveWorkspaceEvent(blocked.state, {
    eventId: "e-pin-again",
    source: "user",
    type: "layout.pin",
  });
  assert.equal(noop.receipt.status, "noop");

  const unpinned = applyAgentLiveWorkspaceEvent(noop.state, {
    eventId: "e-unpin",
    source: "user",
    type: "layout.unpin",
  });
  assert.equal(unpinned.receipt.status, "applied");
  assert.equal(unpinned.state.layout.pinned, false);

  const allowed = applyAgentLiveWorkspaceEvent(unpinned.state, {
    eventId: "e-agent-propose-2",
    source: "agent",
    type: "layout.propose",
    surfaceId: "surface-1",
  });
  assert.equal(allowed.receipt.status, "applied");
  assert.equal(allowed.state.layout.promotedSurfaceId, "surface-1");
});

test("incremental patches update only the targeted node and keep sibling references", () => {
  const initial = createAgentLiveWorkspaceState({ surfaces: [makeSampleSurface()] });
  const prevNodes = initial.surfaces["surface-1"].nodes;

  const patched = applyAgentLiveWorkspaceEvent(initial, {
    eventId: "e-patch-form",
    source: "agent",
    type: "surface.set-value",
    surfaceId: "surface-1",
    nodeId: "form-1",
    baseRevision: 1,
    fieldId: "note",
    value: "Updated note",
  });
  assert.equal(patched.receipt.status, "applied");
  assert.equal(patched.receipt.revision, 2);

  const nextNodes = patched.state.surfaces["surface-1"].nodes;
  assert.equal(nextNodes[0], prevNodes[0]); // gallery untouched
  assert.equal(nextNodes[1], prevNodes[1]); // table untouched
  assert.notEqual(nextNodes[2], prevNodes[2]); // form updated
  assert.equal(nextNodes[2].values.note, "Updated note");

  const cellUpdated = applyAgentLiveWorkspaceEvent(patched.state, {
    eventId: "e-cell",
    source: "host",
    type: "surface.set-cell",
    surfaceId: "surface-1",
    nodeId: "table-1",
    baseRevision: 2,
    rowId: "row-1",
    columnId: "value",
    value: 1.0,
  });
  assert.equal(cellUpdated.receipt.status, "applied");
  assert.equal(cellUpdated.receipt.revision, 3);
  assert.equal(cellUpdated.state.surfaces["surface-1"].nodes[1].rows[0].value, 1.0);
  assert.equal(cellUpdated.state.surfaces["surface-1"].nodes[0], prevNodes[0]);
});

test("stale revision conflicts, duplicate replays, and denied capabilities return explicit receipts", () => {
  let state = createAgentLiveWorkspaceState({
    surfaces: [makeSampleSurface()],
    capabilities: { "artifact.persist": false },
  });

  const stale = applyAgentLiveWorkspaceEvent(state, {
    eventId: "e-stale",
    source: "user",
    type: "surface.set-value",
    surfaceId: "surface-1",
    nodeId: "form-1",
    baseRevision: 99,
    fieldId: "note",
    value: "Should fail",
  });
  assert.equal(stale.receipt.status, "conflict");
  assert.equal(stale.state.surfaces["surface-1"].revision, 1);

  const ok = applyAgentLiveWorkspaceEvent(stale.state, {
    eventId: "e-edit-once",
    source: "user",
    type: "surface.set-value",
    surfaceId: "surface-1",
    nodeId: "form-1",
    baseRevision: 1,
    fieldId: "note",
    value: "Applied once",
  });
  assert.equal(ok.receipt.status, "applied");
  assert.equal(ok.state.surfaces["surface-1"].revision, 2);

  const replay = applyAgentLiveWorkspaceEvent(ok.state, {
    eventId: "e-edit-once",
    source: "user",
    type: "surface.set-value",
    surfaceId: "surface-1",
    nodeId: "form-1",
    baseRevision: 2,
    fieldId: "note",
    value: "Should not apply twice",
  });
  assert.equal(replay.receipt.status, "duplicate");
  assert.equal(replay.state.surfaces["surface-1"].revision, 2);
  assert.equal(replay.state.surfaces["surface-1"].nodes[2].values.note, "Applied once");

  const deniedState = createAgentLiveWorkspaceState({
    surfaces: [makeSampleSurface()],
    capabilities: { "layout.promote": false, "surface.edit": false },
  });
  const deniedPromote = applyAgentLiveWorkspaceEvent(deniedState, {
    eventId: "e-denied-promote",
    source: "user",
    type: "layout.propose",
    surfaceId: "surface-1",
  });
  assert.equal(deniedPromote.receipt.status, "denied");
  const deniedEdit = applyAgentLiveWorkspaceEvent(deniedPromote.state, {
    eventId: "e-denied-edit",
    source: "user",
    type: "surface.set-value",
    surfaceId: "surface-1",
    nodeId: "form-1",
    fieldId: "note",
    value: "Blocked",
  });
  assert.equal(deniedEdit.receipt.status, "denied");

  const artifactDenied = applyAgentLiveWorkspaceEvent(deniedEdit.state, {
    eventId: "e-art-denied",
    source: "host",
    type: "artifact.receipt",
    surfaceId: "surface-1",
    saveState: "denied",
    reason: "library-readonly",
  });
  assert.equal(artifactDenied.receipt.status, "denied");
  assert.equal(artifactDenied.state.surfaces["surface-1"].saveState, "denied");

  const snapshot = inspectAgentLiveWorkspace(artifactDenied.state);
  assert.equal(snapshot.revisions["surface-1"], 1);
  assert.equal(snapshot.lastReceipt?.status, "denied");
});

test("plugin descriptor validation accepts safe metadata and rejects invalid ids", () => {
  assert.equal(
    validatePluginSurfaceDescriptor({
      pluginType: "acme.scene-summary",
      displayName: "Scene summary",
      version: "1.0.0",
    }).ok,
    true,
  );
  assert.equal(
    validatePluginSurfaceDescriptor({
      pluginType: "<script>alert(1)</script>",
      displayName: "Bad",
      version: "1.0.0",
    }).ok,
    false,
  );
});

test("AgentLiveWorkspace preserves draft input across promote/restore, switches compact panes, and blocks unregistered plugins", () => {
  function Harness() {
    const [state, setState] = useState(() =>
      createAgentLiveWorkspaceState({
        surfaces: [
          makeSampleSurface({
            nodes: [
              ...makeSampleSurface().nodes,
              { id: "plug-1", kind: "plugin", pluginType: "unknown.widget", props: {} },
            ],
          }),
        ],
      }),
    );
    const [draft, setDraft] = useState("");
    const dispatch = (event) => setState((prev) => applyAgentLiveWorkspaceEvent(prev, event).state);
    return h(
      AgentLiveWorkspace,
      {
        state,
        onEvent: dispatch,
        onPersistArtifact: (surface) =>
          dispatch({
            eventId: `save:${surface.id}:${surface.revision}`,
            source: "host",
            type: "artifact.receipt",
            surfaceId: surface.id,
            saveState: "saved",
            artifactRef: {
              id: surface.id,
              version: `v${surface.revision}`,
              digest: "sha256:abc123",
              sessionId: surface.sessionId,
            },
          }),
      },
      h(
        "div",
        null,
        h("input", {
          "data-testid": "chat-draft",
          value: draft,
          onChange: (e) => setDraft(e.currentTarget.value),
        }),
        h("button", { type: "button", "data-testid": "stop-btn" }, "Stop"),
        h(
          "button",
          {
            type: "button",
            "data-testid": "promote-btn",
            onClick: () =>
              dispatch({
                eventId: "ui-promote",
                source: "user",
                type: "layout.propose",
                surfaceId: "surface-1",
                mode: "surface-focus",
                dockSide: "right",
              }),
          },
          "Show workbench",
        ),
      ),
    );
  }

  const { container } = mount(Harness, {});
  const draftInput = container.querySelector('[data-testid="chat-draft"]');
  input(draftInput, "keep my draft");
  assert.equal(draftInput.value, "keep my draft");
  assert.equal(container.querySelector(".av-live-surface"), null);

  // Promote surface -> same input DOM node & stop control stay mounted
  act(() => container.querySelector('[data-testid="promote-btn"]').click());
  const draftAfterPromote = container.querySelector('[data-testid="chat-draft"]');
  assert.equal(draftAfterPromote, draftInput);
  assert.equal(draftAfterPromote.value, "keep my draft");
  assert.ok(container.querySelector('[data-testid="stop-btn"]'));
  assert.ok(container.querySelector(".av-live-surface"));
  assert.ok(container.querySelector(".av-live-node-unsupported").textContent.includes("unknown.widget"));

  // Save snapshot via host callback updates ArtifactRef version badge
  act(() => {
    const btn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Save snapshot");
    btn.click();
  });
  assert.equal(container.querySelector('[data-badge="artifact-version"]').textContent, "v1");
  assert.equal(container.querySelector('[data-save-state="saved"]').textContent, "saved");

  // Compact navigation switches active pane between conversation and surface
  const chatTab = [...container.querySelectorAll(".av-agent-navigation button")].find(
    (b) => b.textContent === "Chat",
  );
  act(() => chatTab.click());
  assert.equal(container.querySelector('[data-pane="conversation"]').dataset.active, "true");
  assert.equal(container.querySelector('[data-pane="preview"]').dataset.active, "false");

  const surfaceTab = [...container.querySelectorAll(".av-agent-navigation button")].find(
    (b) => b.textContent === "Lookdev review",
  );
  act(() => surfaceTab.click());
  assert.equal(container.querySelector('[data-pane="preview"]').dataset.active, "true");

  // Pin toggles aria-pressed
  const pinBtn = [...container.querySelectorAll(".av-live-surface-actions button")].find(
    (b) => b.textContent === "Pin layout",
  );
  act(() => pinBtn.click());
  assert.equal(container.querySelector(".av-live-workspace").dataset.pinned, "true");

  // Restore returns to chat-first and preserves draft
  const restoreBtn = [...container.querySelectorAll(".av-live-surface-actions button")].find(
    (b) => b.textContent === "Restore chat",
  );
  act(() => restoreBtn.click());
  assert.equal(container.querySelector(".av-live-surface"), null);
  assert.equal(container.querySelector('[data-testid="chat-draft"]').value, "keep my draft");
});

test("agent layout.apply and layout.restore respect pin, layout.dock capability gates changes, and null targetId is rejected", () => {
  let state = createAgentLiveWorkspaceState({ surfaces: [makeSampleSurface()] });
  state = applyAgentLiveWorkspaceEvent(state, {
    eventId: "e-pin-guard",
    source: "user",
    type: "layout.pin",
  }).state;

  const blockedApply = applyAgentLiveWorkspaceEvent(state, {
    eventId: "e-agent-apply-pinned",
    source: "agent",
    type: "layout.apply",
    mode: "surface-focus",
    surfaceId: "surface-1",
  });
  assert.equal(blockedApply.receipt.status, "rejected");
  assert.equal(blockedApply.receipt.reason, "layout-pinned");
  assert.equal(blockedApply.state.layout.mode, "chat-first");

  const blockedRestore = applyAgentLiveWorkspaceEvent(blockedApply.state, {
    eventId: "e-agent-restore-pinned",
    source: "agent",
    type: "layout.restore",
  });
  assert.equal(blockedRestore.receipt.status, "rejected");
  assert.equal(blockedRestore.receipt.reason, "layout-pinned");

  const noTarget = applyAgentLiveWorkspaceEvent(
    createAgentLiveWorkspaceState({ surfaces: [makeSampleSurface()] }),
    {
      eventId: "e-apply-no-target",
      source: "user",
      type: "layout.apply",
      mode: "surface-focus",
      surfaceId: null,
    },
  );
  assert.equal(noTarget.receipt.status, "unsupported");
  assert.equal(noTarget.receipt.reason, "surface-not-found");
  assert.equal(noTarget.state.layout.mode, "chat-first");
  assert.equal(noTarget.state.layout.promotedSurfaceId, null);

  const noDock = createAgentLiveWorkspaceState({
    surfaces: [makeSampleSurface()],
    capabilities: { "layout.dock": false },
  });
  const deniedProposeDock = applyAgentLiveWorkspaceEvent(noDock, {
    eventId: "e-propose-dock-denied",
    source: "user",
    type: "layout.propose",
    surfaceId: "surface-1",
    dockSide: "left",
  });
  assert.equal(deniedProposeDock.receipt.status, "denied");
  assert.equal(deniedProposeDock.receipt.reason, "capability-denied:layout.dock");
  assert.equal(deniedProposeDock.state.layout.dockSide, "right");

  const deniedApplyDock = applyAgentLiveWorkspaceEvent(noDock, {
    eventId: "e-apply-dock-denied",
    source: "user",
    type: "layout.apply",
    mode: "surface-focus",
    surfaceId: "surface-1",
    dockSide: "left",
  });
  assert.equal(deniedApplyDock.receipt.status, "denied");
  assert.equal(deniedApplyDock.receipt.reason, "capability-denied:layout.dock");
  assert.equal(deniedApplyDock.state.layout.dockSide, "right");
});

test("AgentLiveWorkspace supports compact History tab switching when history slot is provided", () => {
  function HistoryHarness() {
    const [state, setState] = useState(() =>
      createAgentLiveWorkspaceState({ surfaces: [makeSampleSurface()] }),
    );
    const dispatch = (event) => setState((prev) => applyAgentLiveWorkspaceEvent(prev, event).state);
    return h(
      AgentLiveWorkspace,
      {
        state,
        onEvent: dispatch,
        history: h("div", { "data-testid": "history-pane" }, "History list"),
      },
      h("div", { "data-testid": "chat-pane" }, "Active chat"),
    );
  }

  const { container } = mount(HistoryHarness, {});
  const historyTab = [...container.querySelectorAll(".av-agent-navigation button")].find(
    (b) => b.textContent === "History",
  );
  assert.ok(historyTab);
  act(() => historyTab.click());
  assert.equal(container.querySelector('[data-pane="history"]').dataset.active, "true");
  assert.equal(container.querySelector('[data-pane="conversation"]').dataset.active, "false");
});
