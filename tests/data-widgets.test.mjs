import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act, useState } from "react";
import { input, mount, window } from "./dom.mjs";
import {
  AgentChartCard,
  AgentDataInspector,
  AgentDataTable,
  AgentMetricGrid,
  AgentPresencePeers,
} from "../dist/data-widgets.js";

function clickElement(el) {
  act(() => {
    el.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  });
}

function pressKey(target, key, opts = {}) {
  act(() => {
    target.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts }));
  });
}

/* -------------------------------------------------------------------------- */
/* 1. AgentMetricGrid                                                         */
/* -------------------------------------------------------------------------- */

test("AgentMetricGrid renders KPI cards, sparklines, delta tones, and interactive selection", () => {
  const selected = [];
  const items = [
    {
      id: "fps",
      label: "Viewport FPS",
      value: 60,
      delta: "+12%",
      deltaTone: "positive",
      subtitle: "Target 60 Hz",
      sparkline: [48, 52, 55, 58, 60],
      accent: "#34d399",
    },
    {
      id: "errors",
      label: "Shader Errors",
      value: 3,
      delta: "+2",
      deltaTone: "negative",
      sparkline: [5, 5, 5],
    },
    {
      id: "nodes",
      label: "Active Nodes",
      value: "1,420",
      delta: "0%",
      deltaTone: "neutral",
      sparkline: [42], // < 2 points: no sparkline
    },
  ];

  const { container, render } = mount(AgentMetricGrid, {
    items,
    columns: 3,
    onSelectMetric: (item) => selected.push(item.id),
  });

  const grid = container.querySelector(".av-agent-metric-grid");
  assert.equal(grid.dataset.columns, "3");

  const cards = [...container.querySelectorAll(".av-agent-metric-card")];
  assert.equal(cards.length, 3);
  assert.equal(cards[0].tagName, "BUTTON");
  assert.equal(cards[0].dataset.interactive, "true");

  assert.equal(cards[0].querySelector(".av-agent-metric-delta").dataset.tone, "positive");
  assert.equal(cards[1].querySelector(".av-agent-metric-delta").dataset.tone, "negative");
  assert.equal(cards[2].querySelector(".av-agent-metric-delta").dataset.tone, "neutral");

  // Sparklines rendered for items with >= 2 finite points
  assert.ok(cards[0].querySelector("svg.av-agent-metric-sparkline polyline"));
  assert.ok(cards[0].querySelector("svg.av-agent-metric-sparkline polygon"));
  const flatPoints = cards[1].querySelector("svg.av-agent-metric-sparkline polyline").getAttribute("points");
  assert.ok(flatPoints && !flatPoints.includes("NaN"), "flat sparkline must not produce NaN");
  assert.equal(cards[2].querySelector("svg.av-agent-metric-sparkline"), null);

  act(() => cards[1].click());
  assert.deepEqual(selected, ["errors"]);

  // Non-interactive mode renders div cards
  render({ items, onSelectMetric: undefined });
  assert.equal(container.querySelector(".av-agent-metric-card").tagName, "DIV");
});

/* -------------------------------------------------------------------------- */
/* 2. AgentChartCard                                                          */
/* -------------------------------------------------------------------------- */

