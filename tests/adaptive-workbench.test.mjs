import assert from "node:assert/strict";
import test from "node:test";
import { act, createElement as h, createRef } from "react";
import { mount, input, window } from "./dom.mjs";
import { AgentBrowserNativeSurface, AgentBrowserTabStrip, AgentBrowserToolbar,
  createAgentBrowserSearchResolver } from "@auroraview/agent-ui/browser";
import { AgentAdaptiveComposerFooter, AgentIconButton, resolveAgentPaneLayout } from "@auroraview/agent-ui/adaptive";
import { AgentTeachingIsland } from "@auroraview/agent-ui/teaching-coach";
import { AgentOverlayProvider } from "../dist/overlay-context.js";

const tabs = [{ id: "1", title: "记忆", panelId: "preview-1" },
  { id: "2", title: "Docs", url: "https://example.org/docs", status: "ready" }];
const key = (node, key, props = {}) => act(() => {
  node.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...props }));
});
const size = (el, name, value) => Object.defineProperty(el, name, { value, configurable: true });

function resizeHarness(t) {
  const observers = new Set();
  const original = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    constructor(handler) { this.handler = handler; }
    observe() { observers.add(this); }
    disconnect() { observers.delete(this); }
  };
  t.after(() => { globalThis.ResizeObserver = original; });
  return () => act(() => { for (const observer of Array.from(observers)) observer.handler(); });
}

test("mixed tabs support manual activation, dismissal and focus transfer without taking global shortcuts", () => {
  const calls = [];
  const props = { tabs, activeTabId: "1", activation: "manual", onSelect: id => calls.push(id),
    onClose: id => calls.push("close:" + id), onNew() {}, onTabContextMenu: id => calls.push("menu:" + id),
    labels: { closeTab: "关闭", newTab: "新建" } };
  const { container, render } = mount(AgentBrowserTabStrip, props);
  const [one, two] = container.querySelectorAll('[role=tab]');
  assert.equal(one.getAttribute("aria-controls"), "preview-1");
  assert.equal(one.tabIndex, 0);
  assert.equal(two.tabIndex, -1);
  key(one, "ArrowLeft");
  assert.equal(document.activeElement, two);
  assert.deepEqual(calls, []);
  act(() => two.click());
  key(two, "Home", { ctrlKey: true });
  assert.equal(document.activeElement, two);
  act(() => two.dispatchEvent(new window.MouseEvent("contextmenu", { bubbles: true })));
  key(two, "Delete");
  assert.deepEqual(calls, ["2", "menu:2", "close:2"]);
  render({ ...props, tabs: [tabs[0]] });
  assert.equal(document.activeElement, one);
  act(() => container.querySelector('[title="关闭: 记忆"]').click());
  render({ ...props, tabs: [] });
  assert.equal(document.activeElement.title, "新建");
});

