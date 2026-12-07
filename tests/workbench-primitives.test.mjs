import assert from "node:assert/strict";
import test from "node:test";
import { createElement, useState } from "react";
import { act } from "react";
import { mount } from "./dom.mjs";
import {
  AgentArtifactSurface,
  AgentMarkdownSurface,
  AgentPreviewTabs,
  AgentSessionList,
  AgentThread,
  AgentVoiceButton,
  AgentWorkspace,
} from "../dist/index.js";

test("AgentThread supports skills chips, inputEnabled while send is disabled, and draft injection", () => {
  const removed = [];
  const applied = [];
  const { container, render } = mount(AgentThread, {
    messages: [],
    enabled: false,
    inputEnabled: true,
    onSend: async () => {},
    skills: {
      items: [{ id: "maya-rig", label: "Maya Rig", detail: "Rigging workflow" }],
      selectedIds: ["maya-rig"],
      onSelect: () => {},
      onRemove: (id) => removed.push(id),
    },
    draft: { id: "d-1", text: "Inspect scene hierarchy" },
    onDraftApplied: (draft) => applied.push(draft.id),
  });

  const textarea = container.querySelector("textarea");
  assert.equal(textarea.disabled, false);
  assert.equal(textarea.value, "Inspect scene hierarchy");
  assert.deepEqual(applied, ["d-1"]);

  const removeSkillBtn = container.querySelector('[aria-label="Remove Maya Rig"]');
  assert.ok(removeSkillBtn);
  act(() => removeSkillBtn.click());
  assert.deepEqual(removed, ["maya-rig"]);

  render({
    messages: [],
    enabled: false,
    inputEnabled: true,
    onSend: async () => {},
    draft: { id: "d-2", text: "Check UVs", mode: "append" },
    onDraftApplied: (draft) => applied.push(draft.id),
  });
  assert.equal(container.querySelector("textarea").value, "Inspect scene hierarchy\n\nCheck UVs");
});

test("AgentVoiceButton enforces optional consent before starting and toggles stop", () => {
  let starts = 0;
  let stops = 0;
  const { container, render } = mount(AgentVoiceButton, {
    state: "idle",
    consentMessage: "Browser dictation may send audio over the network.",
    onStart: () => { starts += 1; },
    onStop: () => { stops += 1; },
  });

  const button = container.querySelector("button.av-agent-voice-button");
  act(() => button.click());
  assert.equal(starts, 0);
  assert.match(container.textContent, /send audio over the network/);

  act(() => button.click());
  assert.equal(starts, 1);

  render({
    state: "listening",
    interimText: "create a cube",
    onStart: () => { starts += 1; },
    onStop: () => { stops += 1; },
  });
  assert.match(container.textContent, /create a cube/);
  act(() => container.querySelector("button.av-agent-voice-button").click());
  assert.equal(stops, 1);
});

test("AgentPreviewTabs keeps mounted state across switches and supports closing", () => {
  function Counter({ label }) {
    const [count, setCount] = useState(0);
    return createElement("button", { type: "button", onClick: () => setCount((c) => c + 1) }, `${label}:${count}`);
  }
  const closed = [];
  const tabs = [
    { id: "a", label: "Browser", badge: 2, content: createElement(Counter, { label: "A" }) },
    { id: "b", label: "Artifact", closable: true, content: createElement(Counter, { label: "B" }) },
  ];
  const { container } = mount(AgentPreviewTabs, {
    tabs,
    onCloseTab: (id) => closed.push(id),
  });

  const panelA = container.querySelector('[role="tabpanel"]:not([hidden])');
  act(() => panelA.querySelector("button").click());
  assert.match(panelA.textContent, /A:1/);

  const tabB = container.querySelectorAll('[role="tab"]')[1];
  act(() => tabB.click());
  assert.equal(tabB.getAttribute("aria-selected"), "true");

  const tabA = container.querySelectorAll('[role="tab"]')[0];
  act(() => tabA.click());
  assert.match(container.querySelector('[role="tabpanel"]:not([hidden])').textContent, /A:1/);

  act(() => container.querySelector(".av-agent-preview-tab-close").click());
  assert.deepEqual(closed, ["b"]);
});

