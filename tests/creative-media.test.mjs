import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act } from "react";
import { mount, window } from "./dom.mjs";
import {
  AgentImageEditor,
  AgentModelViewport,
  AgentTextureInspector,
} from "../dist/creative-media.js";

function setRangeValue(rangeEl, value) {
  act(() => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(
      rangeEl,
      String(value),
    );
    rangeEl.dispatchEvent(new window.Event("change", { bubbles: true }));
    rangeEl.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}

function selectValue(selectEl, value) {
  act(() => {
    selectEl.value = value;
    selectEl.dispatchEvent(new window.Event("change", { bubbles: true }));
  });
}

function dispatchPointer(target, type, init = {}) {
  const PointerCtor = window.PointerEvent ?? window.MouseEvent;
  act(() => {
    target.dispatchEvent(
      new PointerCtor(type, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        pointerType: "mouse",
        button: 0,
        ...init,
      }),
    );
  });
}

/* -------------------------------------------------------------------------- */
/* AgentModelViewport                                                         */
/* -------------------------------------------------------------------------- */

test("AgentModelViewport renders default procedural geometry, shading modes, orbit/reset, and callbacks", () => {
  const shadingEvents = [];
  const snapshots = [];
  let sentToDcc = 0;

  const { container } = mount(AgentModelViewport, {
    title: "Mech Pod",
    subtitle: "Lookdev",
    onShadingChange: (mode) => shadingEvents.push(mode),
    onCaptureToChat: (snap) => snapshots.push(snap),
    onSendToDcc: () => {
      sentToDcc += 1;
    },
  });

  const root = container.querySelector(".av-agent-model-viewport");
  assert.equal(root.dataset.shading, "shaded");
  assert.equal(root.dataset.grid, "true");
  assert.equal(root.dataset.turntable, "false");

  const telemetry = container.querySelector(".av-agent-model-telemetry").textContent;
  assert.match(telemetry, /Meshes\s*1/);
  assert.match(telemetry, /Verts\s*24/);
  assert.match(telemetry, /Tris\s*44/);

  act(() => container.querySelector('[data-shading-option="wireframe"]').click());
  act(() => container.querySelector('[data-shading-option="normals"]').click());
  act(() => container.querySelector('[data-shading-option="uv"]').click());
  assert.deepEqual(shadingEvents, ["wireframe", "normals", "uv"]);
  assert.equal(root.dataset.shading, "uv");

  // Toggle grid & turntable
  act(() => container.querySelector('[data-action="grid"]').click());
  act(() => container.querySelector('[data-action="turntable"]').click());
  assert.equal(root.dataset.grid, "false");
  assert.equal(root.dataset.turntable, "true");
  // Turn turntable back off so no RAF lingers
  act(() => container.querySelector('[data-action="turntable"]').click());

  // Orbit drag & wheel zoom & reset
  const canvas = container.querySelector(".av-agent-model-canvas");
  const initialYaw = canvas.dataset.yaw;
  dispatchPointer(canvas, "pointerdown", { clientX: 100, clientY: 100 });
  dispatchPointer(canvas, "pointermove", { clientX: 160, clientY: 125 });
  dispatchPointer(canvas, "pointerup", { clientX: 160, clientY: 125 });
  assert.notEqual(canvas.dataset.yaw, initialYaw);

  act(() => {
    canvas.dispatchEvent(new window.WheelEvent("wheel", { deltaY: -120, bubbles: true, cancelable: true }));
  });
  assert.equal(canvas.dataset.zoom, "1.10");

  act(() => container.querySelector('[data-action="capture"]').click());
  assert.equal(snapshots.length, 1);
  assert.equal(snapshots[0].shadingMode, "uv");
  assert.equal(typeof snapshots[0].yaw, "number");
  assert.equal(typeof snapshots[0].pitch, "number");
  assert.equal(typeof snapshots[0].dataUrl, "string");

  act(() => container.querySelector('[data-action="reset"]').click());
  assert.equal(canvas.dataset.yaw, initialYaw);
  assert.equal(canvas.dataset.zoom, "1.00");

  act(() => container.querySelector('[data-action="send-dcc"]').click());
  assert.equal(sentToDcc, 1);
});

