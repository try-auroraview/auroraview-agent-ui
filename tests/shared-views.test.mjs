import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { mount, input, window } from "./dom.mjs";
import { AgentAttachmentList } from "../dist/attachment.js";
import { AgentActivityTrace } from "../dist/activity-trace.js";
import { AgentPresenceStatus, resolveAgentPresencePhase } from "../dist/presence.js";
import {
  AgentChangedFilesCard,
  AgentChoiceCard,
  AgentParameterForm,
  AgentResourceCard,
} from "../dist/interactive-cards.js";
import { AgentThread } from "../dist/thread.js";
import { AgentWorkspace } from "../dist/workspace.js";
import { matchCommand, matchSkill, matchTarget } from "../dist/composer-targets.js";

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
  assert.match(container.textContent, /Thinking/);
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

test("parameter form supports range sliders with unit readouts and changed files supports defaultExpanded", () => {
  const changes = [];
  let submitted = null;
  const { container, render } = mount(AgentParameterForm, {
    title: "Camera lens",
    fields: [
      { id: "focal", label: "Focal length", kind: "range", min: 18, max: 200, step: 1, unit: "mm" },
      { id: "opacity", label: "Opacity", kind: "range", min: 0, max: 100, unit: "%" },
    ],
    values: { focal: 50, opacity: 80 },
    onChange: (id, value) => changes.push([id, value]),
    onSubmit: (values) => { submitted = values; },
  });

  const ranges = container.querySelectorAll('input[type="range"]');
  assert.equal(ranges.length, 2);
  const readouts = [...container.querySelectorAll(".av-agent-param-readout")].map((el) => el.textContent);
  assert.deepEqual(readouts, ["50mm", "80%"]);

  input(ranges[0], "85");
  assert.deepEqual(changes[0], ["focal", 85]);

  render({
    title: "Camera lens",
    fields: [
      { id: "focal", label: "Focal length", kind: "range", min: 18, max: 200, step: 1, unit: "mm" },
      { id: "opacity", label: "Opacity", kind: "range", min: 0, max: 100, unit: "%" },
    ],
    values: { focal: 85, opacity: 80 },
    onChange: (id, value) => changes.push([id, value]),
    onSubmit: (values) => { submitted = values; },
  });
  assert.equal(container.querySelector(".av-agent-param-readout").textContent, "85mm");
  act(() => container.querySelector('button[type="submit"]').click());
  assert.deepEqual(submitted, { focal: 85, opacity: 80 });

  // Pointer stepping updates WebView2/Chromium range sliders deterministically from bounding rect.
  const rangeEl = container.querySelectorAll('input[type="range"]')[1];
  assert.equal(rangeEl.style.getPropertyValue("--av-range-pct"), "80%");
  rangeEl.getBoundingClientRect = () => ({ left: 100, width: 200, top: 0, right: 300, bottom: 20, height: 20 });
  act(() => {
    rangeEl.dispatchEvent(new window.PointerEvent("pointerdown", { bubbles: true, button: 0, buttons: 1, clientX: 150 }));
  });
  assert.deepEqual(changes.at(-1), ["opacity", 25]);
  act(() => {
    rangeEl.dispatchEvent(new window.PointerEvent("pointermove", { bubbles: true, button: 0, buttons: 1, clientX: 250 }));
  });
  assert.deepEqual(changes.at(-1), ["opacity", 75]);

  const { container: expandedCard } = mount(AgentChangedFilesCard, {
    files: [{ id: "f1", path: "src/camera.py", additions: 5, deletions: 1 }],
    defaultExpanded: true,
  });
  assert.equal(expandedCard.querySelector(".av-agent-changed-summary").getAttribute("aria-expanded"), "true");
  assert.match(expandedCard.textContent, /src\/camera\.py/);
});