test("AgentChartCard switches Bar / Line / Donut, renders threshold, selects datum, and exports", () => {
  const clickedDatums = [];
  const exported = [];
  const kindChanges = [];

  const data = [
    { id: "maya", label: "Maya", value: 120, meta: "42 jobs" },
    { id: "blender", label: "Blender", value: 80, meta: "28 jobs" },
    { id: "houdini", label: "Houdini", value: 40, meta: "14 jobs" },
  ];

  const { container } = mount(AgentChartCard, {
    title: "Render Queue",
    subtitle: "Active minutes by DCC",
    data,
    unit: "min",
    threshold: { value: 90, label: "SLA 90 min" },
    onKindChange: (k) => kindChanges.push(k),
    onSelectDatum: (d) => clickedDatums.push(d.id),
    onExport: (fmt) => exported.push(fmt),
  });

  // Default is Bar
  const svgBar = container.querySelector('svg[role="img"]');
  assert.ok(svgBar);
  assert.equal(container.querySelectorAll(".av-agent-chart-bar").length, 3);
  assert.ok(container.querySelector(".av-agent-chart-threshold-line"));
  assert.equal(container.querySelector(".av-agent-chart-threshold-label").textContent, "SLA 90 min");

  // Click a bar
  clickElement(container.querySelector('.av-agent-chart-bar[data-datum-id="maya"]'));
  assert.deepEqual(clickedDatums, ["maya"]);
  const readout = container.querySelector(".av-agent-chart-readout");
  assert.ok(readout.textContent.includes("Maya"));
  assert.ok(readout.textContent.includes("120 min"));
  assert.ok(readout.textContent.includes("42 jobs"));

  // Switch to Line
  act(() => container.querySelector('.av-agent-chart-kind-btn[data-kind="line"]').click());
  assert.equal(
    container.querySelector('.av-agent-chart-kind-btn[data-kind="line"]').getAttribute("aria-pressed"),
    "true",
  );
  assert.ok(container.querySelector("polyline.av-agent-chart-line"));
  assert.ok(container.querySelector("polygon.av-agent-chart-area"));
  assert.equal(container.querySelectorAll("circle.av-agent-chart-point").length, 3);
  assert.ok(container.querySelector(".av-agent-chart-threshold-line"));

  clickElement(container.querySelector('.av-agent-chart-point[data-datum-id="blender"]'));
  assert.deepEqual(clickedDatums, ["maya", "blender"]);

  // Switch to Donut
  act(() => container.querySelector('.av-agent-chart-kind-btn[data-kind="donut"]').click());
  assert.equal(container.querySelectorAll(".av-agent-chart-donut-seg").length, 3);
  const seg = container.querySelector('.av-agent-chart-donut-seg[data-datum-id="maya"]');
  assert.ok(seg.getAttribute("stroke-dasharray"));
  assert.ok(seg.getAttribute("stroke-dashoffset") !== null);

  const legendItems = [...container.querySelectorAll(".av-agent-chart-legend-item")];
  assert.equal(legendItems.length, 3);
  act(() => legendItems[2].click());
  assert.deepEqual(clickedDatums, ["maya", "blender", "houdini"]);
  assert.equal(container.querySelector(".av-agent-chart-donut-center-value").textContent, "40 min");
  assert.equal(container.querySelector(".av-agent-chart-donut-center-label").textContent, "Houdini");

  // Export CSV / JSON
  act(() => container.querySelector('.av-agent-chart-export-btn[data-export="csv"]').click());
  act(() => container.querySelector('.av-agent-chart-export-btn[data-export="json"]').click());
  assert.deepEqual(exported, ["csv", "json"]);
  assert.deepEqual(kindChanges, ["line", "donut"]);
});

test("AgentChartCard supports allowKindSwitch=false and empty data", () => {
  const { container } = mount(AgentChartCard, {
    title: "Empty Chart",
    data: [],
    allowKindSwitch: false,
  });

  assert.equal(container.querySelector(".av-agent-chart-segmented"), null);
  assert.equal(container.querySelector(".av-agent-chart-empty").textContent, "No chart data");
});

/* -------------------------------------------------------------------------- */
/* 3. AgentDataTable                                                          */
/* -------------------------------------------------------------------------- */

