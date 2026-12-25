import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { mount, window } from "./dom.mjs";
import { AgentHudAlertBanner, AgentHudDock, AgentHudHeldQueue } from "../dist/hud.js";
import { AgentMovingRow, AgentStruckText, LeavingListController } from "../dist/moving-row.js";
import { AgentSessionTimeline } from "../dist/session-timeline.js";
import { AgentCompanionMark } from "../dist/companion.js";
import { AgentSpotlightGuide } from "../dist/spotlight-guide.js";

test("HUD dock reports bounds, toggles panel, cycles edge, and renders alert/queue", () => {
  const modes = [];
  const edges = [];
  const bounds = [];
  let jumped = 0;

  const dock = mount(AgentHudDock, {
    edge: "top",
    mode: "strip",
    glowTone: "warning",
    breathing: true,
    onModeChange: (m) => modes.push(m),
    onEdgeChange: (e) => edges.push(e),
    onBoundsChange: (rect) => bounds.push(rect),
    strip: React.createElement("span", null, "2 active"),
    panel: React.createElement(
      React.Fragment,
      null,
      React.createElement(AgentHudAlertBanner, {
        title: "Approval ready",
        primaryAction: { label: "Return", onClick: () => { jumped++; } },
      }),
      React.createElement(AgentHudHeldQueue, {
        items: [{ id: "h1", label: "Camera change" }],
        getKey: (item) => item.id,
        renderItem: (item) => item.label,
      }),
    ),
  });
  assert.ok(bounds.length >= 1);
  assert.equal(dock.container.querySelector(".av-agent-hud").dataset.breathing, "true");
  act(() => dock.container.querySelector(".av-agent-hud-toggle").click());
  assert.deepEqual(modes, ["expanded"]);

  dock.render({
    edge: "top",
    mode: "expanded",
    onModeChange: (m) => modes.push(m),
    onEdgeChange: (e) => edges.push(e),
    strip: React.createElement("span", null, "2 active"),
    panel: React.createElement(
      React.Fragment,
      null,
      React.createElement(AgentHudAlertBanner, {
        title: "Approval ready",
        primaryAction: { label: "Return", onClick: () => { jumped++; } },
      }),
      React.createElement(AgentHudHeldQueue, {
        items: [{ id: "h1", label: "Camera change" }],
        getKey: (item) => item.id,
        renderItem: (item) => item.label,
      }),
    ),
  });
  act(() => dock.container.querySelector(".av-agent-hud-alert button[data-primary='true']").click());
  assert.equal(jumped, 1);
  act(() => dock.container.querySelector(".av-agent-hud-queue-toggle").click());
  assert.match(dock.container.textContent, /Camera change/);
  act(() => dock.container.querySelector(".av-agent-hud-edge-btn").click());
  assert.deepEqual(edges, ["left"]);
});

test("leaving list controller handles immediate reduced-motion exit and entry markers", () => {
  const controller = new LeavingListController((item) => item.id);
  const items = [{ id: "a", title: "A" }, { id: "b", title: "B" }];
  let done = 0;
  controller.leave(items[0], items, () => { done++; }, { reducedMotion: true });
  assert.equal(done, 1);
  controller.expect("c");
  assert.equal(controller.comes("c"), true);
  controller.came("c");
  assert.equal(controller.comes("c"), false);
  controller.dispose();

  const row = mount(AgentMovingRow, {
    motion: { phase: "strike", struck: true },
    children: React.createElement(AgentStruckText, {
      motion: { phase: "strike", struck: true },
      children: "Archived session",
    }),
  });
  assert.equal(row.container.querySelector(".av-agent-moving-row").dataset.motion, "strike");
  assert.equal(row.container.querySelector(".av-agent-struck-text").dataset.struck, "strike");
});

