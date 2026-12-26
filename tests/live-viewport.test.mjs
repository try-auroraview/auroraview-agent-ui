import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { mount } from "./dom.mjs";
import {
  AGENT_MONITOR_WALL_PRESETS,
  AGENT_VIEWPORT_MAX_ZOOM,
  AGENT_VIEWPORT_MIN_ZOOM,
  AgentLiveViewportWall,
  AgentRemoteDisplayControl,
  clientPointToImageNormalized,
  computeRenderedImageRect,
  computeWheelZoom,
  normalizeRegion,
  resolveMonitorGridLayout,
} from "../dist/live-viewport.js";
import {
  AgentBrowserAuthPopover,
  AgentBrowserDownloadsPopover,
  AgentBrowserPickerToggle,
  AgentBrowserViewportToggle,
} from "../dist/browser-extras.js";

function assertZeroHoleCoverage(layout, label) {
  const occupied = new Set();
  for (const cell of layout.cells) {
    assert.ok(cell.colStart >= 1 && cell.colStart + cell.colSpan - 1 <= layout.cols, `${label} col bounds`);
    assert.ok(cell.rowStart >= 1 && cell.rowStart + cell.rowSpan - 1 <= layout.rows, `${label} row bounds`);
    for (let r = cell.rowStart; r < cell.rowStart + cell.rowSpan; r++) {
      for (let c = cell.colStart; c < cell.colStart + cell.colSpan; c++) {
        const key = `${r}:${c}`;
        assert.ok(!occupied.has(key), `${label} overlapping cell at ${key}`);
        occupied.add(key);
      }
    }
  }
  assert.equal(occupied.size, layout.cols * layout.rows, `${label} must fill 100% of grid cells with zero holes`);
}

test("monitor wall resolves auto and 1/2/4/5/6/7/8/16/24 screen presets cleanly with zero holes", () => {
  assert.deepEqual(
    AGENT_MONITOR_WALL_PRESETS.map((p) => p.preset),
    ["auto", 1, 2, 4, 5, 6, 7, 8, 16, 24],
  );

  for (const preset of [1, 2, 4, 5, 6, 7, 8, 16, 24]) {
    const landscape = resolveMonitorGridLayout(preset, preset, 1280, 720);
    assert.equal(landscape.slotCount, preset, `landscape slotCount for ${preset}`);
    assert.equal(landscape.cells.length, preset);
    assertZeroHoleCoverage(landscape, `landscape-${preset}`);

    const portrait = resolveMonitorGridLayout(preset, preset, 540, 960);
    assert.equal(portrait.slotCount, preset, `portrait slotCount for ${preset}`);
    assert.equal(portrait.cells.length, preset);
    assertZeroHoleCoverage(portrait, `portrait-${preset}`);
  }

  // Asymmetric hero-focus splits: 5 (1+4) and 7 (1+6)
  const five = resolveMonitorGridLayout(5, 5, 1280, 720);
  assert.equal(five.cells[0].hero, true);
  assert.equal(five.cells[0].rowSpan, 2);

  const seven = resolveMonitorGridLayout(7, 7, 1280, 720);
  assert.equal(seven.cells[0].hero, true);
  assert.equal(seven.cells[0].colSpan, 2);

  // Auto maps active counts including 5, 6, 7 cleanly
  assert.equal(resolveMonitorGridLayout("auto", 5, 1280, 720).slotCount, 5);
  assert.equal(resolveMonitorGridLayout("auto", 6, 1280, 720).slotCount, 6);
  assert.equal(resolveMonitorGridLayout("auto", 7, 1280, 720).slotCount, 7);
  assert.equal(resolveMonitorGridLayout("auto", 20, 1280, 720).slotCount, 24);
});

test("viewport geometry handles contain letterboxing, normalized snip coords, and zoom clamping", () => {
  const rect = computeRenderedImageRect({ left: 0, top: 0, width: 1000, height: 500 }, 1000, 1000);
  assert.deepEqual(rect, { left: 250, top: 0, width: 500, height: 500 });

  const pt = clientPointToImageNormalized(500, 250, { left: 250, top: 0, width: 500, height: 500 });
  assert.deepEqual(pt, { nx: 0.5, ny: 0.5 });

  assert.deepEqual(normalizeRegion({ x1: 0.8, y1: 0.6, x2: 0.2, y2: 0.1 }), {
    x1: 0.2, y1: 0.1, x2: 0.8, y2: 0.6,
  });

  assert.ok(computeWheelZoom(1, -120) > 1);
  assert.ok(computeWheelZoom(1, 120) < 1);
  assert.equal(computeWheelZoom(AGENT_VIEWPORT_MIN_ZOOM, 500), AGENT_VIEWPORT_MIN_ZOOM);
  assert.equal(computeWheelZoom(AGENT_VIEWPORT_MAX_ZOOM, -500), AGENT_VIEWPORT_MAX_ZOOM);
});

