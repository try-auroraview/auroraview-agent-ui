import assert from "node:assert/strict";
import test from "node:test";
import { act, createElement as h, useState } from "react";
import { mount, input, window } from "./dom.mjs";
import { AgentLiveSurface, AgentLiveSurfaceLauncher, AgentLiveWorkspace, AgentLiveReceiptNotice } from "@auroraview/agent-ui/live-workspace";
import { AgentIconProvider } from "@auroraview/agent-ui/icons";
import { AgentOverlayProvider, AgentWorkspace } from "@auroraview/agent-ui";
import { AgentSurfaceActionPill, AgentFileReferenceChip } from "@auroraview/agent-ui/surface-controls";
import { applyAgentLiveWorkspaceEvent as apply, createAgentLiveWorkspaceState as create,
  inspectAgentLiveWorkspace as inspect } from "@auroraview/agent-ui/live-workspace-model";

globalThis.DOMRect ??= window.DOMRect;
const sample = (id = "look", sessionId = "current") => ({
  id, sessionId, title: id, revision: 5,
  nodes: [
    { id: "assets", kind: "references", items: [{ id: "asset", label: "Shot", badge: "v3", app: "maya" }] },
    { id: "review", kind: "parameter-form", fields: [{ id: "note", label: "Note" }], values: { note: "warm" } },
    { id: "values", kind: "data-table", title: "Values",
      columns: [{ id: "pass", label: "Pass" }, { id: "gain", label: "Gain", editor: "number" }],
      rows: [{ id: "a", pass: "Beauty", gain: 0.5 }, { id: "b", pass: "Depth", gain: 1 }] },
    { id: "diff", kind: "changed-files", files: [{ id: "readme", path: "README.md", additions: 1 }] },
  ],
});
const initial = () => create({ surfaces: [sample()] });
const key = (node, key, init = {}) => act(() =>
  node.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init })));
const click = (container, label) => act(() => {
  const button = [...container.querySelectorAll("button")].find(el => el.getAttribute("aria-label") === label);
  assert.ok(button, label);
  button.click();
});
const fields = { type: "surface.set-value", surfaceId: "look", nodeId: "review", fieldId: "note", value: "ok" };
const cell = { type: "surface.set-cell", surfaceId: "look", nodeId: "values", columnId: "gain", rowId: "a", value: 2 };
const change = { type: "surface.patch-node", surfaceId: "look", nodeId: "review" };
const save = { type: "artifact.receipt", surfaceId: "look", saveState: "saved" };
const dispatch = (state, event) => apply(state, { eventId: "e" + state.receipts.length, source: "host", ...event });

test("launch actions name a real revision, support repeated opening, and disappear without permission", () => {
  const events = [];
  const props = { state: initial(), surfaceId: "look", onEvent: event => events.push(event) };
  const { container, render } = mount(AgentLiveSurfaceLauncher, props);
  const button = container.querySelector("button");
  act(() => button.click());
  act(() => button.click());
  assert.notEqual(events[0].eventId, events[1].eventId);
  assert.equal(events[0].baseRevision, 5);
  assert.equal(events[0].source, "user");
  assert.equal(apply(props.state, events[0]).state.layout.promotedSurfaceId, "look");
  render({ ...props, surfaceId: "absent" });
  assert.equal(container.querySelector("button"), null);
  render({ ...props, state: create({ surfaces: [sample()], capabilities: { "layout.promote": false } }) });
  assert.equal(container.querySelector("button"), null);
});

