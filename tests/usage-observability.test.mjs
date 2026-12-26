import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { mount } from "./dom.mjs";
import { AgentSparkline, AgentUsageBars, AgentUsageRing } from "../dist/usage-meter.js";
import {
  AgentHeatmapCalendar,
  AgentStatPanel,
  AgentUsageBreakdown,
  buildCalendarWeeks,
  resolveHeatmapCalloutPosition,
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

test("heatmap aligns real UTC calendar weeks and deduplicates month headers", () => {
  // 2026-12-01 is Tuesday -> Mon=0, Tue=1, so slot 0 must be null padding when weekStartsOn="mon"
  const days = Array.from({ length: 40 }, (_, idx) => {
    const d = new Date(Date.UTC(2026, 11, 1 + idx));
    return { date: d.toISOString().slice(0, 10), value: (idx + 1) * 500, sessions: 1 };
  });
  const mon = buildCalendarWeeks(days, 20, "mon");
  assert.equal(mon.weeks[0][0], null, "Monday slot before Dec 1 (Tue) should be padded null");
  assert.equal(mon.weeks[0][1]?.date, "2026-12-01");
  assert.equal(mon.weeks[0][6]?.date, "2026-12-06", "Sunday closes row 6");
  assert.ok(mon.months.some((m) => m.label === "Dec"));
  assert.ok(mon.months.some((m) => m.label === "Jan"));

  const sun = buildCalendarWeeks(days, 20, "sun");
  assert.equal(sun.weeks[0][0], null);
  assert.equal(sun.weeks[0][1], null);
  assert.equal(sun.weeks[0][2]?.date, "2026-12-01", "Tuesday is row index 2 when week starts on Sunday");
});

test("heatmap callout flips vertically and clamps horizontally on all four corners", () => {
  const topLeft = resolveHeatmapCalloutPosition(0, 0, 20);
  assert.equal(topLeft.placement, "bottom", "top rows must flip callout below cell");
  assert.equal(topLeft.align, "start", "left columns must clamp callout to start");

  const topRight = resolveHeatmapCalloutPosition(19, 1, 20);
  assert.equal(topRight.placement, "bottom");
  assert.equal(topRight.align, "end", "right columns must clamp callout to end");

  const bottomLeft = resolveHeatmapCalloutPosition(1, 6, 20);
  assert.equal(bottomLeft.placement, "top", "lower rows open callout above cell");
  assert.equal(bottomLeft.align, "start");

  const bottomRight = resolveHeatmapCalloutPosition(18, 5, 20);
  assert.equal(bottomRight.placement, "top");
  assert.equal(bottomRight.align, "end");

  const center = resolveHeatmapCalloutPosition(10, 4, 20);
  assert.equal(center.placement, "top");
  assert.equal(center.align, "center");
});

test("stat panel wash, heatmap floating callout/clear, and breakdown filtering work together", () => {
  const panel = mount(AgentStatPanel, {
    title: "Usage",
    pending: true,
    children: React.createElement("p", null, "Retained data"),
  });
  assert.equal(panel.container.querySelector("section").dataset.pending, "true");
  assert.ok(panel.container.querySelector(".av-agent-stat-panel-wash"));
  assert.match(panel.container.textContent, /Retained data/);

  const picked = [];
  const days = Array.from({ length: 28 }, (_, idx) => ({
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
  assert.equal(heat.container.querySelectorAll('[role="gridcell"]').length, 28);
  assert.ok(heat.container.querySelector(".av-agent-heatmap-weekdays"), "weekday axis rendered");
  assert.ok(heat.container.querySelector(".av-agent-heatmap-months"), "month labels rendered");
  assert.ok(heat.container.querySelector(".av-agent-heatmap-popover"), "selected day opens floating callout");
  assert.ok(heat.container.querySelector(".av-agent-heatmap-legend"), "legend stays visible even when selected");
  act(() => heat.container.querySelector(".av-agent-heatmap-clear").click());
  assert.deepEqual(picked, [null]);
  act(() => heat.container.querySelector('[data-date="2026-12-10"]').click());
  assert.deepEqual(picked, [null, null]);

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