test("AgentSessionList filters, groups pinned items first, and emits actions", () => {
  const events = [];
  const items = [
    { id: "s1", title: "Rigging pass", subtitle: "Maya 2026", group: "Studio", status: "running" },
    { id: "s2", title: "Lookdev notes", subtitle: "Houdini", pinned: true, unreadCount: 3 },
  ];
  const { container } = mount(AgentSessionList, {
    items,
    selectedId: "s1",
    onSelect: (id) => events.push(["select", id]),
    onCreate: () => events.push(["create"]),
    onPin: (id, pinned) => events.push(["pin", id, pinned]),
    onDelete: (id) => events.push(["delete", id]),
  });

  const titles = [...container.querySelectorAll(".av-agent-session-title")].map((el) => el.textContent);
  assert.deepEqual(titles, ["Lookdev notes", "Rigging pass"]);

  act(() => container.querySelector(".av-agent-session-create").click());
  act(() => container.querySelectorAll(".av-agent-session-button")[0].click());
  assert.deepEqual(events, [["create"], ["select", "s2"]]);
});

test("AgentMarkdownSurface switches modes and saves editable changes", () => {
  let saved = "";
  const { container, render } = mount(AgentMarkdownSurface, {
    title: "NOTES.md",
    value: "# Hello",
    defaultMode: "source",
    readOnly: false,
    dirty: true,
    onChange: () => {},
    onSave: (val) => { saved = val; },
  });

  assert.ok(container.querySelector("textarea.av-agent-markdown-editor"));
  const saveBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Save");
  act(() => saveBtn.click());
  assert.equal(saved, "# Hello");

  render({ title: "NOTES.md", value: "# Hello", defaultMode: "source", readOnly: true });
  assert.equal(container.querySelectorAll(".av-agent-segmented button").length, 2);
});

test("AgentArtifactSurface blocks unpermitted origins and renders sandboxed html", () => {
  const selected = [];
  const { container, render } = mount(AgentArtifactSurface, {
    title: "Report",
    srcUrl: "https://untrusted.example/app",
    allowedOrigins: ["https://allowed.example"],
    versions: [{ id: "v2", label: "v2" }, { id: "v1", label: "v1" }],
    activeVersionId: "v2",
    onSelectVersion: (id) => selected.push(id),
  });

  assert.equal(container.querySelector("iframe"), null);
  assert.match(container.textContent, /not permitted/);

  render({
    title: "Report",
    html: "<h1>OK</h1>",
    versions: [{ id: "v2", label: "v2" }, { id: "v1", label: "v1" }],
    activeVersionId: "v2",
    onSelectVersion: (id) => selected.push(id),
  });
  const iframe = container.querySelector("iframe");
  assert.ok(iframe);
  assert.equal(iframe.getAttribute("sandbox"), "allow-scripts");
  assert.equal(iframe.getAttribute("srcdoc"), "<h1>OK</h1>");
});

test("AgentWorkspace supports bottom compact navigation position", () => {
  const previousDOMRect = globalThis.DOMRect;
  if (!globalThis.DOMRect) {
    globalThis.DOMRect = class DOMRect {
      constructor(x = 0, y = 0, width = 0, height = 0) {
        this.x = x; this.y = y; this.width = width; this.height = height;
        this.top = y; this.left = x; this.right = x + width; this.bottom = y + height;
      }
      static fromRect(other = {}) {
        return new DOMRect(other.x, other.y, other.width, other.height);
      }
    };
  }
  try {
    const { container } = mount(AgentWorkspace, {
      compactNavigation: "bottom",
      history: createElement("div", null, "History"),
      children: createElement("div", null, "Chat"),
    });
    const nav = container.querySelector(".av-agent-navigation");
    assert.equal(nav.getAttribute("data-position"), "bottom");
    assert.equal(container.querySelector(".av-agent-workspace").getAttribute("data-compact-nav"), "bottom");
  } finally {
    globalThis.DOMRect = previousDOMRect;
  }
});
