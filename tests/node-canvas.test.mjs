import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { mount, window } from "./dom.mjs";
import { AgentNodeCanvas } from "../dist/node-canvas.js";

function pressKey(target, key, opts = {}) {
  act(() => {
    target.dispatchEvent(
      new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts }),
    );
  });
}

function pointerEvent(target, type, coords = {}) {
  act(() => {
    target.dispatchEvent(
      new window.PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX: coords.x ?? 0,
        clientY: coords.y ?? 0,
      }),
    );
  });
}

const SAMPLE_NODES = [
  {
    id: "n-agent",
    title: "Lookdev Agent",
    subtitle: "Planner",
    kind: "agent",
    x: 64,
    y: 80,
    width: 220,
    status: "running",
    badge: "AI",
    preview: React.createElement("div", { className: "custom-preview" }, "Analyzing shader tree"),
    outputs: [
      { id: "out-scene", label: "Scene", dataType: "scene" },
      { id: "out-json", label: "Params", dataType: "json" },
    ],
  },
  {
    id: "n-dcc",
    title: "Maya Viewport",
    subtitle: "Maya 2025",
    kind: "dcc",
    x: 400,
    y: 128,
    width: 240,
    status: "completed",
    badge: "USD",
    inputs: [
      { id: "in-scene", label: "Stage", dataType: "scene" },
      { id: "in-tex", label: "Texture", dataType: "texture" },
    ],
    outputs: [{ id: "out-img", label: "Render", dataType: "image" }],
  },
  {
    id: "n-media",
    title: "Output Plate",
    kind: "media",
    x: 720,
    y: 128,
    status: "error",
    inputs: [{ id: "in-img", label: "Image", dataType: "image" }],
  },
];

const SAMPLE_EDGES = [
  {
    id: "e-1",
    fromNodeId: "n-agent",
    fromPortId: "out-scene",
    toNodeId: "n-dcc",
    toPortId: "in-scene",
    label: "USD Stage",
    active: true,
    animated: true,
  },
];

test("AgentNodeCanvas renders nodes, kinds, statuses, custom preview, and SVG cubic Bezier edges", () => {
  const { container } = mount(AgentNodeCanvas, {
    nodes: SAMPLE_NODES,
    edges: SAMPLE_EDGES,
    selectedNodeId: "n-agent",
  });

  const nodes = [...container.querySelectorAll(".av-agent-canvas-node")];
  assert.equal(nodes.length, 3);
  assert.equal(nodes[0].getAttribute("data-kind"), "agent");
  assert.equal(nodes[0].getAttribute("data-status"), "running");
  assert.equal(nodes[0].getAttribute("data-selected"), "true");
  assert.equal(nodes[0].getAttribute("aria-selected"), "true");
  assert.equal(nodes[1].getAttribute("data-status"), "completed");
  assert.equal(nodes[2].getAttribute("data-status"), "error");
  assert.equal(container.querySelector(".custom-preview")?.textContent, "Analyzing shader tree");
  assert.match(nodes[0].textContent, /Lookdev Agent/);
  assert.match(nodes[0].textContent, /Planner/);
  assert.match(nodes[0].textContent, /AI/);

  const edgeGroup = container.querySelector('.av-agent-canvas-edge[data-edge-id="e-1"]');
  assert.ok(edgeGroup);
  assert.equal(edgeGroup.getAttribute("data-active"), "true");
  assert.equal(edgeGroup.getAttribute("data-animated"), "true");

  const path = edgeGroup.querySelector(".av-agent-canvas-edge-path");
  assert.ok(path);
  const d = path.getAttribute("d") ?? "";
  assert.match(d, /^M \d+(?:\.\d+)? \d+(?:\.\d+)? C /);
  assert.equal(edgeGroup.querySelector(".av-agent-canvas-edge-label")?.textContent, "USD Stage");
});