test("AgentModelViewport supports animation transport bar and custom renderStage", () => {
  const events = [];

  const { container } = mount(AgentModelViewport, {
    title: "Rigged Drone",
    renderStage: React.createElement("div", { className: "custom-webgl-stage" }, "Custom Stage"),
    stats: { meshes: 4, vertices: 1280, triangles: 2410, bounds: "1.8×1.2×1.8m", format: "USD" },
    animation: {
      clips: ["Idle", "Hover", "Deploy"],
      activeClip: "Idle",
      frameCount: 120,
      fps: 24,
      currentFrame: 12,
      playing: false,
      speed: 1,
    },
    onTogglePlay: (playing) => events.push(["play", playing]),
    onSelectClip: (clip) => events.push(["clip", clip]),
    onFrameChange: (frame) => events.push(["frame", frame]),
    onSpeedChange: (speed) => events.push(["speed", speed]),
  });

  assert.ok(container.querySelector(".custom-webgl-stage"));
  assert.equal(container.querySelector(".av-agent-model-canvas"), null);
  assert.match(container.querySelector(".av-agent-model-telemetry").textContent, /1280/);
  assert.match(container.querySelector(".av-agent-model-telemetry").textContent, /USD/);

  assert.equal(container.querySelector(".av-agent-transport-readout").textContent, "F012 / 120");

  act(() => container.querySelector('[data-action="play-toggle"]').click());
  selectValue(container.querySelector(".av-agent-transport-select"), "Deploy");
  setRangeValue(container.querySelector(".av-agent-transport-scrubber"), 48);
  act(() => container.querySelector('[data-action="speed"]').click());

  assert.deepEqual(events, [
    ["play", true],
    ["clip", "Deploy"],
    ["frame", 48],
    ["speed", 2],
  ]);
});

/* -------------------------------------------------------------------------- */
/* AgentTextureInspector                                                      */
/* -------------------------------------------------------------------------- */

test("AgentTextureInspector switches slots, channels, tiling, UV grid, exposure, and fires callbacks", () => {
  const events = [];
  const maps = [
    {
      id: "m-base",
      slot: "baseColor",
      label: "Chassis_BaseColor.exr",
      src: "https://cdn.example.com/tex/base.png",
      width: 2048,
      height: 2048,
      colorSpace: "ACEScg",
      bitDepth: "16-bit EXR",
      texelDensity: "10.24 px/cm",
    },
    {
      id: "m-norm",
      slot: "normal",
      label: "Chassis_Normal.exr",
      src: "data:image/png;base64,iVBORw0KGgo=",
      width: 2048,
      height: 2048,
      colorSpace: "Raw",
      bitDepth: "16-bit EXR",
    },
    {
      id: "m-rough",
      slot: "roughness",
      label: "Chassis_Roughness.png",
      src: "https://cdn.example.com/tex/rough.png",
      width: 1024,
      height: 1024,
      colorSpace: "Raw",
      bitDepth: "8-bit PNG",
    },
  ];

  const { container } = mount(AgentTextureInspector, {
    materialName: "M_MechChassis",
    maps,
    onSelectMap: (map) => events.push(["select", map.id]),
    onBindInDcc: (map) => events.push(["bind", map.id]),
    onCaptureToChat: (map) => events.push(["capture", map.id]),
  });

  const root = container.querySelector(".av-agent-texture-inspector");
  assert.equal(root.dataset.channel, "rgba");
  assert.equal(root.dataset.tiling, "1");
  assert.equal(root.dataset.uvGrid, "false");
  assert.equal(container.querySelector('[data-slot="ao"]').disabled, true);
  assert.match(container.querySelector(".av-agent-texture-telemetry").textContent, /2048×2048/);
  assert.match(container.querySelector(".av-agent-texture-telemetry").textContent, /ACEScg/);
  assert.match(container.querySelector(".av-agent-texture-telemetry").textContent, /10\.24 px\/cm/);

  // Switch to Normal slot
  act(() => container.querySelector('[data-slot="normal"]').click());
  assert.equal(container.querySelector(".av-agent-texture-map-name").textContent, "Chassis_Normal.exr");

  // Channel isolation
  act(() => container.querySelector('[data-channel-option="r"]').click());
  assert.equal(root.dataset.channel, "r");
  act(() => container.querySelector('[data-channel-option="a"]').click());
  assert.equal(root.dataset.channel, "a");

  // Seamless tiling 2x & 4x
  act(() => container.querySelector('[data-tiling-option="2"]').click());
  assert.equal(root.dataset.tiling, "2");
  assert.ok(container.querySelector(".av-agent-texture-tiled"));

  // UV Grid toggle & Exposure EV
  act(() => container.querySelector('[data-action="uv-grid"]').click());
  assert.equal(root.dataset.uvGrid, "true");
  assert.ok(container.querySelector(".av-agent-texture-uv-overlay"));

  setRangeValue(container.querySelector('.av-agent-texture-exposure input[type="range"]'), 1.5);
  assert.equal(container.querySelector(".av-agent-texture-exposure-val").textContent, "+1.5");

  act(() => container.querySelector('[data-action="capture"]').click());
  act(() => container.querySelector('[data-action="bind-dcc"]').click());

  assert.deepEqual(events, [
    ["select", "m-norm"],
    ["capture", "m-norm"],
    ["bind", "m-norm"],
  ]);
});