test("AgentLiveViewportWall switches 4 -> 5 -> 7 -> 24 screens and virtual remote display", () => {
  const channels = [
    { id: "ch-maya", dccApp: "maya", label: "Maya · shot_140", source: "remote", online: true, scene: "shot_140.ma" },
    { id: "ch-blender", dccApp: "blender", label: "Blender · lookdev", source: "remote", online: true },
    { id: "ch-houdini", dccApp: "houdini", label: "Houdini · pyro", source: "remote", online: true, headless: true, pid: 4120, parentPid: 4001 },
    { id: "ch-unreal", dccApp: "unreal", label: "Unreal · stage", source: "remote", online: true },
    { id: "ch-bp", dccApp: "body-paint", label: "BodyPaint · hero", source: "remote", online: true },
  ];
  const captured = [];
  const commands = [];
  const remoteNode = React.createElement(AgentRemoteDisplayControl, {
    display: {
      application: "Autodesk Maya",
      display: "Remote X11 :99",
      runtime: "Virtual Display",
      pid: 9012,
      instanceId: "inst-8f2a99c1",
      owner: "agent",
      stage: "Lookdev pass 3/4",
      progress: 75,
      recording: true,
      availableCommands: ["pause", "take", "resume", "perspective"],
    },
    onCommand: (cmd) => commands.push(cmd),
  });

  const wall = mount(AgentLiveViewportWall, {
    channels,
    onCaptureWall: (vis, preset) => captured.push({ count: vis.length, preset }),
    virtualDisplay: remoteNode,
  });

  assert.equal(wall.container.querySelectorAll(".av-agent-vp-tile").length, 4);

  act(() => wall.container.querySelector('[data-preset="5"]').click());
  assert.equal(wall.container.querySelectorAll(".av-agent-vp-tile").length, 5);
  assert.equal(wall.container.querySelector('[data-slot="0"]').dataset.hero, "true");

  act(() => wall.container.querySelector('[data-preset="7"]').click());
  assert.equal(wall.container.querySelectorAll(".av-agent-vp-tile").length, 7);

  act(() => wall.container.querySelector('[data-preset="24"]').click());
  assert.equal(wall.container.querySelectorAll(".av-agent-vp-tile").length, 24);
  act(() => [...wall.container.querySelectorAll("button")].find((b) => b.textContent.includes("Wall")).click());
  assert.deepEqual(captured, [{ count: 5, preset: 24 }]);

  // Switch to Virtual remote display control and issue takeover command
  act(() => [...wall.container.querySelectorAll(".av-agent-vp-seg")].find((b) => b.textContent === "Virtual").click());
  assert.ok(wall.container.querySelector(".av-agent-remote-display"));
  act(() => [...wall.container.querySelectorAll("button")].find((b) => b.textContent === "Take control").click());
  assert.deepEqual(commands, ["take"]);
});

test("browser extras expose picker, auth profile popover, downloads popover, and split viewport toggle", () => {
  let pickerOn = false;
  const picker = mount(AgentBrowserPickerToggle, { active: false, onToggle: () => { pickerOn = !pickerOn; } });
  act(() => picker.container.querySelector("button").click());
  assert.equal(pickerOn, true);

  let launched = 0;
  const auth = mount(AgentBrowserAuthPopover, {
    status: { signedIn: true, profilePath: "profile/studio-default", cdpPort: 9222, cdpConnected: true },
    onLaunchSharedBrowser: () => { launched++; },
  });
  act(() => auth.container.querySelector("button").click());
  assert.ok(auth.container.querySelector('[role="dialog"]'));
  assert.match(auth.container.textContent, /Shared CDP :9222/);
  act(() => [...auth.container.querySelectorAll("button")].find((b) => b.textContent === "Open shared browser").click());
  assert.equal(launched, 1);

  const opened = [];
  const downloads = mount(AgentBrowserDownloadsPopover, {
    downloads: [{ id: "dl-1", fileName: "shot_140.exr", state: "completed", bytesLabel: "14.2 MB" }],
    onOpenFile: (id) => opened.push(id),
  });
  act(() => downloads.container.querySelector("button").click());
  assert.match(downloads.container.textContent, /shot_140\.exr/);
  act(() => [...downloads.container.querySelectorAll("button")].find((b) => b.textContent === "Open").click());
  assert.deepEqual(opened, ["dl-1"]);

  let attached = false;
  const vp = mount(AgentBrowserViewportToggle, { attached: false, onToggle: () => { attached = !attached; } });
  act(() => vp.container.querySelector("button").click());
  assert.equal(attached, true);
});