test("AgentNodeCanvas handles node selection and clearing selection on empty canvas click", () => {
  const selections = [];
  const { container } = mount(AgentNodeCanvas, {
    nodes: SAMPLE_NODES,
    edges: SAMPLE_EDGES,
    onSelectNode: (id) => selections.push(id),
  });

  const dccNode = container.querySelector('[data-node-id="n-dcc"]');
  act(() => dccNode.click());
  assert.equal(dccNode.getAttribute("data-selected"), "true");

  const viewport = container.querySelector(".av-agent-canvas-viewport");
  pointerEvent(viewport, "pointerdown", { x: 20, y: 20 });
  pointerEvent(window, "pointerup", { x: 20, y: 20 });

  assert.deepEqual(selections, ["n-dcc", null]);
  assert.equal(dccNode.getAttribute("data-selected"), "false");
});

test("AgentNodeCanvas supports keyboard arrow nudge with Shift 4x multiplier and fires onMoveNode", () => {
  const moved = [];
  const { container } = mount(AgentNodeCanvas, {
    nodes: SAMPLE_NODES,
    edges: SAMPLE_EDGES,
    snapToGrid: 16,
    onMoveNode: (id, pos) => moved.push([id, pos]),
  });

  const agentNode = container.querySelector('[data-node-id="n-agent"]');
  act(() => agentNode.click());

  pressKey(agentNode, "ArrowRight");
  pressKey(agentNode, "ArrowDown", { shiftKey: true });

  assert.deepEqual(moved, [
    ["n-agent", { x: 80, y: 80 }],
    ["n-agent", { x: 80, y: 144 }],
  ]);
  assert.equal(agentNode.getAttribute("data-x"), "80");
  assert.equal(agentNode.getAttribute("data-y"), "144");
});

test("AgentNodeCanvas snaps dragged node header to grid and respects Snap toggle", () => {
  const moved = [];
  const { container } = mount(AgentNodeCanvas, {
    nodes: SAMPLE_NODES,
    edges: SAMPLE_EDGES,
    snapToGrid: 16,
    onMoveNode: (id, pos) => moved.push([id, pos]),
  });

  const header = container.querySelector('[data-node-id="n-agent"] .av-agent-canvas-node-header');
  pointerEvent(header, "pointerdown", { x: 100, y: 100 });
  pointerEvent(window, "pointermove", { x: 121, y: 111 });
  pointerEvent(window, "pointerup", { x: 121, y: 111 });

  // start (64, 80) + (21, 11) = (85, 91) -> snapped to 16px grid => (80, 96)
  assert.deepEqual(moved.at(-1), ["n-agent", { x: 80, y: 96 }]);

  // Disable grid snapping via toolbar Snap toggle
  const snapBtn = container.querySelector('[data-action="snap-grid"]');
  assert.equal(snapBtn.getAttribute("aria-pressed"), "true");
  act(() => snapBtn.click());
  assert.equal(snapBtn.getAttribute("aria-pressed"), "false");

  pointerEvent(header, "pointerdown", { x: 100, y: 100 });
  pointerEvent(window, "pointermove", { x: 105, y: 103 });
  pointerEvent(window, "pointerup", { x: 105, y: 103 });
  assert.deepEqual(moved.at(-1), ["n-agent", { x: 85, y: 99 }]);
});