test("host inspector, chat draft and compact host selection survive a review and restore", () => {
  const hidden = [];
  const panels = [];
  const surface = sample();
  function Client() {
    const [state, setState] = useState(initial);
    const [panel, setPanel] = useState("conversation");
    const dispatch = event => setState(previous => apply(previous, event).state);
    return h(AgentOverlayProvider, { onOcclusionChange: value => hidden.push(value) },
      h(AgentLiveWorkspace, {
        state, onEvent: dispatch, selectedPanel: panel, onPanelChange: next => { panels.push(next); setPanel(next); },
        preview: h("input", { "data-test": "inspector" }), previewVisible: true,
        labels: { preview: "Inspector" }, layout: { previewPercent: 18 },
        header: h(AgentLiveSurfaceLauncher, { state, onEvent: dispatch, surfaceId: surface.id }),
      }, h("textarea")));
  }
  const { container } = mount(Client);
  const inspector = container.querySelector('[data-test="inspector"]');
  const draft = container.querySelector("textarea");
  input(draft, "Keep my chat");
  act(() => [...container.querySelectorAll("button")].find(button => button.textContent === "Inspector").click());
  input(inspector, "Keep my query");
  act(() => [...container.querySelectorAll("button")].find(button => button.textContent === "Show workbench").click());
  assert.equal(inspector.parentElement.hidden, true);
  assert.equal(inspector.parentElement.hasAttribute("inert"), true);
  assert.deepEqual(hidden, [true]);
  click(container, "Dock left");
  click(container, "Restore chat");
  assert.equal(container.querySelector('[data-test="inspector"]'), inspector);
  assert.equal(inspector.parentElement.hidden, false);
  assert.equal(inspector.value, "Keep my query");
  assert.equal(container.querySelector("textarea"), draft);
  assert.equal(draft.value, "Keep my chat");
  assert.deepEqual(panels, ["preview"]);
  assert.equal(container.querySelector('[data-pane="preview"]').dataset.active, "true");
  assert.deepEqual(hidden, [true, false]);
});

test("streamed edits leave unrelated reference rendering and table search untouched", () => {
  let requests = 0;
  const resolve = () => { requests++; };
  function Harness({ state }) {
    return h(AgentIconProvider, { resolve }, h(AgentLiveSurface, {
      surface: state.surfaces.look, capabilities: state.capabilities, onEvent: () => {},
    }));
  }
  const state = initial();
  const { container, render } = mount(Harness, { state });
  const search = container.querySelector('[type="search"]');
  input(search, "Depth");
  const count = requests;
  assert.ok(count > 0);
  render({ state: dispatch(state, fields).state });
  assert.equal(requests, count);
  assert.equal(container.querySelector('[type="search"]'), search);
  assert.equal(search.value, "Depth");
  assert.equal(container.querySelectorAll("[data-row-id]").length, 1);
});

test("a registered host preview promotes in place without granting a new view or occluding itself", () => {
  const changes = [];
  const surface = { ...sample("inspector"), nodes: [] };
  let state = create({ surfaces: [surface] });
  const props = () => ({
    children: h(AgentLiveWorkspace, {
      state, onEvent: () => {}, previewSurfaceId: surface.id, preview: h("input", { id: "editor" }),
      layout: { previewPercent: 18 },
    }, "Chat"),
    onOcclusionChange: hidden => changes.push(hidden),
  });
  const { container, render } = mount(AgentOverlayProvider, props());
  const editor = container.querySelector("#editor");
  input(editor, "Inspector filter");
  for (const event of [
    { type: "layout.propose", surfaceId: "inspector" },
    { type: "layout.apply", mode: "split", dockSide: "left" },
    { type: "layout.restore" },
  ]) {
    state = dispatch(state, event).state;
    render(props());
    assert.equal(container.querySelector("#editor"), editor);
    assert.equal(editor.value, "Inspector filter");
    assert.equal(editor.parentElement.hidden, false);
    assert.equal(editor.parentElement.dataset.surfaceId, event.type === "layout.restore" ? undefined : "inspector");
    assert.equal(container.querySelectorAll(".av-live-surface-header").length, event.type === "layout.restore" ? 0 : 1);
  }
  assert.deepEqual(changes, []);
});