test("overflow picker follows measured capacity and selects offscreen tabs by id", t => {
  const resize = resizeHarness(t);
  const selected = [];
  const { container } = mount(AgentBrowserTabStrip, {
    tabs, onSelect: id => selected.push(id), labels: { allTabs: "所有页签" },
  });
  const list = container.querySelector("[role=tablist]");
  size(list, "scrollWidth", 340);
  size(list, "clientWidth", 160);
  resize();
  const picker = container.querySelector("select");
  assert.equal(picker.getAttribute("aria-label"), "所有页签");
  assert.equal(picker.options.length, 2);
  act(() => {
    picker.value = "2";
    picker.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
  assert.deepEqual(selected, ["2"]);
  size(list, "clientWidth", 340);
  resize();
  assert.equal(container.querySelector("select"), null);
});

test("browser toolbar honors canonical URLs, composition, escape, search and host capabilities", () => {
  const calls = [];
  const props = { tab: { ...tabs[1], status: "loading" }, formatAddress: url => new URL(url).hostname,
    labels: { address: "网址", reload: "重新加载", stop: "停止", invalidAddress: "无效地址" },
    resolveAddress: createAgentBrowserSearchResolver("https://search.example/?q={query}"),
    onNavigate: value => calls.push(value), onReload: id => calls.push("reload:" + id) };
  const { container, render } = mount(AgentBrowserToolbar, props);
  const address = container.querySelector("input");
  const submit = () => act(() => container.querySelector("form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })));
  assert.equal(address.value, "example.org");
  act(() => container.querySelector('[aria-label="重新加载"]').click());
  act(() => address.focus());
  assert.equal(address.value, props.tab.url);
  input(address, "中文");
  act(() => address.dispatchEvent(new window.Event("compositionstart", { bubbles: true })));
  submit();
  assert.deepEqual(calls, ["reload:2"]);
  act(() => address.dispatchEvent(new window.Event("compositionend", { bubbles: true })));
  submit();
  assert.deepEqual(calls.at(-1), { tabId: "2", url: "https://search.example/?q=%E4%B8%AD%E6%96%87" });
  input(address, "javascript:alert(1)");
  submit();
  assert.equal(container.querySelector('[role=alert]').textContent, "无效地址");
  key(address, "Escape");
  assert.equal(address.value, "example.org");
  assert.equal(container.querySelector('[role=alert]'), null);
  render({ ...props, onStop: id => calls.push("stop:" + id) });
  act(() => container.querySelector('[aria-label="停止"]').click());
  assert.equal(calls.at(-1), "stop:2");
});

test("history roves across enabled controls, leaving editing keys to the address field", () => {
  const addressRef = createRef();
  const { container } = mount(AgentBrowserToolbar, { tab: { ...tabs[1], canGoBack: true },
    addressRef, onBack() {}, onReload() {}, onNavigate: assert.fail });
  const [back, forward, reload] = container.querySelectorAll('[role=toolbar] button');
  assert.equal(forward.disabled, true);
  act(() => back.focus());
  key(back, "ArrowRight");
  assert.equal(document.activeElement, reload);
  assert.equal(back.tabIndex, -1);
  key(reload, "Home");
  assert.equal(document.activeElement, back);
  act(() => addressRef.current.focus());
  key(addressRef.current, "Home");
  assert.equal(document.activeElement, addressRef.current);
});

test("native redirects update the committed address without overwriting a focused search draft", () => {
  const props = { tab: tabs[1], onNavigate: assert.fail, formatAddress: url => url.replace("https://", "") };
  const { container, render } = mount(AgentBrowserToolbar, props);
  const address = container.querySelector("input");
  act(() => address.focus());
  input(address, "search draft");
  render({ ...props, tab: { ...tabs[1], url: "https://example.org/settled" } });
  assert.equal(address.value, "search draft");
  act(() => address.blur());
  assert.equal(address.value, "example.org/settled");
  act(() => address.focus());
  assert.equal(address.value, "https://example.org/settled");
});

test("inline coach reserves a row and ignores Escape in a sibling without hiding a native view", () => {
  const changes = [];
  const step = { id: "one", title: "示例", instruction: "请继续" };
  const flow = { id: "tour", title: "教程", steps: [step] };
  const props = { active: true, flow, step, stepIndex: 0, totalSteps: 1, mode: "coach", status: "guiding",
    placement: "inline", onAssistStep() {}, labels: { assistStep: "帮我" } };
  const { container, render } = mount(p => h(AgentOverlayProvider, { onOcclusionChange: value => changes.push(value) },
    h(AgentTeachingIsland, p), h("input")), props);
  const island = container.querySelector('[data-placement=inline]');
  assert.equal(island.nextElementSibling.tagName, "INPUT");
  assert.equal(island.querySelector('[aria-label="帮我"]').title, "帮我");
  key(container.querySelector("input"), "Escape");
  assert.equal(island.dataset.expanded, "true");
  key(island, "Escape");
  assert.equal(island.dataset.expanded, "false");
  act(() => island.querySelector(".av-teach-identity").click());
  assert.deepEqual(changes, []);
  render({ ...props, placement: "top-center" });
  assert.equal(changes.at(-1), true);
  render(props);
  assert.equal(changes.at(-1), false);
});

test("native geometry is clipped in CSS pixels and reacts to position-only changes and loss of visibility", () => {
  const updates = [];
  const props = { active: true, tab: tabs[1], onSurfaceChange: state => updates.push(state) };
  const { container, render } = mount(AgentBrowserNativeSurface, props);
  const slot = container.firstElementChild;
  container.style.overflowX = "hidden";
  container.getBoundingClientRect = () => new window.DOMRect(12, 0, 300, 450);
  size(container, "clientWidth", 300);
  slot.getBoundingClientRect = () => new window.DOMRect(-2, 60.5, 400, 200);
  render(props);
  assert.deepEqual(updates.at(-1).bounds, { x: 12, y: 60.5, width: 300, height: 200 });
  const count = updates.length;
  render(props);
  assert.equal(updates.length, count);
  slot.getBoundingClientRect = () => new window.DOMRect(15, -300, 280, 200);
  render(props);
  assert.equal(updates.at(-1).visible, false);
});

test("composer measures actual actions, preserves Voice and Stop, and restores focus after Escape", t => {
  const resize = resizeHarness(t);
  const changes = [], ref = createRef();
  const { container } = mount(AgentAdaptiveComposerFooter, {
    controls: h("button", null, "Model"), secondary: h("button", null, "Extra"), moreLabel: "更多",
    children: [h(AgentIconButton, { key: "voice", label: "通话", title: "启动语音", ref }, h("svg")),
      h("button", { key: "stop" }, "Stop")],
    onOverflowChange: value => changes.push(value),
  });
  const row = container.querySelector(".av-action-row");
  const primary = container.querySelector(".av-action-primary");
  const group = container.querySelector(".av-action-extra");
  size(row, "clientWidth", 216);
  size(group.firstElementChild, "offsetWidth", 180);
  size(primary, "offsetWidth", 72);
  resize();
  const more = container.querySelector('[aria-label="更多"]');
  assert.equal(ref.current.getAttribute("aria-label"), "通话");
  assert.equal(ref.current.title, "启动语音");
  assert.equal(primary.contains(ref.current), true);
  assert.equal(primary.lastElementChild.textContent, "Stop");
  assert.equal(group.hasAttribute("inert"), true);
  act(() => more.click());
  assert.equal(group.hasAttribute("inert"), false);
  key(group, "Escape");
  assert.equal(document.activeElement, more);
  assert.deepEqual(changes, [true, false]);
  size(row, "clientWidth", 640);
  resize();
  assert.equal(container.querySelector('[aria-label="更多"]'), null);
  assert.equal(group.hasAttribute("inert"), false);
});

test("pane budgets across 90–200% scaling never overcommit or mutate saved open widths", () => {
  const panes = Object.freeze({ railWidth: 48, sidebarWidth: 268, rightWidth: 680, profileWidth: 344 });
  for (const zoom of [.9, 1, 1.1, 1.25, 1.5, 2]) {
    for (const size of [220, 320, 380, 720, 900, 1024, 1080, 1200, 1440, 1920, 2560]) {
      const width = size / zoom;
      const layout = resolveAgentPaneLayout({ ...panes, width });
      const used = 48 + layout.centerWidth + (layout.rightOverlay ? 0 : layout.rightWidth + 7) +
        (layout.sidebarOverlay ? 0 : layout.sidebarWidth) + (layout.profileOverlay ? 0 : layout.profileWidth);
      assert.ok(Math.abs(used - width) < 0.001);
      assert.ok(layout.centerWidth >= Math.min(width - 48, 360) - 0.001);
      if (width < 1024) assert.ok(layout.profileOverlay && layout.rightOverlay);
      if (width < 720) assert.ok(layout.sidebarOverlay);
      if (!layout.rightOverlay) assert.ok(layout.rightWidth >= 300 && layout.rightWidth <= layout.maxRightWidth);
    }
  }
  const closed = resolveAgentPaneLayout({ width: 500 });
  assert.equal(closed.centerWidth, 500);
  assert.equal(closed.sidebarOverlay || closed.profileOverlay || closed.rightOverlay, false);
  assert.equal(resolveAgentPaneLayout({ ...panes, width: NaN }).centerWidth, 0);
});
