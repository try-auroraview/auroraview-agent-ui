import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act } from "react";
import { mount } from "./dom.mjs";
import {
  AgentTeachingCoachOverlay,
  AgentTeachingIsland,
  AgentTeachingSpotlight,
  useTeachingCoach,
} from "../dist/teaching-coach.js";

const SAMPLE_FLOW = {
  id: "blender-extrude-demo",
  title: "Extrude Column",
  appName: "Blender",
  companionName: "Voxy",
  steps: [
    {
      id: "step-1",
      title: "Select Top Face",
      instruction: "Click the top face button or press 3 in Edit Mode.",
      targetSelector: "#demo-target-1",
      targetRect: { x: 100, y: 120, width: 140, height: 36 },
      targetLabel: "Click here",
      shortcuts: ["Tab", "3"],
      fallbackCorrection: "Press Tab to enter Edit Mode first.",
    },
    {
      id: "step-2",
      title: "Extrude Along Z",
      instruction: "Extrude upward by 2 meters along Z axis.",
      targetRect: { x: 300, y: 200, width: 120, height: 40 },
      shortcuts: ["Ctrl+Z", "E", "Z", "2", "Enter"],
      fallbackCorrection: "Height mismatch. Undo with Ctrl+Z then E -> Z -> 2 -> Enter.",
    },
  ],
};

test("AgentTeachingCoachOverlay guides steps, renders click-through spotlight, handles correction, assist handoff & undo", async () => {
  const assisted = [];
  const undone = [];
  const asked = [];
  let completedFlow = null;

  function Harness() {
    const coach = useTeachingCoach(SAMPLE_FLOW, {
      initialActive: true,
      initialMode: "coach",
      onAssistStep: async (step, idx) => {
        assisted.push([step.id, idx]);
      },
      onUndoAssist: async (step, idx) => {
        undone.push([step.id, idx]);
      },
      onComplete: (flow) => {
        completedFlow = flow.id;
      },
    });
    return React.createElement(
      "div",
      null,
      React.createElement("button", { id: "demo-target-1", type: "button" }, "Target 1"),
      React.createElement(AgentTeachingCoachOverlay, {
        coach,
        surface: "island",
        onAskCoach: (msg) => asked.push(msg),
      }),
    );
  }

  const { container } = mount(Harness, {});

  // Island and spotlight are active on step 1/2
  const island = container.querySelector('[data-testid="agent-teaching-island"]');
  assert.ok(island);
  assert.equal(island.getAttribute("data-surface"), "island");
  assert.equal(island.getAttribute("data-state"), "guiding");
  assert.equal(
    container.querySelector('[data-testid="agent-teaching-step-counter"]')?.textContent,
    "1/2",
  );
  assert.ok(container.querySelector('[data-testid="agent-teaching-spotlight"]'));
  assert.equal(container.querySelectorAll(".av-teach-kbd").length, 2);

  // Trigger mistake -> enters correcting amber state
  act(() => {
    container.querySelector('[data-testid="agent-teaching-mistake-btn"]').click();
  });
  assert.equal(island.getAttribute("data-state"), "correcting");
  assert.ok(container.querySelector('[data-testid="agent-teaching-correction-box"]'));

  // One-click "Do this step" hands off to agent and advances to step 2/2
  await act(async () => {
    container.querySelector('[data-testid="agent-teaching-assist-btn"]').click();
  });
  assert.deepEqual(assisted, [["step-1", 0]]);
  assert.equal(
    container.querySelector('[data-testid="agent-teaching-step-counter"]')?.textContent,
    "2/2",
  );
  assert.equal(container.querySelectorAll(".av-teach-kbd").length, 5);

  // Undo handoff returns control to step 1/2
  const undoBtn = container.querySelector('[data-testid="agent-teaching-undo-btn"]');
  assert.ok(undoBtn);
  await act(async () => {
    undoBtn.click();
  });
  assert.deepEqual(undone, [["step-1", 0]]);
  assert.equal(
    container.querySelector('[data-testid="agent-teaching-step-counter"]')?.textContent,
    "1/2",
  );

  // Clicking the actual spotlighted target auto-advances via capture listener
  act(() => {
    container.querySelector("#demo-target-1").click();
  });
  assert.equal(
    container.querySelector('[data-testid="agent-teaching-step-counter"]')?.textContent,
    "2/2",
  );

  // Switching mode updates active mode button cleanly
  act(() => {
    container.querySelector('[data-testid="agent-teaching-mode-observe"]').click();
  });
  assert.ok(
    container
      .querySelector('[data-testid="agent-teaching-mode-observe"]')
      .classList.contains("is-active"),
  );

  // Finishing final step marks walkthrough complete
  act(() => {
    container.querySelector('[data-testid="agent-teaching-next-btn"]').click();
  });
  assert.equal(completedFlow, "blender-extrude-demo");
  assert.ok(container.querySelector('[data-testid="agent-teaching-completed"]'));
  // Spotlight disappears on completion
  assert.equal(container.querySelector('[data-testid="agent-teaching-spotlight"]'), null);
});

test("AgentTeachingIsland supports viewport HUD surface and compact toggle", () => {
  const { container } = mount(AgentTeachingIsland, {
    active: true,
    flow: SAMPLE_FLOW,
    step: SAMPLE_FLOW.steps[1],
    stepIndex: 1,
    totalSteps: 2,
    mode: "coach",
    status: "correcting",
    surface: "hud",
    placement: "bottom-left",
    correction: {
      headline: "Fix height",
      detail: "Press Ctrl+Z then E -> Z -> 2 -> Enter.",
      shortcuts: ["Ctrl+Z", "E", "Z", "2", "Enter"],
    },
  });

  const hud = container.querySelector('[data-testid="agent-teaching-island"]');
  assert.equal(hud?.getAttribute("data-surface"), "hud");
  assert.equal(hud?.getAttribute("data-placement"), "bottom-left");
  assert.equal(hud?.getAttribute("data-expanded"), "true");

  // Toggle compact pill
  act(() => {
    container.querySelector(".av-teach-identity").click();
  });
  assert.equal(hud?.getAttribute("data-expanded"), "false");

  // Standalone spotlight test with explicit targetRect
  const { container: spotRoot } = mount(AgentTeachingSpotlight, {
    active: true,
    step: SAMPLE_FLOW.steps[1],
    stepIndex: 1,
    totalSteps: 2,
    status: "guiding",
    dimBackdrop: true,
  });
  assert.ok(spotRoot.querySelector(".av-teach-spotlight-ring.is-dimmed"));
});
