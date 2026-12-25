import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { mount } from "./dom.mjs";
import { AgentSparkline, AgentUsageBars, AgentUsageRing } from "../dist/usage-meter.js";
import {
  AgentHeatmapCalendar,
  AgentStatPanel,
  AgentUsageBreakdown,
} from "../dist/observability.js";

test("usage ring renders concentric and segmented variants with dimming", () => {
  const items = [
    { id: "a", label: "Model A", percent: 72, color: "#7cb4ff" },
    { id: "b", label: "Model B", percent: 45, color: "#4ade80" },
  ];
  const { container, render } = mount(AgentUsageRing, { items, variant: "concentric", highlightId: "a" });
  assert.equal(container.querySelector(".av-agent-usage-ring").dataset.variant, "concentric");
  assert.equal(container.querySelector('[data-ring-id="b"]').style.opacity, "0.28");
  render({ items, variant: "segmented" });
  assert.equal(container.querySelector(".av-agent-usage-ring").dataset.variant, "segmented");
  assert.equal(container.querySelectorAll("g[data-ring-id]").length, 2);
});

test("usage bars toggle mode and sparkline supports bars and line", () => {
  let toggles = 0;
  const items = [{ id: "q1", label: "Session", remainingPercent: 64, rateLabel: "18K/h", ratePercent: 40, color: "#7cb4ff" }];
  const bars = mount(AgentUsageBars, { items, mode: "remaining", onToggleMode: () => { toggles++; } });
  assert.match(bars.container.textContent, /64%/);
  act(() => bars.container.querySelector("button").click());
  assert.equal(toggles, 1);
  bars.render({ items, mode: "rate", onToggleMode: () => { toggles++; } });
  assert.match(bars.container.textContent, /18K\/h/);

  const spark = mount(AgentSparkline, { points: [2, 8, 5, 11], variant: "bars" });
  assert.equal(spark.container.querySelectorAll("rect").length, 4);
  spark.render({ points: [2, 8, 5, 11], variant: "line", highlightIndex: 2 });
  assert.ok(spark.container.querySelector("polyline"));
  assert.ok(spark.container.querySelector("circle"));
});

test("stat panel wash, heatmap selection, and breakdown filtering work together", () => {
  const panel = mount(AgentStatPanel, {
    title: "Usage",
    pending: true,
    children: React.createElement("p", null, "Retained data"),
  });
  assert.equal(panel.container.querySelector("section").dataset.pending, "true");
  assert.ok(panel.container.querySelector(".av-agent-stat-panel-wash"));
  assert.match(panel.container.textContent, /Retained data/);

  const picked = [];
  const days = Array.from({ length: 14 }, (_, idx) => ({
    date: `2026-12-${String(idx + 1).padStart(2, "0")}`,
    value: idx * 1000,
    sessions: idx,
    costUsd: idx * 0.2,
  }));
  const heat = mount(AgentHeatmapCalendar, {
    days,
    selectedDate: "2026-12-10",
    onSelectDate: (date) => picked.push(date),
  });
  assert.equal(heat.container.querySelectorAll('[role="gridcell"]').length, 14);
  act(() => heat.container.querySelector('[data-date="2026-12-10"]').click());
  assert.deepEqual(picked, [null]);

  const breakdownPicked = [];
  const bd = mount(AgentUsageBreakdown, {
    items: [
      { id: "maya", label: "Maya", value: 750, color: "#7cb4ff" },
      { id: "blender", label: "Blender", value: 250, color: "#4ade80" },
    ],
    onSelect: (id) => breakdownPicked.push(id),
  });
  assert.match(bd.container.textContent, /75%/);
  act(() => bd.container.querySelector("button").click());
  assert.deepEqual(breakdownPicked, ["maya"]);
});
