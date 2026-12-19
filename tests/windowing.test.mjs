import assert from "node:assert/strict";
import test from "node:test";
import React, { act, useRef } from "react";
import { mount, input, window } from "./dom.mjs";
import { AgentSessionList } from "../dist/session-list.js";
import { AgentFederatedThreadHub, AgentInstanceGroupList } from "../dist/thread-hub.js";
import { AgentThread } from "../dist/thread.js";
import { WindowedRows } from "../dist/windowed-rows.js";
import { useConversationScroll } from "../dist/performance.js";

const sessions = Array.from({ length: 1000 }, (_, i) => ({ id: `s${i}`, title: `Session ${i}`, group: "Recent", pinned: i < 2 }));
const scroll = (element, top) => act(() => {
  element.scrollTop = top;
  element.dispatchEvent(new window.Event("scroll"));
});
const key = (element, value, extra = {}) => act(() => {
  element.dispatchEvent(new window.KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true, ...extra }));
});

test("large sessions mount one window, scroll, select off-screen, and retain context actions", () => {
  const events = [];
  const props = { items: sessions, onSelect: (id) => events.push(id), onContextMenu: (item) => events.push(item.id) };
  const { container, render } = mount(AgentSessionList, props);
  const viewport = container.querySelector(".av-agent-session-scroll");
  assert.ok(container.querySelectorAll(".av-agent-session-row").length < 30);
  assert.equal(container.querySelector(".av-agent-session-group-label").textContent, "Pinned");
  scroll(viewport, 35000);
  assert.equal(container.querySelector('[data-session-id="s0"]'), null);
  assert.ok(Number(container.querySelector("[data-session-id]").dataset.sessionId.slice(1)) > 400);
  render({ ...props, selectedId: "s950" });
  const selected = container.querySelector('[data-session-id="s950"]');
  assert.equal(selected.dataset.selected, "true");
  act(() => selected.querySelector("button").click());
  act(() => selected.dispatchEvent(new window.MouseEvent("contextmenu", { bubbles: true, cancelable: true })));
  assert.deepEqual(events, ["s950", "s950"]);
  input(container.querySelector('input[type="search"]'), "Session 998");
  assert.equal(container.querySelectorAll(".av-agent-session-row").length, 1);
  assert.equal(container.querySelector("[data-session-id]").dataset.sessionId, "s998");
});

test("keyboard Home, End, arrows and Tab reveal and focus unmounted sessions", () => {
  const { container } = mount(AgentSessionList, { items: sessions, onSelect: () => {} });
  let button = container.querySelector(".av-agent-session-button");
  act(() => button.focus());
  key(button, "End");
  assert.equal(document.activeElement.closest("[data-session-id]").dataset.sessionId, "s999");
  key(document.activeElement, "ArrowUp");
  assert.equal(document.activeElement.closest("[data-session-id]").dataset.sessionId, "s998");
  key(document.activeElement, "Tab");
  assert.equal(document.activeElement.closest("[data-session-id]").dataset.sessionId, "s999");
  key(document.activeElement, "Home");
  assert.equal(document.activeElement.closest("[data-session-id]").dataset.sessionId, "s0");
});

test("thread hub windows across many projects and expands a newly selected collapsed project", () => {
  const threads = sessions.map((item, i) => ({ ...item, platform: "codex", origin: "native", projectDir: `project-${Math.floor(i / 10)}` }));
  const props = { threads };
  const { container, render } = mount(AgentFederatedThreadHub, props);
  assert.ok(container.querySelectorAll(".av-agent-hub-row").length < 25);
  const toggle = container.querySelector(".av-agent-hub-group-toggle");
  act(() => toggle.click());
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  render({ ...props, selectedThreadId: "s8" });
  assert.equal(container.querySelector('[data-thread-id="s8"]').dataset.selected, "true");
  render({ ...props, selectedThreadId: "s990" });
  assert.equal(container.querySelector('[data-thread-id="s990"]').dataset.selected, "true");
  assert.ok(container.querySelectorAll(".av-agent-hub-row").length < 25);
});

test("expanded instance children are windowed and off-screen selection expands and reveals them", () => {
  const instances = sessions.map((item) => ({ id: item.id, dccApp: "blender", displayName: "Blender", instanceLabel: item.title, online: true }));
  const props = { instances, activeHostInstanceId: "s0" };
  const { container, render } = mount(AgentInstanceGroupList, props);
  act(() => container.querySelector("[aria-expanded]").click());
  assert.ok(container.querySelectorAll("[data-instance-id]").length < 30);
  render({ ...props, selectedInstanceId: "s980" });
  assert.equal(container.querySelector('[data-instance-id="s980"]').dataset.selected, "true");
  assert.ok(container.querySelector('[data-active-host="true"]'));
});