test("AgentDataTable searches, sorts with aria-sort, selects rows, and exports", () => {
  const selected = [];
  const exported = [];
  const rows = [
    { id: "r1", asset: "Hero Rig", polyCount: 12000, host: "Maya" },
    { id: "r2", asset: "Tree Oak", polyCount: 4500, host: "Blender" },
    { id: "r3", asset: "Crate Prop", polyCount: 850, host: "Houdini" },
  ];
  const columns = [
    { id: "asset", label: "Asset", sortable: true },
    { id: "polyCount", label: "Polygons", align: "end", sortable: true },
    { id: "host", label: "Host" },
  ];

  const { container } = mount(AgentDataTable, {
    title: "Scene Assets",
    columns,
    rows,
    getRowId: (r) => r.id,
    selectedRowId: "r2",
    onSelectRow: (r) => selected.push(r.id),
    onExport: (fmt) => exported.push(fmt),
  });

  assert.equal(container.querySelector(".av-agent-table-count").textContent, "3 rows");
  assert.equal(container.querySelector('.av-agent-table-row[data-row-id="r2"]').dataset.selected, "true");

  // Sort by polyCount: none -> ascending -> descending -> none
  const polyTh = container.querySelectorAll("th.av-agent-table-th")[1];
  const polySortBtn = polyTh.querySelector(".av-agent-table-sort-btn");
  assert.equal(polyTh.getAttribute("aria-sort"), "none");

  act(() => polySortBtn.click());
  assert.equal(polyTh.getAttribute("aria-sort"), "ascending");
  assert.deepEqual(
    [...container.querySelectorAll(".av-agent-table-row")].map((tr) => tr.dataset.rowId),
    ["r3", "r2", "r1"],
  );

  act(() => polySortBtn.click());
  assert.equal(polyTh.getAttribute("aria-sort"), "descending");
  assert.deepEqual(
    [...container.querySelectorAll(".av-agent-table-row")].map((tr) => tr.dataset.rowId),
    ["r1", "r2", "r3"],
  );

  act(() => polySortBtn.click());
  assert.equal(polyTh.getAttribute("aria-sort"), "none");
  assert.deepEqual(
    [...container.querySelectorAll(".av-agent-table-row")].map((tr) => tr.dataset.rowId),
    ["r1", "r2", "r3"],
  );

  // Search filtering
  const search = container.querySelector('input[type="search"]');
  input(search, "blender");
  assert.equal(container.querySelector(".av-agent-table-count").textContent, "1 row");
  const filteredRows = [...container.querySelectorAll(".av-agent-table-row")];
  assert.equal(filteredRows.length, 1);
  assert.equal(filteredRows[0].dataset.rowId, "r2");

  // Row selection via click and keyboard
  act(() => filteredRows[0].click());
  pressKey(filteredRows[0], "Enter");
  assert.deepEqual(selected, ["r2", "r2"]);

  // No matches
  input(search, "zzzzzz");
  assert.equal(container.querySelector(".av-agent-table-empty").textContent, "No matching rows");

  // Export buttons
  act(() => container.querySelector('.av-agent-table-export-btn[data-export="csv"]').click());
  act(() => container.querySelector('.av-agent-table-export-btn[data-export="json"]').click());
  assert.deepEqual(exported, ["csv", "json"]);
});

test("AgentDataTable virtualizes 200+ rows into a bounded DOM window and updates on scroll", () => {
  const rows = Array.from({ length: 200 }, (_, i) => ({
    id: `row-${i}`,
    name: `Task ${i}`,
    duration: i * 10,
  }));
  const columns = [
    { id: "name", label: "Task" },
    { id: "duration", label: "Duration (ms)", align: "end" },
  ];

  const { container } = mount(AgentDataTable, {
    title: "Telemetry",
    columns,
    rows,
    getRowId: (r) => r.id,
    rowHeight: 36,
    maxHeight: 320,
    virtualizeAbove: 40,
  });

  const badge = container.querySelector(".av-agent-table-count");
  assert.equal(badge.textContent, "200 rows · Virtualized");
  assert.equal(badge.dataset.virtualized, "true");

  const scroller = container.querySelector(".av-agent-table-scroll");
  assert.equal(scroller.dataset.virtualized, "true");

  // At scrollTop = 0, visibleCount = ceil(320/36)=9, overscan = 6 -> 15 rows rendered
  const initialDomRows = [...container.querySelectorAll(".av-agent-table-row")];
  assert.ok(initialDomRows.length > 0 && initialDomRows.length <= 25, `expected bounded DOM rows, got ${initialDomRows.length}`);
  assert.equal(initialDomRows[0].dataset.rowId, "row-0");

  // Scroll down to ~row 100 (scrollTop = 3600)
  act(() => {
    scroller.scrollTop = 3600;
    scroller.dispatchEvent(new window.Event("scroll"));
  });

  const scrolledDomRows = [...container.querySelectorAll(".av-agent-table-row")];
  assert.ok(scrolledDomRows.length > 0 && scrolledDomRows.length <= 25);
  assert.equal(container.querySelector('.av-agent-table-row[data-row-id="row-0"]'), null);
  assert.ok(container.querySelector('.av-agent-table-row[data-row-id="row-100"]'));
  assert.ok(container.querySelectorAll(".av-agent-table-spacer").length >= 1);
});

/* -------------------------------------------------------------------------- */
/* 4. AgentDataInspector                                                      */
/* -------------------------------------------------------------------------- */

