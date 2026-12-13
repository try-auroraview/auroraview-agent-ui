import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { mount, input, window } from "./dom.mjs";
import { AgentBrowser, AgentBrowserFrame } from "../dist/browser.js";
import { createAgentBrowserSearchResolver, resolveAgentBrowserAddress } from "../dist/browser-model.js";
import { AgentBrowserNativeSurface } from "../dist/browser-surface.js";

const first = { id: "tab-1", title: "First", url: "https://example.com/", status: "ready", canGoBack: true };
const second = { id: "tab-2", title: "Second", url: "https://example.org/", status: "ready", canGoBack: true };
const defaults = { tabs: [first, second], activeTabId: first.id, onSelect() {}, onNavigate() {},
  renderSurface: ({ tab }) => React.createElement("div", { "data-surface": tab.id }, tab.url) };

test("browser addresses normalize without executing schemes, credentials, or implicit searches", () => {
  assert.equal(resolveAgentBrowserAddress(" example.com/docs "), "https://example.com/docs");
  assert.equal(resolveAgentBrowserAddress("localhost:4178/path"), "http://localhost:4178/path");
  assert.equal(resolveAgentBrowserAddress("[::1]:4178/"), "http://[::1]:4178/");
  assert.equal(resolveAgentBrowserAddress("about:blank"), "about:blank");
  for (const address of ["", "find a page", "javascript:alert(1)", "data:text/html,<p>x", "file:///private", "https://user:secret@example.com", "https://bad host/", "https://example.com/\nsecret"])
    assert.equal(resolveAgentBrowserAddress(address), undefined, address);
});

test("navigation submits the edited address with the correct tab ID after blur", () => {
  const calls = [];
  const { container } = mount(AgentBrowser, { ...defaults, onNavigate: (value) => calls.push(value) });
  const address = container.querySelector("input");
  act(() => address.focus());
  input(address, "localhost:4178/notes");
  act(() => address.blur());
  act(() => container.querySelector("form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })));
  assert.deepEqual(calls, [{ tabId: first.id, url: "http://localhost:4178/notes" }]);
  input(address, "javascript:alert(1)");
  act(() => container.querySelector("form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })));
  assert.equal(calls.length, 1);
  assert.ok(container.querySelector('[role="alert"]'));
});

test("browser tabs retain mounted surfaces and actions follow the current host snapshot", () => {
  const calls = [];
  const props = { ...defaults, onBack: (id) => calls.push(id), onClose: (id) => calls.push(`close:${id}`) };
  const { container, render } = mount(AgentBrowser, props);
  const firstSurface = container.querySelector('[data-surface="tab-1"]');
  assert.equal(container.querySelectorAll('[role="tabpanel"]:not([hidden])').length, 1);
  render({ ...props, activeTabId: second.id });
  assert.equal(container.querySelector('[data-surface="tab-1"]'), firstSurface);
  act(() => container.querySelector('[aria-label="Back"]').click());
  assert.deepEqual(calls, [second.id]);
  render({ ...props, tabs: [second], activeTabId: first.id });
  act(() => container.querySelector('[aria-label="Back"]').click());
  act(() => container.querySelector('[aria-label="Close tab: Second"]').click());
  assert.deepEqual(calls, [second.id, second.id, `close:${second.id}`]);
});

test("browser tab keyboard navigation and an empty browser remain actionable", () => {
  const selected = [];
  const { container, render } = mount(AgentBrowser, { ...defaults, onSelect: (id) => selected.push(id) });
  const tabs = container.querySelectorAll('[role="tab"]');
  act(() => tabs[0].dispatchEvent(new window.KeyboardEvent("keydown", { key: "End", bubbles: true })));
  assert.deepEqual(selected, [second.id]);
  assert.equal(document.activeElement, tabs[1]);
  let created = 0;
  render({ ...defaults, tabs: [], onNew: () => created++ });
  act(() => [...container.querySelectorAll("button")].at(-1).click());
  assert.equal(created, 1);
});

test("iframe fallback needs an explicit permitted origin and keeps its sandbox", () => {
  const { container, render } = mount(AgentBrowserFrame, { url: first.url, title: "Preview", allowedOrigins: [] });
  assert.equal(container.querySelector("iframe"), null);
  render({ url: first.url, title: "Preview", allowedOrigins: ["https://example.com"] });
  const frame = container.querySelector("iframe");
  assert.equal(frame.getAttribute("src"), first.url);
  assert.equal(frame.getAttribute("sandbox"), "allow-scripts allow-forms");
  assert.equal(frame.getAttribute("referrerpolicy"), "no-referrer");
  render({ url: "javascript:alert(1)", title: "Preview", allowedOrigins: ["https://example.com"] });
  assert.equal(container.querySelector("iframe"), null);
});

test("native surface hides the previous tab on rebinding and the current tab on unmount", (t) => {
  const original = window.HTMLElement.prototype.getBoundingClientRect;
  window.HTMLElement.prototype.getBoundingClientRect = () => new window.DOMRect(10, 20, 300, 200);
  t.after(() => { window.HTMLElement.prototype.getBoundingClientRect = original; });
  const calls = [];
  const props = { tab: first, active: true, onSurfaceChange: (state) => calls.push(state) };
  const { render, unmount } = mount(AgentBrowserNativeSurface, props);
  assert.equal(calls.at(-1).visible, true);
  assert.deepEqual(calls.at(-1).bounds, { x: 10, y: 20, width: 300, height: 200 });
  render({ ...props, suspended: true });
  assert.equal(calls.at(-1).visible, false);
  calls.length = 0;
  render({ ...props, tab: second });
  assert.equal(calls[0].tabId, first.id);
  assert.equal(calls[0].visible, false);
  unmount();
  assert.equal(calls.at(-1).tabId, second.id);
  assert.equal(calls.at(-1).visible, false);
});

test("search resolver converts plain queries while blocking executable URLs", () => {
  const resolve = createAgentBrowserSearchResolver("https://www.google.com/search?q={query}");
  assert.equal(resolve("dcc-mcp"), "https://www.google.com/search?q=dcc-mcp");
  assert.equal(resolve("auroraview maya python"), "https://www.google.com/search?q=auroraview%20maya%20python");
  assert.equal(resolve("example.com/docs"), "https://example.com/docs");
  assert.equal(resolve("about:blank"), "about:blank");
  for (const blocked of ["", "javascript:alert(1)", "data:text/html,<script>", "file:///etc/passwd", "https://user:secret@example.com"])
    assert.equal(resolve(blocked), undefined, blocked);
});
