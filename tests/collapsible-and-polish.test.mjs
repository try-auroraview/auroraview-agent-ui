import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act, createRef } from "react";
import { mount } from "./dom.mjs";
import {
  AgentCollapsibleSection,
  AgentCornerBadge,
  AgentIconButton,
  AgentStatusDot,
} from "../dist/collapsible.js";
import { AgentBrowser } from "../dist/browser.js";
import { AgentVirtualList } from "../dist/virtual-list.js";
import { AgentSubagentSessionPane } from "../dist/subagents.js";
import { AgentStudioDeployPanel } from "../dist/onboarding.js";

test("AgentCollapsibleSection toggles disclosure, supports lazy mounting, and respects controlled state", () => {
  let childMounts = 0;
  function HeavyChild() {
    childMounts++;
    return React.createElement("div", { "data-testid": "heavy-body" }, "Loaded");
  }

  const { container } = mount(AgentCollapsibleSection, {
    title: "Telemetry",
    count: 4,
    statusTone: "info",
    defaultOpen: false,
    lazy: true,
    testId: "sec-lazy",
    children: React.createElement(HeavyChild),
  });

  const sec = container.querySelector('[data-testid="sec-lazy"]');
  assert.equal(sec.getAttribute("data-open"), "false");
  assert.equal(childMounts, 0);
  assert.equal(container.querySelector('[data-testid="heavy-body"]'), null);

  act(() => {
    sec.querySelector(".av-agent-collapsible-trigger").click();
  });
  assert.equal(sec.getAttribute("data-open"), "true");
  assert.equal(childMounts, 1);
  assert.ok(container.querySelector('[data-testid="heavy-body"]'));

  // Controlled mode notifies onOpenChange without mutating internally
  const toggles = [];
  const { container: ctrlEl, render } = mount(AgentCollapsibleSection, {
    title: "Controlled",
    open: false,
    onOpenChange: (next) => toggles.push(next),
    children: React.createElement("span", null, "Body"),
  });
  act(() => {
    ctrlEl.querySelector(".av-agent-collapsible-trigger").click();
  });
  assert.deepEqual(toggles, [true]);
  assert.equal(ctrlEl.querySelector("section").getAttribute("data-open"), "false");
  render({
    title: "Controlled",
    open: true,
    onOpenChange: (next) => toggles.push(next),
    children: React.createElement("span", null, "Body"),
  });
  assert.equal(ctrlEl.querySelector("section").getAttribute("data-open"), "true");
});

test("AgentCornerBadge, AgentIconButton, and AgentStatusDot render icon-first cues with 99+ cap", () => {
  const { container: badgeEl } = mount(AgentCornerBadge, {
    value: "00:42",
    tone: "info",
    position: "bottom-right",
    srLabel: "Duration",
  });
  const badge = badgeEl.querySelector(".av-agent-corner-badge");
  assert.equal(badge.getAttribute("data-position"), "bottom-right");
  assert.equal(badge.getAttribute("data-tone"), "info");
  assert.ok(badge.textContent.includes("00:42"));

  let clicks = 0;
  const { container: btnEl } = mount(AgentIconButton, {
    icon: React.createElement("svg", { width: 12, height: 12 }),
    label: "Notifications",
    badgeCount: 124,
    onClick: () => clicks++,
  });
  const btn = btnEl.querySelector("button");
  assert.equal(btn.getAttribute("aria-label"), "Notifications");
  assert.equal(btn.getAttribute("data-icon-only"), "true");
  assert.equal(btn.querySelector(".av-agent-icon-btn-badge").textContent, "99+");
  act(() => btn.click());
  assert.equal(clicks, 1);

  const { container: dotEl } = mount(AgentStatusDot, {
    tone: "success",
    pulse: true,
    label: "Online",
  });
  const dot = dotEl.querySelector(".av-agent-status-dot");
  assert.equal(dot.getAttribute("role"), "status");
  assert.equal(dot.getAttribute("data-pulse"), "true");
});