// happy-dom has no layout engine. Supply deterministic geometry and explicit
// ResizeObserver delivery so these tests exercise measured-height corrections.
function geometry(run) {
  const proto = window.HTMLElement.prototype;
  const originalRect = proto.getBoundingClientRect;
  const originalClientHeight = Object.getOwnPropertyDescriptor(proto, "clientHeight");
  const originalScrollHeight = Object.getOwnPropertyDescriptor(proto, "scrollHeight");
  const originalObserver = globalThis.ResizeObserver;
  const observers = new Set();
  const sizes = new Map();
  globalThis.ResizeObserver = class {
    constructor(callback) { this.callback = callback; observers.add(this); }
    observe() {}
    disconnect() { observers.delete(this); }
  };
  const rowHeight = (node) => node.dataset.windowKey ? sizes.get(node.dataset.windowKey) ?? 100 : Number.parseFloat(node.style.height) || 0;
  const contentHeight = (node) => {
    const content = node.querySelector("[data-windowed-rows]");
    return content ? [...content.children].reduce((sum, child) => sum + rowHeight(child), 0) : 0;
  };
  Object.defineProperty(proto, "clientHeight", { configurable: true, get: () => 300 });
  Object.defineProperty(proto, "scrollHeight", { configurable: true, get() { return contentHeight(this); } });
  proto.getBoundingClientRect = function () {
    const height = rowHeight(this);
    let top = 0;
    if (this.dataset.windowKey) {
      for (let sibling = this.previousElementSibling; sibling; sibling = sibling.previousElementSibling) top += rowHeight(sibling);
      top -= this.closest("[data-scroller]")?.scrollTop ?? 0;
    }
    return { top, bottom: top + height, height, width: 500, left: 0, right: 500, x: 0, y: top, toJSON() {} };
  };
  try { run({ sizes, resize: () => act(() => { for (const observer of [...observers]) observer.callback([]); }) }); }
  finally {
    proto.getBoundingClientRect = originalRect;
    if (originalClientHeight) Object.defineProperty(proto, "clientHeight", originalClientHeight); else delete proto.clientHeight;
    if (originalScrollHeight) Object.defineProperty(proto, "scrollHeight", originalScrollHeight); else delete proto.scrollHeight;
    globalThis.ResizeObserver = originalObserver;
  }
}

const makeRows = (ids) => ids.map((id) => ({ key: id, estimate: 100, render: () => React.createElement("div", null, id) }));

test("measured rows preserve their anchor across prepends and late height changes", () => geometry(({ sizes, resize }) => {
  const ids = Array.from({ length: 200 }, (_, i) => `m${i}`);
  function History({ ids }) {
    const scrollRef = useRef(null);
    return React.createElement("div", { ref: scrollRef, "data-scroller": true }, React.createElement(WindowedRows, { rows: makeRows(ids), scrollRef }));
  }
  const { container, render } = mount(History, { ids });
  const viewport = container.querySelector("[data-scroller]");
  scroll(viewport, 5050);
  sizes.set("m48", 250);
  resize();
  assert.equal(viewport.scrollTop, 5200);
  render({ ids: ["older0", "older1", ...ids] });
  assert.equal(viewport.scrollTop, 5400);
  assert.ok(container.querySelector('[data-window-key="m50"]'));
  assert.ok(container.querySelectorAll("[data-window-key]").length < 20);
}));

test("streaming follows the bottom only while pinned and cooperates with useConversationScroll", () => geometry(({ sizes, resize }) => {
  const ids = Array.from({ length: 200 }, (_, i) => `m${i}`);
  let controls;
  function History({ ids }) {
    const scrollRef = useRef(null);
    const contentRef = useRef(null);
    controls = useConversationScroll(scrollRef, contentRef);
    return React.createElement("div", { ref: scrollRef, "data-scroller": true },
      React.createElement("div", { ref: contentRef }, React.createElement(WindowedRows, { rows: makeRows(ids), scrollRef, followBottom: true })));
  }
  const { container, render } = mount(History, { ids });
  const viewport = container.querySelector("[data-scroller]");
  assert.equal(viewport.scrollTop, viewport.scrollHeight - 300);
  sizes.set("m199", 350);
  resize();
  assert.equal(viewport.scrollTop, viewport.scrollHeight - 300);
  scroll(viewport, 5050);
  sizes.set("m199", 700);
  resize();
  assert.equal(viewport.scrollTop, 5050);
  act(() => controls.beforePrepend());
  render({ ids: ["older0", "older1", ...ids] });
  assert.equal(viewport.scrollTop, 5250);
}));

test("AgentThread windows runtime messages and scrolling mounts older messages", () => geometry(() => {
  const messages = Array.from({ length: 200 }, (_, i) => ({ id: `m${i}`, role: i % 2 ? "assistant" : "user", content: `Message ${i}` }));
  const { container, render } = mount(AgentThread, { messages, enabled: true, onSend: async () => {}, Reply: ({ text }) => React.createElement("p", null, text) });
  const viewport = container.querySelector(".av-agent-viewport");
  assert.ok(container.querySelectorAll("[data-window-key]").length < 25);
  assert.ok(container.querySelector('[data-window-key="m199"]'));
  scroll(viewport, 0);
  assert.ok(container.querySelector('[data-window-key="m0"]'));
  assert.equal(container.querySelector('[data-window-key="m199"]'), null);
  assert.ok(container.querySelectorAll(".av-agent-user, .av-agent-assistant").length < 25);
  render({ messages: messages.slice(0, 3), enabled: true, onSend: async () => {} });
  assert.equal(container.querySelectorAll(".av-agent-user, .av-agent-assistant").length, 3);
}));