test("AgentTextureInspector blocks unsafe texture URLs", () => {
  for (const unsafeSrc of ["javascript:alert(1)", "vbscript:msgbox(1)", "data:text/html,<script>1</script>"]) {
    const { container } = mount(AgentTextureInspector, {
      materialName: "M_Unsafe",
      maps: [
        {
          id: "bad",
          slot: "baseColor",
          label: "BadMap",
          src: unsafeSrc,
          width: 512,
          height: 512,
        },
      ],
    });
    assert.equal(container.querySelector(".av-agent-texture-img"), null);
    assert.equal(container.querySelector(".av-agent-texture-tiled"), null);
    assert.match(container.querySelector('[role="alert"]').textContent, /Blocked unsafe texture URL/);
  }
});

/* -------------------------------------------------------------------------- */
/* AgentImageEditor                                                           */
/* -------------------------------------------------------------------------- */

test("AgentImageEditor supports drawing strokes, mask detection, undo/redo/clear, compare, and export", () => {
  const strokeHistory = [];
  const exported = [];
  const sentToDcc = [];

  const { container } = mount(AgentImageEditor, {
    src: "https://cdn.example.com/renders/pass01.png",
    title: "Inpaint Review",
    onChangeStrokes: (strokes) => strokeHistory.push(strokes.length),
    onExport: (payload) => exported.push(payload),
    onSendToDcc: (payload) => sentToDcc.push(payload),
  });

  const root = container.querySelector(".av-agent-image-editor");
  const canvas = container.querySelector(".av-agent-editor-canvas");
  assert.equal(root.dataset.tool, "brush");
  assert.equal(container.querySelector('[data-action="undo"]').disabled, true);
  assert.equal(container.querySelector('[data-action="clear"]').disabled, true);

  // Draw a brush stroke
  dispatchPointer(canvas, "pointerdown", { clientX: 20, clientY: 20 });
  dispatchPointer(canvas, "pointermove", { clientX: 80, clientY: 50 });
  dispatchPointer(canvas, "pointerup", { clientX: 80, clientY: 50 });
  assert.equal(canvas.dataset.strokeCount, "1");
  assert.equal(container.querySelector('[data-action="undo"]').disabled, false);

  // Switch to Mask tool, pick swatch, change size, draw mask stroke
  act(() => container.querySelector('[data-tool-option="mask"]').click());
  act(() => container.querySelector('[data-color="#3b82f6"]').click());
  setRangeValue(container.querySelector('.av-agent-editor-size input[type="range"]'), 18);

  dispatchPointer(canvas, "pointerdown", { clientX: 100, clientY: 80 });
  dispatchPointer(canvas, "pointermove", { clientX: 150, clientY: 120 });
  dispatchPointer(canvas, "pointerup", { clientX: 150, clientY: 120 });
  assert.equal(canvas.dataset.strokeCount, "2");

  // Undo, Redo, Zoom, Show Original
  act(() => container.querySelector('[data-action="undo"]').click());
  assert.equal(canvas.dataset.strokeCount, "1");
  assert.equal(container.querySelector('[data-action="redo"]').disabled, false);

  act(() => container.querySelector('[data-action="redo"]').click());
  assert.equal(canvas.dataset.strokeCount, "2");

  act(() => container.querySelector('[data-zoom-option="150"]').click());
  assert.equal(root.dataset.zoom, "150");

  act(() => container.querySelector('[data-action="compare-original"]').click());
  assert.equal(root.dataset.comparing, "true");
  assert.equal(canvas.hidden, true);
  act(() => container.querySelector('[data-action="compare-original"]').click());
  assert.equal(canvas.hidden, false);

  // Export & Send to DCC before clear
  act(() => container.querySelector('[data-action="export"]').click());
  act(() => container.querySelector('[data-action="send-dcc"]').click());
  assert.equal(exported.length, 1);
  assert.equal(exported[0].strokeCount, 2);
  assert.equal(exported[0].hasMask, true);
  assert.equal(sentToDcc.length, 1);
  assert.equal(sentToDcc[0].hasMask, true);

  // Clear and undo Clear
  act(() => container.querySelector('[data-action="clear"]').click());
  assert.equal(canvas.dataset.strokeCount, "0");
  act(() => container.querySelector('[data-action="undo"]').click());
  assert.equal(canvas.dataset.strokeCount, "2");

  assert.deepEqual(strokeHistory, [1, 2, 1, 2, 0, 2]);
});

test("AgentImageEditor blocks unsafe image URLs", () => {
  const { container } = mount(AgentImageEditor, {
    src: "javascript:alert(1)",
  });
  assert.equal(container.querySelector(".av-agent-editor-img"), null);
  assert.equal(container.querySelector(".av-agent-editor-canvas"), null);
  assert.match(container.querySelector('[role="alert"]').textContent, /Blocked unsafe image URL/);
  assert.equal(container.querySelector('[data-action="export"]').disabled, true);
  assert.equal(container.querySelector('[data-action="send-dcc"]').disabled, true);
});