test("AgentWorkspace opts existing preview clients in by capability and resets on host rebinding", () => {
  const props = (scopeKey, enabled = true) => ({
    preview: h("input", { id: "inspector" }), previewVisible: true, layout: { previewPercent: 18 },
    labels: { preview: "Studio" }, children: h("textarea"), selectedPanel: "preview",
    livePreview: { sessionId: "thread", surfaceId: "dcc-preview", scopeKey, enabled, labels: { launch: "Focus preview" } },
  });
  const { container, render } = mount(AgentWorkspace, props("host-1"));
  const draft = container.querySelector("textarea");
  const editor = container.querySelector("#inspector");
  input(editor, "Existing tab");
  const launch = () => act(() => [...container.querySelectorAll("button")].find(b => b.textContent === "Focus preview").click());
  launch();
  click(container, "Pin layout");
  render(props("host-1"));
  assert.equal(container.querySelector(".av-agent-workspace").dataset.pinned, "true");
  assert.equal(container.querySelector("#inspector"), editor);
  assert.equal(editor.value, "Existing tab");
  assert.equal(container.querySelectorAll("#inspector").length, 1);
  assert.equal(container.querySelector('[aria-label="Save snapshot"]'), null);
  click(container, "Restore chat");
  launch();
  render(props("host-2"));
  assert.equal(container.querySelector(".av-agent-workspace").dataset.liveMode, "chat-first");
  assert.equal(container.querySelector(".av-agent-workspace").dataset.pinned, "false");
  render(props("host-2", false));
  assert.equal(container.querySelector(".av-live-launch"), null);
  assert.equal(container.querySelector("textarea"), draft);
  assert.equal(container.querySelector('[data-pane="preview"]').dataset.active, "true");
  assert.equal(container.querySelector("#inspector"), editor);
});

test("scoped edits reject stale receipts, undeclared keys, conflicting identities and unsupported transitions", () => {
  const state = initial();
  assert.equal(inspect(state).lastReadbackRevision, 5);
  for (const [event, status] of [
    [{ ...fields, fieldId: "other" }, "unsupported"],
    [{ ...fields, value: false }, "rejected"],
    [{ ...cell, columnId: "missing" }, "unsupported"],
    [{ ...cell, value: "two" }, "rejected"],
    [{ ...cell, value: Infinity }, "rejected"],
    [{ ...cell, value: 0.5 }, "noop"],
    [{ ...cell, rowId: "wrong" }, "unsupported"],
    [{ ...change, patch: { id: "rename" } }, "rejected"],
    [{ ...change, patch: { fields: null } }, "rejected"],
    [{ ...change, patch: { kind: "data-table" } }, "rejected"],
    [{ type: "layout.propose", surfaceId: "constructor" }, "unsupported"],
    [{ type: "layout.unpin", source: "agent" }, "denied"],
    [{ type: "surface.register", surface: sample("look", "other") }, "conflict"],
    [{ type: "surface.register", surface: sample() }, "conflict"],
    [{ ...save, source: "agent" }, "denied"],
    [{ ...save, baseRevision: 4 }, "conflict"],
    [{ ...save, artifactRef: { id: "a", version: "1", sessionId: "other" } }, "conflict"],
  ]) {
    const result = dispatch(state, event);
    assert.equal(result.receipt.status, status, JSON.stringify(event));
    assert.equal(result.state.surfaces, state.surfaces);
  }
  const readonly = create({ surfaces: [sample()], capabilities: { "artifact.persist": false, "layout.restore": false },
    initialLayout: { mode: "split", promotedSurfaceId: "look" } });
  assert.equal(dispatch(readonly, save).receipt.status, "denied");
  assert.equal(dispatch(readonly, { type: "layout.apply", mode: "chat-first" }).receipt.status, "denied");
  const saved = dispatch(state, { ...save, artifactRef: { id: "a", version: "v5" } }).state;
  const updated = dispatch(saved, cell).state;
  assert.equal(updated.surfaces.look.artifactRef.version, "v5");
  assert.equal(updated.surfaces.look.saveState, "idle");
  assert.equal(updated.surfaces.look.nodes[2].rows[1], state.surfaces.look.nodes[2].rows[1]);
  assert.equal(dispatch(updated, { ...save, baseRevision: 5 }).receipt.status, "conflict");
  assert.throws(() => create({ surfaces: [sample(), sample()] }), /duplicate/);
});