test("AgentBrowser exposes origin security classification, slim progress bar, zoom controls, and toolbar slots", () => {
  const zoomCalls = [];
  const { container, render } = mount(AgentBrowser, {
    tabs: [
      { id: "t-sec", title: "Docs", url: "https://docs.example.com/", status: "loading", canGoBack: true },
      { id: "t-loc", title: "Local", url: "http://localhost:4173/", status: "ready" },
    ],
    activeTabId: "t-sec",
    zoomLevel: 1.0,
    onSelect: () => {},
    onNavigate: () => {},
    onZoomChange: (tabId, next) => zoomCalls.push([tabId, next]),
    toolbarStart: React.createElement("span", { "data-testid": "slot-start" }, "S"),
    toolbarEnd: React.createElement("span", { "data-testid": "slot-end" }, "E"),
    renderSurface: ({ tab }) => React.createElement("div", { "data-surface": tab.id }),
  });

  assert.equal(container.querySelector(".av-agent-browser-origin").getAttribute("data-origin"), "secure");
  assert.ok(container.querySelector(".av-agent-browser-progress-bar"));
  assert.ok(container.querySelector('[data-testid="slot-start"]'));
  assert.ok(container.querySelector('[data-testid="slot-end"]'));
  assert.equal(container.querySelector(".av-agent-browser-zoom-val").textContent, "100%");

  act(() => {
    container.querySelector('[aria-label="Zoom in"]').click();
  });
  assert.deepEqual(zoomCalls.at(-1), ["t-sec", 1.1]);

  render({
    tabs: [
      { id: "t-sec", title: "Docs", url: "https://docs.example.com/", status: "loading", canGoBack: true },
      { id: "t-loc", title: "Local", url: "http://localhost:4173/", status: "ready" },
    ],
    activeTabId: "t-loc",
    zoomLevel: 1.2,
    onSelect: () => {},
    onNavigate: () => {},
    onZoomChange: (tabId, next) => zoomCalls.push([tabId, next]),
    renderSurface: ({ tab }) => React.createElement("div", { "data-surface": tab.id }),
  });
  assert.equal(container.querySelector(".av-agent-browser-origin").getAttribute("data-origin"), "local");
  assert.equal(container.querySelector(".av-agent-browser-progress-bar"), null);
  act(() => {
    container.querySelector(".av-agent-browser-zoom-val").click();
  });
  assert.deepEqual(zoomCalls.at(-1), ["t-loc", 1]);
});

test("AgentVirtualList exposes scrollToIndex handle and strict CSS containment", () => {
  const listRef = createRef();
  const items = Array.from({ length: 500 }, (_, i) => `Row ${i}`);
  const { container } = mount(AgentVirtualList, {
    listRef,
    items,
    itemHeight: 40,
    height: 200,
    getKey: (item) => item,
    renderItem: (item) => React.createElement("div", null, item),
  });

  const viewport = container.querySelector(".av-agent-virtual-list");
  assert.equal(viewport.style.contain, "strict");
  assert.equal(typeof listRef.current?.scrollToIndex, "function");

  act(() => {
    listRef.current.scrollToIndex(100);
  });
  assert.equal(viewport.scrollTop, 4000);
  assert.ok(container.textContent.includes("Row 100"));
});

test("Subagent telemetry and Studio Deploy advanced paths start collapsed and expand cleanly", () => {
  const { container: subEl } = mount(AgentSubagentSessionPane, {
    worker: {
      sessionId: "sess-telemetry-1",
      agentId: "rig-qa",
      label: "Laplace",
      status: "running",
      runId: "run-9",
      actualModel: "gpt-6.1-terra",
      modelVerified: true,
      worktreeBranch: "feat/rig-qa",
    },
    messages: [],
  });
  const subSec = subEl.querySelector('[data-testid="subagent-telemetry-collapsible"]');
  assert.equal(subSec.getAttribute("data-open"), "false");
  act(() => {
    subSec.querySelector(".av-agent-collapsible-trigger").click();
  });
  assert.equal(subSec.getAttribute("data-open"), "true");

  const { container: depEl } = mount(AgentStudioDeployPanel, {
    availableAdapters: [{ id: "maya", label: "Maya" }],
  });
  const depSec = depEl.querySelector('[data-testid="deploy-advanced-collapsible"]');
  assert.equal(depSec.getAttribute("data-open"), "false");
  act(() => {
    depSec.querySelector(".av-agent-collapsible-trigger").click();
  });
  assert.equal(depSec.getAttribute("data-open"), "true");
});
