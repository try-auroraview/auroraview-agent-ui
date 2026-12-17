import test from "node:test";
import assert from "node:assert/strict";
import { act } from "react";
import { mount } from "./dom.mjs";
import {
  AgentProactiveNudgeCard,
  AgentQuietUpdateCorner,
} from "../dist/proactive-nudge.js";

test("AgentProactiveNudgeCard cycles through nudges and invokes consent actions", () => {
  const calls = [];
  const { container } = mount(AgentProactiveNudgeCard, {
    items: [
      {
        id: "dcc-blender",
        badge: "New local DCC detected",
        message: "Blender 4.4 detected without dccmcp adapter.",
        chips: [{ id: "blender", label: "Blender", detail: "v4.4" }],
        actions: [
          {
            id: "authorize",
            label: "Authorize & Install",
            variant: "primary",
            onClick: () => calls.push("authorize-dcc"),
          },
        ],
        onDismiss: () => calls.push("dismiss-dcc"),
      },
      {
        id: "eco-update",
        badge: "Upstream updates available",
        tag: "Zero-restart",
        message: "CueMesh and StageCut Skills have updates.",
        actions: [
          {
            id: "hot-update",
            label: "Authorize Hot-Update",
            variant: "primary",
            onClick: () => calls.push("authorize-update"),
          },
        ],
      },
    ],
  });

  assert.match(container.textContent, /New local DCC detected/);
  assert.match(container.textContent, /1\/2/);

  const authBtn = container.querySelector('[data-slot="proactive-action-authorize"]');
  assert.ok(authBtn);
  act(() => {
    authBtn.click();
  });
  assert.deepEqual(calls, ["authorize-dcc"]);

  const nextBtn = container.querySelector('[data-slot="proactive-next"]');
  assert.ok(nextBtn);
  act(() => {
    nextBtn.click();
  });
  assert.match(container.textContent, /Upstream updates available/);
  assert.match(container.textContent, /2\/2/);
});

test("AgentQuietUpdateCorner renders non-disruptive hint and triggers update action", () => {
  let triggered = false;
  let dismissed = false;
  const { container } = mount(AgentQuietUpdateCorner, {
    title: "DCC Buddy Updates",
    hint: "Your terminals and chats stay uninterrupted during updates",
    versionSummary: "v0.1.12 · +2",
    actionLabel: "Update",
    highlighted: true,
    onAction: () => {
      triggered = true;
    },
    onDismiss: () => {
      dismissed = true;
    },
  });

  const card = container.querySelector('[data-slot="quiet-update-corner"]');
  assert.equal(card?.getAttribute("data-highlighted"), "true");
  assert.match(container.textContent, /uninterrupted/);

  act(() => {
    container.querySelector('[data-slot="update-corner-action"]').click();
    container.querySelector('[data-slot="update-corner-dismiss"]').click();
  });

  assert.equal(triggered, true);
  assert.equal(dismissed, true);
});