test("session timeline folds extra branches and emits selection callbacks", () => {
  const picked = [];
  const { container } = mount(AgentSessionTimeline, {
    turns: [{
      id: "t1",
      title: "Review shot 140",
      status: "completed",
      compacted: true,
      tokens: 18_400,
      durationMs: 4200,
      branches: [
        { id: "b1", label: "Read scene", target: "Maya", status: "completed", durationMs: 800 },
        { id: "b2", label: "Check budget", target: "CLI", status: "completed", durationMs: 600 },
        { id: "b3", label: "Verify shader", target: "Blender", status: "running" },
        { id: "b4", label: "Publish notes", target: "Desktop", status: "waiting" },
      ],
    }],
    maxVisibleBranches: 2,
    onSelectTurn: (id) => picked.push(`turn:${id}`),
    onSelectBranch: (t, b) => picked.push(`branch:${t}:${b}`),
  });
  assert.match(container.textContent, /Compacted/);
  assert.equal(container.querySelectorAll(".av-agent-timeline-branch").length, 2);
  act(() => container.querySelector(".av-agent-timeline-more").click());
  assert.equal(container.querySelectorAll(".av-agent-timeline-branch").length, 4);
  act(() => container.querySelector(".av-agent-timeline-head").click());
  act(() => container.querySelector(".av-agent-timeline-branch").click());
  assert.deepEqual(picked, ["turn:t1", "branch:t1:b1"]);
});

test("companion mark assigns fps buckets and pauses when inactive or idle", () => {
  const { container, render } = mount(AgentCompanionMark, { state: "working", active: true });
  assert.equal(container.querySelector(".av-agent-companion").dataset.fps, "24");
  assert.equal(container.querySelector(".av-agent-companion").dataset.animated, "true");
  render({ state: "waiting", active: true });
  assert.equal(container.querySelector(".av-agent-companion").dataset.fps, "12");
  render({ state: "resting", active: true });
  assert.equal(container.querySelector(".av-agent-companion").dataset.fps, "6");
  render({ state: "working", active: false });
  assert.equal(container.querySelector(".av-agent-companion").dataset.fps, "0");
  assert.equal(container.querySelector(".av-agent-companion").dataset.animated, "false");
});

test("spotlight guide advances steps and dismisses on Escape", () => {
  const target = document.createElement("div");
  target.setAttribute("data-guide", "sample-target");
  document.body.append(target);
  const steps = [
    { id: "s1", anchor: "sample-target", title: "Step one", body: "Inspect target." },
    { id: "s2", anchor: "sample-target", title: "Step two", body: "Done." },
  ];
  const changes = [];
  const { container } = mount(AgentSpotlightGuide, {
    steps,
    activeIndex: 0,
    onStepChange: (next) => changes.push(next),
  });
  assert.match(container.textContent, /Step one/);
  act(() => container.querySelector('[data-primary="true"]').click());
  assert.deepEqual(changes, [1]);
  act(() => {
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  assert.deepEqual(changes, [1, null]);
});

test("HUD dock deduplicates unchanged bounds with inline callbacks in a stateful parent", () => {
  let reports = 0;
  function Host() {
    const [, setTick] = React.useState(0);
    const [, setBounds] = React.useState(null);
    return React.createElement(
      React.Fragment,
      null,
      React.createElement("button", { type: "button", className: "rerender", onClick: () => setTick((n) => n + 1) }, "tick"),
      React.createElement(AgentHudDock, {
        mode: "strip",
        strip: React.createElement("span", null, "idle"),
        onBoundsChange: (rect) => {
          reports++;
          setBounds(rect);
        },
      }),
    );
  }
  const { container } = mount(Host, {});
  assert.equal(reports, 1);
  act(() => container.querySelector(".rerender").click());
  act(() => container.querySelector(".rerender").click());
  assert.equal(reports, 1);
});

test("moving row invokes inline onCame only once across parent rerenders", () => {
  let came = 0;
  function Host() {
    const [, setTick] = React.useState(0);
    return React.createElement(
      React.Fragment,
      null,
      React.createElement("button", { type: "button", className: "rerender", onClick: () => setTick((n) => n + 1) }, "tick"),
      React.createElement(AgentMovingRow, {
        comes: true,
        onCame: () => { came++; },
        children: React.createElement("span", null, "new row"),
      }),
    );
  }
  const { container } = mount(Host, {});
  assert.equal(came, 1);
  act(() => container.querySelector(".rerender").click());
  assert.equal(came, 1);
});

test("spotlight guide escapes special characters in anchor selectors", () => {
  const anchorName = 'panel"with\\quote';
  const target = document.createElement("div");
  target.setAttribute("data-guide", anchorName);
  document.body.append(target);
  const { container } = mount(AgentSpotlightGuide, {
    steps: [{ id: "s1", anchor: anchorName, title: "Escaped step", body: "Safe selector." }],
    activeIndex: 0,
    onStepChange() {},
  });
  assert.match(container.textContent, /Escaped step/);
});
