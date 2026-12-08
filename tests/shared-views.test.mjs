import assert from "node:assert/strict";
import test from "node:test";
import { act } from "react";
import { mount } from "./dom.mjs";
import { AgentAttachmentList } from "../dist/attachment.js";
import { AgentActivityTrace } from "../dist/activity-trace.js";
import { AgentPresenceStatus, resolveAgentPresencePhase } from "../dist/presence.js";
import {
  AgentChangedFilesCard,
  AgentChoiceCard,
  AgentParameterForm,
  AgentResourceCard,
} from "../dist/interactive-cards.js";

test("attachments preserve identity, show zero-byte files, and escape preview text", () => {
  const attachment = { id: "file-1", name: "empty.md", sizeBytes: 0, previewText: "<script>bad()</script>" };
  const opened = [];
  const { container, render } = mount(AgentAttachmentList, { attachments: [attachment], onOpen: (item) => opened.push(item) });
  assert.match(container.textContent, /0 B/);
  assert.equal(container.querySelector("script"), null);
  act(() => container.querySelector("button").click());
  assert.equal(opened[0], attachment);
  render({ attachments: [attachment] });
  assert.equal(container.querySelector("button"), null);
  render({ attachments: [] });
  assert.equal(container.children.length, 0);
});

test("activity disclosure stays collapsed until requested and does not filter host data", () => {
  const activities = [{ id: "step_cuemesh_test", kind: "tool", name: "Host-supplied step", status: "completed", output: "done" }];
  const props = { activities, notes: "<b>Host notes</b>" };
  const { container, render } = mount(AgentActivityTrace, props);
  assert.equal(container.querySelector("button").getAttribute("aria-expanded"), "false");
  act(() => container.querySelector("button").click());
  assert.match(container.textContent, /Host-supplied step/);
  assert.equal(container.querySelector("b"), null);
  render({ ...props, running: true });
  assert.equal(container.querySelector("button").getAttribute("aria-expanded"), "true");
  assert.match(container.textContent, /Working/);
});

test("calm presence status resolves deterministic phases and hides when idle if requested", () => {
  assert.equal(resolveAgentPresencePhase({ running: true }), "thinking");
  assert.equal(resolveAgentPresencePhase({ running: true, streaming: true }), "streaming");
  assert.equal(resolveAgentPresencePhase({ running: true, activePhase: "memory" }), "memory");
  assert.equal(resolveAgentPresencePhase({ awaitingInput: true, running: true }), "attention");
  assert.equal(resolveAgentPresencePhase({ failed: true, running: true }), "error");
  assert.equal(resolveAgentPresencePhase({ completed: true }), "done");
  assert.equal(resolveAgentPresencePhase({}), "idle");

  const { container, render } = mount(AgentPresenceStatus, { phase: "idle", hideWhenIdle: true });
  assert.equal(container.children.length, 0);
  render({ phase: "thinking", labels: { thinking: "思考中…" } });
  assert.match(container.textContent, /思考中…/);
  assert.equal(container.querySelector(".av-agent-presence").getAttribute("data-active"), "true");
});

test("controlled choice, parameter form, changed-files, and resource cards emit structured callbacks", () => {
  const chosen = [];
  const { container: choiceRoot } = mount(AgentChoiceCard, {
    title: "Select renderer",
    options: [
      { id: "cycles", label: "Cycles", description: "Path tracer", badge: "GPU" },
      { id: "eevee", label: "EEVEE", disabled: true },
    ],
    selectedId: "cycles",
    onSelect: (opt) => chosen.push(opt.id),
  });
  const buttons = choiceRoot.querySelectorAll("button");
  assert.equal(buttons[0].getAttribute("aria-pressed"), "true");
  assert.equal(buttons[1].disabled, true);
  act(() => buttons[0].click());
  assert.deepEqual(chosen, ["cycles"]);

  const changes = [];
  let submitted = null;
  const { container: formRoot } = mount(AgentParameterForm, {
    title: "Render parameters",
    fields: [
      { id: "samples", label: "Samples", kind: "number", min: 1, max: 4096 },
      { id: "denoise", label: "Denoise", kind: "boolean" },
    ],
    values: { samples: 128, denoise: true },
    onChange: (id, val) => changes.push([id, val]),
    onSubmit: (vals) => {
      submitted = vals;
    },
  });
  act(() => formRoot.querySelector('input[type="checkbox"]').click());
  assert.deepEqual(changes[0], ["denoise", false]);
  act(() => formRoot.querySelector('button[type="submit"]').click());
  assert.deepEqual(submitted, { samples: 128, denoise: true });

  const openedFiles = [];
  const { container: changedRoot } = mount(AgentChangedFilesCard, {
    files: [
      { id: "f1", path: "src/scene.py", additions: 12, deletions: 3 },
      { id: "f2", path: "src/rig.py", additions: 4, deletions: 1 },
    ],
    onOpenFile: (f) => openedFiles.push(f.path),
  });
  assert.match(changedRoot.textContent, /\+16/);
  assert.match(changedRoot.textContent, /-4/);
  act(() => changedRoot.querySelector(".av-agent-changed-summary").click());
  act(() => changedRoot.querySelector(".av-agent-changed-open").click());
  assert.deepEqual(openedFiles, ["src/scene.py"]);

  const openedResources = [];
  const { container: resRoot } = mount(AgentResourceCard, {
    resource: { id: "art-1", title: "Shot 040 Turntable", subtitle: "Review v2", badge: "Artifact" },
    onOpen: (r) => openedResources.push(r.id),
  });
  act(() => resRoot.querySelector("button").click());
  assert.deepEqual(openedResources, ["art-1"]);
});