test("AgentThread supports new skins, skills, slash commands, composerTop, draft, activityPresentation, and messageActions", async () => {
  // Matcher sanity checks
  assert.deepEqual(matchTarget("inspect @maya", "@", 13), { query: "maya", offset: 8, endOffset: 13 });
  assert.deepEqual(matchSkill("use $rigging", "$", 12), { query: "rigging", offset: 4, endOffset: 12 });
  assert.deepEqual(matchCommand("/compact", "/", 8), { query: "compact", offset: 0, endOffset: 8 });
  assert.deepEqual(matchCommand("now /plan", "/", 9), { query: "plan", offset: 4, endOffset: 9 });
  assert.equal(matchCommand("https://example.com", "/", 19), null);

  const removedSkills = [];
  const appliedDrafts = [];
  const retried = [];
  const forked = [];
  const feedbackEvents = [];
  const edited = [];
  const sent = [];

  const baseProps = {
    messages: [
      { id: "u1", role: "user", content: "Inspect the rig" },
      {
        id: "a1",
        role: "assistant",
        content: "Rig looks clean.",
        activities: [{ id: "act-1", kind: "tool", name: "inspect_rig", status: "completed" }],
      },
    ],
    enabled: false,
    inputEnabled: true,
    onSend: async (text) => { sent.push(text); },
    skin: "claude",
    density: "compact",
    composerTop: React.createElement("div", { "data-test-top": "queue" }, "Queued prompt"),
    skills: {
      items: [{ id: "rigging", label: "Rigging QA" }],
      selectedIds: ["rigging"],
      onSelect: () => {},
      onRemove: (id) => removedSkills.push(id),
    },
    commands: {
      items: [{ id: "plan", name: "plan", description: "Draft a plan", badge: "Mode" }],
      onSelect: () => {},
    },
    draft: { id: "draft-1", text: "Check skin weights", mode: "replace" },
    onDraftApplied: (d) => appliedDrafts.push(d.id),
    messageActions: {
      onRetry: (id) => retried.push(id),
      onFork: (id) => forked.push(id),
      onEdit: (id, content) => edited.push([id, content]),
      onFeedback: (id, fb) => feedbackEvents.push([id, fb]),
      feedbackByMessageId: { a1: "up" },
      renderExtra: (id) => React.createElement("span", { "data-extra-for": id }, "Pin"),
    },
  };

  const { container, render } = mount(AgentThread, baseProps);

  const root = container.querySelector(".av-agent-thread");
  assert.equal(root.dataset.agentSkin, "claude");
  assert.equal(root.dataset.agentDensity, "compact");
  assert.equal(container.querySelector('[data-test-top="queue"]')?.textContent, "Queued prompt");

  // Input remains editable when inputEnabled=true even though enabled=false disables Send.
  const textarea = container.querySelector("textarea");
  assert.equal(textarea.disabled, false);
  assert.equal(textarea.value, "Check skin weights");
  assert.deepEqual(appliedDrafts, ["draft-1"]);
  assert.equal(container.querySelector('[aria-label="Send"]').disabled, true);

  // Skill chips + remove, and $ / trigger buttons.
  assert.match(container.querySelector(".av-agent-skill-selections")?.textContent ?? "", /Rigging QA/);
  act(() => container.querySelector('[aria-label="Remove Rigging QA"]').click());
  assert.deepEqual(removedSkills, ["rigging"]);
  assert.ok(container.querySelector('button[aria-label="Choose a skill"]'));
  assert.ok(container.querySelector('button[aria-label="Run a command"]'));

  // Message actions: Retry, Fork, Thumbs Up/Down, Edit, renderExtra.
  act(() => container.querySelector('[data-action="retry"]').click());
  act(() => container.querySelector('[data-action="fork"]').click());
  act(() => container.querySelector('[data-action="feedback-up"]').click());
  act(() => container.querySelector('[data-action="feedback-down"]').click());
  act(() => container.querySelector('[data-action="edit"]').click());
  assert.deepEqual(retried, ["a1"]);
  assert.deepEqual(forked, ["a1"]);
  assert.deepEqual(feedbackEvents, [["a1", "up"], ["a1", "down"]]);
  assert.deepEqual(edited, [["u1", "Inspect the rig"]]);
  assert.equal(container.querySelector('[data-action="feedback-up"]').getAttribute("aria-pressed"), "true");
  assert.equal(container.querySelector('[data-extra-for="a1"]')?.textContent, "Pin");

  // Other new skins and activityPresentation modes ("hidden" and "minimal").
  render({ ...baseProps, skin: "compact-td", activityPresentation: "hidden" });
  assert.equal(container.querySelector(".av-agent-thread").dataset.agentSkin, "compact-td");
  assert.equal(container.querySelector(".av-agent-activities"), null);
  assert.equal(container.querySelector(".av-agent-trace"), null);

  render({ ...baseProps, skin: "editorial", activityPresentation: "minimal" });
  assert.equal(container.querySelector(".av-agent-thread").dataset.agentSkin, "editorial");
  assert.ok(container.querySelector('[data-activity-presentation="minimal"] .av-agent-trace'));
  assert.equal(container.querySelector(".av-agent-trace-summary").getAttribute("aria-expanded"), "false");

  // IME CompositionBoundary blocks trailing Enter right after compositionend from submitting.
  render({ ...baseProps, enabled: true });
  input(textarea, "你好世界");
  await act(async () => {
    textarea.dispatchEvent(new window.CompositionEvent("compositionstart", { bubbles: true }));
    const endEvent = new window.CompositionEvent("compositionend", { bubbles: true, data: "你好世界" });
    textarea.dispatchEvent(endEvent);
    const trailingEnter = new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    textarea.dispatchEvent(trailingEnter);
  });
  assert.deepEqual(sent, []);
});