test("an independently embedded surface retains cell editors during unrelated patches and commits once against the original revision", () => {
  let state = initial();
  const events = [];
  const props = () => ({
    surface: state.surfaces.look, capabilities: state.capabilities, onEvent: event => events.push(event),
    onSelectRow: () => assert.fail("cell editing must not select a row"),
  });
  const { container, render } = mount(AgentLiveSurface, props());
  const gain = container.querySelector('[aria-label="Gain · a"]');
  act(() => gain.focus());
  input(gain, "2");
  key(gain, "Enter", { isComposing: true });
  assert.equal(events.length, 0);
  state = dispatch(state, fields).state;
  render(props());
  assert.equal(container.querySelector('[aria-label="Gain · a"]'), gain);
  assert.equal(document.activeElement, gain);
  assert.equal(gain.value, "2");
  key(gain, "Enter");
  assert.equal(events.length, 1);
  assert.equal(events[0].value, 2);
  assert.equal(events[0].baseRevision, 5);
  assert.equal(apply(state, events[0]).receipt.status, "conflict");
  act(() => gain.focus());
  input(gain, "3");
  key(gain, "Escape");
  assert.equal(events.length, 1);
  assert.equal(gain.value, "0.5");
  act(() => gain.focus());
  input(gain, "1.25");
  key(gain, "Enter");
  assert.equal(events[1].baseRevision, 6);
  assert.equal(apply(state, events[1]).state.surfaces.look.nodes[2].rows[0].gain, 1.25);
  render({ ...props(), capabilities: { ...state.capabilities, "surface.edit": false } });
  assert.equal(container.querySelector(".av-live-cell"), null);
  assert.equal(container.querySelector(".av-agent-param-row input").disabled, true);
});