test("AgentDataInspector switches collections, expands JSON documents, copies, and refreshes", () => {
  const copiedDocs = [];
  let refreshed = 0;

  const collections = [
    {
      name: "runs",
      count: 2,
      documents: [
        { id: "run_01", data: { status: "done", fps: 60 }, updatedAt: "2m ago" },
        { id: "run_02", data: { status: "running", fps: 58 } },
      ],
    },
    {
      name: "checkpoints",
      count: 1,
      documents: [
        { id: "ckpt_a", data: { step: 5000, reward: 0.94 } },
      ],
    },
  ];

  const { container } = mount(AgentDataInspector, {
    title: "Magpie DB",
    collections,
    onRefresh: () => { refreshed += 1; },
    onCopyDocument: (doc) => copiedDocs.push(doc.id),
  });

  const tabs = [...container.querySelectorAll('[role="tab"]')];
  assert.equal(tabs.length, 2);
  assert.equal(tabs[0].getAttribute("aria-selected"), "true");
  assert.ok(tabs[0].textContent.includes("runs"));
  assert.ok(tabs[0].textContent.includes("2"));

  // First document is expanded by default
  const doc1 = container.querySelector('[data-doc-id="run_01"]');
  const doc2 = container.querySelector('[data-doc-id="run_02"]');
  assert.equal(doc1.dataset.expanded, "true");
  assert.equal(doc2.dataset.expanded, "false");
  assert.ok(doc1.querySelector(".av-agent-inspector-json").textContent.includes('"fps": 60'));

  // Toggle second document open
  act(() => doc2.querySelector(".av-agent-inspector-doc-toggle").click());
  assert.equal(doc2.dataset.expanded, "true");
  assert.ok(doc2.querySelector(".av-agent-inspector-json").textContent.includes('"status": "running"'));

  // Copy button
  const copyBtn = doc1.querySelector(".av-agent-inspector-copy");
  act(() => copyBtn.click());
  assert.deepEqual(copiedDocs, ["run_01"]);
  assert.equal(copyBtn.dataset.copied, "true");
  assert.equal(copyBtn.textContent, "Copied");

  // Refresh button
  act(() => container.querySelector(".av-agent-inspector-refresh").click());
  assert.equal(refreshed, 1);

  // Switch collection tab
  act(() => tabs[1].click());
  assert.equal(tabs[1].getAttribute("aria-selected"), "true");
  assert.ok(container.querySelector('[data-doc-id="ckpt_a"]'));
  assert.equal(container.querySelector('[data-doc-id="run_01"]'), null);
});

/* -------------------------------------------------------------------------- */
/* 5. AgentPresencePeers                                                      */
/* -------------------------------------------------------------------------- */

test("AgentPresencePeers renders initials, colored borders, You badge, tooltips, and +N overflow", () => {
  const peers = [
    { id: "p1", name: "Alice Chen", color: "#16b9e6", status: "Inspecting mesh", isMe: true },
    { id: "p2", name: "Bob", color: "#8b5cf6", status: "Idle" },
    { id: "p3", name: "Carol Wu", color: "#10b981" },
    { id: "p4", name: "Dan Park", color: "#f59e0b" },
    { id: "p5", name: "Eve Lin", color: "#f43f5e" },
  ];

  const { container } = mount(AgentPresencePeers, {
    peers,
    maxVisible: 3,
  });

  const group = container.querySelector('.av-agent-peers[role="group"]');
  assert.equal(group.getAttribute("aria-label"), "5 active peers");

  const avatars = [...container.querySelectorAll(".av-agent-peer")];
  assert.equal(avatars.length, 3);
  assert.equal(avatars[0].querySelector(".av-agent-peer-initials").textContent, "AC");
  assert.equal(avatars[1].querySelector(".av-agent-peer-initials").textContent, "BO");
  assert.equal(avatars[0].dataset.me, "true");
  assert.equal(avatars[0].querySelector(".av-agent-peer-you").textContent, "You");
  assert.equal(avatars[0].getAttribute("title"), "Alice Chen (You) — Inspecting mesh");
  assert.equal(avatars[0].style.getPropertyValue("--av-agent-peer-color"), "#16b9e6");
  assert.equal(avatars[1].querySelector(".av-agent-peer-you"), null);

  const overflow = container.querySelector(".av-agent-peer-overflow");
  assert.equal(overflow.textContent, "+2");
  assert.equal(overflow.getAttribute("title"), "Dan Park, Eve Lin");
});