test("AgentWorkspace supports compactNavigation bottom, header, footer, and dockPosition", () => {
  if (!globalThis.DOMRect) globalThis.DOMRect = window.DOMRect;
  const { container } = mount(AgentWorkspace, {
    history: React.createElement("div", null, "Sessions"),
    preview: React.createElement("div", null, "Viewport"),
    compactNavigation: "bottom",
    dockPosition: "right",
    header: React.createElement("span", null, "Workbench Header"),
    footer: React.createElement("span", null, "Status Ready"),
    children: React.createElement("div", null, "Chat body"),
  });

  const workspace = container.querySelector(".av-agent-workspace");
  assert.equal(workspace.dataset.compactNav, "bottom");
  assert.equal(workspace.dataset.dccDock, "right");
  assert.equal(workspace.querySelector("header.av-agent-workspace-header")?.textContent, "Workbench Header");
  assert.equal(workspace.querySelector("footer.av-agent-workspace-footer")?.textContent, "Status Ready");

  const directChildren = [...workspace.children];
  const panelsIdx = directChildren.findIndex((el) => el.classList.contains("av-agent-panels"));
  const navIdx = directChildren.findIndex((el) => el.classList.contains("av-agent-navigation"));
  const headerIdx = directChildren.findIndex((el) => el.classList.contains("av-agent-workspace-header"));
  const footerIdx = directChildren.findIndex((el) => el.classList.contains("av-agent-workspace-footer"));
  assert.equal(headerIdx, 0);
  assert.ok(navIdx > panelsIdx, "bottom navigation renders after panels");
  assert.equal(footerIdx, directChildren.length - 1);
  assert.equal(directChildren[navIdx].dataset.position, "bottom");
  assert.equal(workspace.dataset.resizeMode, "live");

  const { container: deferredContainer } = mount(AgentWorkspace, {
    history: React.createElement("div", null, "Sessions"),
    preview: React.createElement("div", null, "Viewport"),
    resizeMode: "deferred",
    children: React.createElement("div", null, "Chat body"),
  });
  assert.equal(deferredContainer.querySelector(".av-agent-workspace")?.dataset.resizeMode, "deferred");
});