test("AgentNodeCanvas supports interactive output->input port linking and Escape cancel", () => {
  const connections = [];
  const { container } = mount(AgentNodeCanvas, {
    nodes: SAMPLE_NODES,
    edges: SAMPLE_EDGES,
    onConnect: (edge) => connections.push(edge),
  });

  const outJson = container.querySelector(
    '.av-agent-canvas-port[data-node-id="n-agent"][data-port-id="out-json"]',
  );
  const inTex = container.querySelector(
    '.av-agent-canvas-port[data-node-id="n-dcc"][data-port-id="in-tex"]',
  );

  // Clicking output enters pending state and shows status pill
  act(() => outJson.click());
  assert.equal(outJson.getAttribute("data-pending"), "true");
  assert.ok(container.querySelector(".av-agent-canvas-connect-pill"));

  // Escape cancels pending link
  pressKey(window, "Escape");
  assert.equal(outJson.getAttribute("data-pending"), "false");
  assert.equal(container.querySelector(".av-agent-canvas-connect-pill"), null);

  // Re-select output and click target input port
  act(() => outJson.click());
  assert.equal(inTex.getAttribute("data-link-target"), "true");
  act(() => inTex.click());

  assert.deepEqual(connections, [
    {
      fromNodeId: "n-agent",
      fromPortId: "out-json",
      toNodeId: "n-dcc",
      toPortId: "in-tex",
    },
  ]);
  assert.equal(outJson.getAttribute("data-pending"), "false");
  assert.equal(container.querySelector(".av-agent-canvas-connect-pill"), null);
});

test("AgentNodeCanvas supports zoom in/out, fit view, and viewport panning", () => {
  const { container } = mount(AgentNodeCanvas, {
    nodes: SAMPLE_NODES,
    edges: SAMPLE_EDGES,
  });

  const zoomReadout = container.querySelector(".av-agent-canvas-zoom-readout");
  assert.equal(zoomReadout.textContent, "100%");

  act(() => container.querySelector('[data-action="zoom-in"]').click());
  assert.equal(zoomReadout.textContent, "110%");

  act(() => container.querySelector('[data-action="zoom-out"]').click());
  act(() => container.querySelector('[data-action="zoom-out"]').click());
  assert.equal(zoomReadout.textContent, "90%");

  act(() => container.querySelector('[data-action="fit-view"]').click());
  assert.notEqual(zoomReadout.textContent, "90%");

  const viewport = container.querySelector(".av-agent-canvas-viewport");
  const stage = container.querySelector(".av-agent-canvas-stage");
  const initialTransform = stage.style.transform;

  pointerEvent(viewport, "pointerdown", { x: 10, y: 10 });
  pointerEvent(window, "pointermove", { x: 58, y: 42 });
  pointerEvent(window, "pointerup", { x: 58, y: 42 });

  assert.notEqual(stage.style.transform, initialTransform);
  assert.notEqual(viewport.style.backgroundPosition, "0px 0px");
});

test("AgentNodeCanvas renders corner minimap and toolbar callbacks", () => {
  let runs = 0;
  let adds = 0;
  const { container, render } = mount(AgentNodeCanvas, {
    nodes: SAMPLE_NODES,
    edges: SAMPLE_EDGES,
    selectedNodeId: "n-dcc",
    onRunGraph: () => {
      runs += 1;
    },
    onAddNode: () => {
      adds += 1;
    },
    running: true,
    toolbarActions: React.createElement("button", { type: "button", className: "extra-tool" }, "Clear"),
    labels: { runGraph: "Execute", addNode: "Create Node" },
  });

  const minimap = container.querySelector(".av-agent-canvas-minimap");
  assert.ok(minimap);
  assert.equal(minimap.querySelectorAll(".av-agent-canvas-minimap-node").length, 3);
  assert.equal(
    minimap.querySelector('.av-agent-canvas-minimap-node[data-node-id="n-dcc"]')?.getAttribute("data-selected"),
    "true",
  );

  const runBtn = container.querySelector('[data-action="run-graph"]');
  const addBtn = container.querySelector('[data-action="add-node"]');
  assert.equal(runBtn.textContent, "Execute");
  assert.equal(runBtn.getAttribute("data-running"), "true");
  assert.equal(addBtn.textContent, "Create Node");
  assert.ok(container.querySelector(".extra-tool"));

  act(() => runBtn.click());
  act(() => addBtn.click());
  assert.equal(runs, 1);
  assert.equal(adds, 1);

  render({
    nodes: SAMPLE_NODES,
    edges: SAMPLE_EDGES,
    showMinimap: false,
  });
  assert.equal(container.querySelector(".av-agent-canvas-minimap"), null);
});