test("live surface selection is session scoped. Dock and split keep the draft, panel and form DOM", () => {
  function Harness() {
    const [state, update] = useState(() => create({
      surfaces: [sample(), sample("materials"), sample("private", "other")],
      initialLayout: { mode: "surface-focus", promotedSurfaceId: "look", compactPane: "surface" },
    }));
    return h(AgentLiveWorkspace, { state, history: "History", toolbar: "Controls",
      onEvent: event => update(prev => apply(prev, event).state) }, h("textarea"));
  }
  const { container } = mount(Harness);
  const panes = () => [...container.querySelectorAll("[data-pane]")].map(el => el.dataset.pane);
  assert.deepEqual(panes(), ["history", "preview", "conversation"]);
  const draft = container.querySelector("textarea");
  const form = container.querySelector(".av-agent-param-row input");
  input(draft, "still typing");
  input(form, "edited");
  click(container, "Dock left");
  assert.deepEqual(panes(), ["history", "conversation", "preview"]);
  click(container, "Split equally");
  assert.equal(container.querySelector(".av-live-workspace").dataset.liveMode, "split");
  assert.equal(container.querySelector("textarea"), draft);
  assert.equal(container.querySelector(".av-agent-param-row input"), form);
  assert.equal(form.value, "edited");
  const picker = container.querySelector("select.av-live-surface-title");
  assert.deepEqual([...picker.options].map(option => option.value), ["look", "materials"]);
  act(() => {
    picker.value = "materials";
    picker.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  assert.equal(container.querySelector(".av-live-surface").dataset.surfaceId, "materials");
  assert.equal(container.querySelector(".av-agent-param-row input").value, "warm");
  click(container, "Restore chat");
  assert.equal(container.querySelector("textarea").value, "still typing");
});

test("reference and change nodes only emit scoped handles. Unknown plugins never use inherited renderers", () => {
  const surface = sample();
  surface.nodes.push({ id: "p", kind: "plugin", pluginType: "toString", props: {} });
  const selected = [];
  const { container } = mount(AgentLiveSurface, {
    surface, capabilities: initial().capabilities, registry: {}, onEvent: () => {},
    onSelectReference: (...args) => selected.push(args),
  });
  assert.equal(container.querySelector("a"), null);
  assert.ok(container.querySelector('[data-dcc-id="maya"] svg'));
  act(() => container.querySelector("button.av-reference-chip").click());
  act(() => container.querySelector(".av-agent-changed-summary").click());
  act(() => container.querySelector(".av-agent-changed-open").click());
  assert.deepEqual(selected, [["look", "assets", "asset"], ["look", "diff", "readme"]]);
  assert.match(container.querySelector('[role="status"]').textContent, /toString/);
});

test("artifact remote origins require host permission and version selection stays in the host", () => {
  const surface = sample();
  surface.nodes = [{ id: "doc", kind: "artifact", srcUrl: "https://docs.example/one",
    allowedOrigins: ["https://docs.example"], versions: [{ id: "1", label: "One" }, { id: "2", label: "Two" }] }];
  const events = [];
  const props = { surface, capabilities: initial().capabilities, onEvent: () => {},
    onSelectVersion: (...args) => events.push(args) };
  const { container, render } = mount(AgentLiveSurface, props);
  assert.equal(container.querySelector("iframe"), null);
  render({ ...props, allowedArtifactOrigins: ["https://docs.example"] });
  assert.equal(container.querySelector("iframe").getAttribute("sandbox"), "");
  const select = container.querySelector("select");
  act(() => {
    select.value = "2";
    select.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  assert.deepEqual(events, [["look", "doc", "2"]]);
});

test("surface controls expose toggle semantics, inert references and explicit failures", () => {
  const { container } = mount(AgentSurfaceActionPill, { label: "Review", active: false });
  assert.equal(container.querySelector("button").getAttribute("aria-pressed"), "false");
  const chip = mount(AgentFileReferenceChip, { referenceId: "x", label: "file", badge: "L42" });
  assert.equal(chip.container.querySelector("a,button"), null);
  const { container: notice, render } = mount(AgentLiveReceiptNotice, { receipt: { status: "applied" } });
  assert.equal(notice.textContent, "");
  render({ receipt: { status: "conflict", reason: "outdated" } });
  assert.match(notice.querySelector('[role="alert"]').textContent, /outdated/);
});

test("plugin registrations check host capabilities and props before mounting, and preserve component state", () => {
  let validations = 0;
  function Summary({ node }) {
    const [show, setShow] = useState(false);
    return h("button", { onClick: () => setShow(!show) }, show ? node.props.detail : "Summary");
  }
  const surface = sample();
  surface.nodes = [{ id: "extra", kind: "plugin", pluginType: "host.info", props: { detail: 2 } }];
  const registry = { "host.info": {
    descriptor: { pluginType: "host.info", displayName: "Summary", version: "1", capabilities: ["surface.edit"] },
    accepts(props) { validations++; return typeof props.detail === "string"; },
    render: Summary,
  } };
  const props = { surface, capabilities: initial().capabilities, registry, onEvent: () => {} };
  const { container, render } = mount(AgentLiveSurface, {
    ...props, capabilities: { ...props.capabilities, "surface.edit": false },
  });
  assert.ok(container.querySelector('[data-receipt-status="denied"]'));
  assert.equal(validations, 0);
  render(props);
  assert.ok(container.querySelector('[data-receipt-status="rejected"]'));
  const updated = detail => ({ ...surface, nodes: [{ ...surface.nodes[0], props: { detail } }] });
  render({ ...props, surface: updated("A") });
  act(() => container.querySelector("button").click());
  render({ ...props, surface: updated("B") });
  assert.equal(container.textContent, "B");
  render({ ...props, registry: { "host.info": Summary }, surface: updated("C") });
  assert.equal(container.textContent, "C");
});

test("stale or cross-session layout suggestions keep the active workbench and compact switches only select a pane", () => {
  const state = create({ surfaces: [sample(), sample("other", "other-session")],
    initialLayout: { mode: "split", promotedSurfaceId: "look" } });
  const request = { type: "layout.propose", source: "agent", surfaceId: "look" };
  assert.equal(dispatch(state, { ...request, baseRevision: 1 }).receipt.status, "conflict");
  const other = dispatch(state, { ...request, surfaceId: "other" });
  assert.equal(other.receipt.status, "denied");
  assert.equal(other.state.layout, state.layout);
  const restricted = { ...state, capabilities: { ...state.capabilities, "layout.promote": false } };
  const result = dispatch(restricted, { type: "layout.apply", source: "user", mode: "split", compactPane: "conversation" });
  assert.equal(result.receipt.status, "applied");
  assert.equal(inspect(result.state).compactPane, "conversation");
  assert.equal(inspect(result.state).promotedSurfaceId, "look");
});
