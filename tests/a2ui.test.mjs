import assert from "node:assert/strict";
import test from "node:test";
import { act, createElement as h } from "react";
import { input, mount } from "./dom.mjs";
import { AgentA2UISurface, createAgentA2UIRegistration } from "@auroraview/agent-ui/a2ui";
import { AGENT_A2UI_PROTOCOL, normalizeAgentA2UISurface as read } from "@auroraview/agent-ui/a2ui-model";
import { AgentLiveSurface } from "@auroraview/agent-ui/live-workspace";
import { createAgentLiveWorkspaceState } from "@auroraview/agent-ui/live-workspace-model";

function document(revision = 3) {
  return {
    protocol: "a2ui.v1", surfaceId: "scene", title: "Review", sourceAgentId: "operator", revision, rootId: "root",
    components: [
      { id: "root", component: { Column: { children: ["intro", "controls", "image", "rule", "options"] } } },
      { id: "intro", type: "Text", props: { label: "Review the material", style: "display:none" } },
      { id: "controls", type: "Card", props: { title: "Surface" }, children: [{ component_id: "form" }, "status", "save"] },
      { id: "form", type: "Row", children: ["note", "apply"] },
      { id: "note", type: "TextField", props: { label: "Notes", value: "Initial" } },
      { id: "apply", type: "CheckBox", props: { label: "Include preview", checked: true } },
      { id: "status", type: "Progress", props: { label: "Export", value: 145 } },
      { id: "save", type: "Button", props: { label: "Save" }, action: { name: "save", context: { note: "original", id: 1 } } },
      { id: "image", type: "Image", props: { alt: "Preview", src: "https://assets.example/a.png" } },
      { id: "rule", type: "Divider" },
      { id: "options", type: "List", children: ["file"] },
      { id: "file", type: "ListItem", props: { text: "Open file", action: { name: "open" } } },
      { id: "hidden", type: "TextField", props: { label: "Unused", value: "ignored" } },
      { id: "unsupported", type: "Html", props: { html: "<script>bad()</script>" } },
    ],
  };
}

test("the bounded Desktop a2ui.v1 profile accepts the direct, nested and message envelopes", () => {
  const input = document();
  for (const item of [input, { surface: input }, { message: { createSurface: input } },
    { messages: [{ noop: true }, { surface: input }] }, { message: { surface: input } }]) {
    const projection = read(item);
    assert.equal(projection.protocol, AGENT_A2UI_PROTOCOL);
    assert.equal(projection.components.length, 12);
    assert.equal(projection.components.find(item => item.id === "intro").props.style, undefined);
    assert.equal(projection.components.find(item => item.id === "status").props.value, 100);
    assert.deepEqual(read(projection), projection);
  }
  const flat = read({ surface_id: "one", root_id: "text", components: [{ id: "text", type: "Text", props: { text: "One" } }] });
  assert.equal(flat.surfaceId, "one");
});

test("missing roots, repeats, cycles, unbounded trees and foreign protocols are rejected before rendering", () => {
  const root = children => ({ id: "root", type: "Column", children });
  for (const extra of [
    { protocol: "other.v1" }, { rootId: "missing" }, { revision: -1 },
    { components: [root(["root"])] }, { components: [root(["missing"])] },
    { components: [root([]), root([])] }, { components: [root(["leaf", "leaf"]), { id: "leaf", type: "Text" }] },
    { components: [root(["bad"]), { id: "bad", type: "Html" }] },
    { components: new Array(129).fill(root([])) },
    { components: Array.from({ length: 15 }, (_, i) => ({
      id: i === 0 ? "root" : String(i), type: "Row", children: i === 14 ? [] : [String(i + 1)],
    })) },
  ]) assert.equal(read({ ...document(), ...extra }), null);
  const { container } = mount(AgentA2UISurface, { surface: { ...document(), components: [root(["root"])] } });
  assert.equal(container.querySelector('[role="status"]').dataset.receiptStatus, "rejected");
});

test("actions send only reachable values separately from the action metadata and reset on a new scope", () => {
  const calls = [];
  const onAction = event => calls.push(event);
  const { container, render } = mount(AgentA2UISurface, { surface: read(document()), onAction });
  const field = container.querySelector(".av-ui-input");
  const box = container.querySelector('[type="checkbox"]');
  assert.equal(field.value, "Initial");
  assert.equal(box.checked, true);
  assert.equal(container.querySelector("img"), null);
  assert.equal(container.querySelector('[role="progressbar"]').getAttribute("aria-valuenow"), "100");
  input(field, "Revised");
  act(() => box.click());
  render({ surface: read(document(4)), onAction });
  assert.equal(container.querySelector(".av-ui-input"), field);
  assert.equal(field.value, "Revised");
  act(() => container.querySelector("button").click());
  assert.deepEqual(calls, [{ surfaceId: "scene", sourceAgentId: "operator", revision: 4,
    componentId: "save", action: { name: "save", context: { note: "original", id: 1 } },
    values: { note: "Revised", apply: false } }]);
  render({ surface: read(document()), scopeKey: "new-session" });
  assert.equal(container.querySelector(".av-ui-input").value, "Initial");
  assert.ok([...container.querySelectorAll("button")].every(button => button.disabled));
});

test("images need explicit approval and an approved type. Fields support controlled host state", () => {
  const changes = [];
  const props = { surface: read(document()), values: { note: "owned" },
    onChange: (...args) => changes.push(args), allowImage: (src, id) => id === "image" && src.startsWith("https://assets.example/") };
  const { container, render } = mount(AgentA2UISurface, props);
  assert.equal(container.querySelector("img").getAttribute("referrerpolicy"), "no-referrer");
  input(container.querySelector(".av-ui-input"), "Draft");
  assert.deepEqual(changes, [["note", "Draft"]]);
  assert.equal(container.querySelector(".av-ui-input").value, "owned");
  for (const src of ["data:image/svg+xml,<svg/>", "file:///private.png", "javascript:ignored", "https://x:y@test.example/a"]) {
    const surface = document();
    surface.components.find(item => item.type === "Image").props.src = src;
    render({ ...props, surface, allowImage: () => true });
    assert.equal(container.querySelector("img"), null);
  }
});

test("a registered document respects the enclosing workspace edit capability and untouched plugin state", () => {
  const surface = { id: "review", sessionId: "session", title: "Lights", revision: 1,
    nodes: [{ id: "ui", kind: "plugin", pluginType: AGENT_A2UI_PROTOCOL, props: { document: document() } }] };
  const events = [];
  const registry = { [AGENT_A2UI_PROTOCOL]: createAgentA2UIRegistration({ onAction: event => events.push(event) }) };
  const config = { surface, registry, onEvent: () => {}, capabilities: createAgentLiveWorkspaceState().capabilities };
  const { container, render } = mount(AgentLiveSurface, config);
  input(container.querySelector(".av-ui-input"), "Still here");
  render({ ...config, surface: { ...surface, revision: 2 } });
  act(() => container.querySelectorAll("button")[1].click());
  assert.equal(events[0].action.name, "open");
  assert.equal(events[0].values.note, "Still here");
  render({ ...config, capabilities: { ...config.capabilities, "surface.edit": false } });
  assert.equal(container.querySelector(".av-ui-input").disabled, true);
  assert.ok([...container.querySelectorAll("button")].every(button => button.disabled));
});
