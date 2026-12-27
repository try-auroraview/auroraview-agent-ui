import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { mount, window } from "./dom.mjs";
import { AgentActivityIndicator, AgentStreamingCard } from "../dist/streaming-cards.js";
import { AgentActivityTrace } from "../dist/activity-trace.js";
import { AgentThread } from "../dist/thread.js";

const selector = ".av-agent-activity-indicator";
test("indicator phases preserve slot identity and stop on hidden or terminal", () => {
  let hidden = false;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  try {
    const { container, render } = mount(AgentActivityIndicator, { phase: "thinking", label: "Waiting" });
    const slot = container.querySelector(selector);
    assert.equal(slot.getAttribute("aria-label"), "Waiting");
    assert.equal(slot.getAttribute("data-animated"), "true");
    for (const phase of ["reading", "searching", "executing", "files", "streaming"]) {
      render({ phase });
      assert.equal(container.querySelector(selector), slot);
      assert.equal(slot.getAttribute("data-phase"), phase);
      assert.equal(slot.getAttribute("data-animated"), "true");
      assert.equal(slot.getAttribute("aria-hidden"), "true");
      assert.ok(slot.querySelector("svg"));
    }
    act(() => { hidden = true; document.dispatchEvent(new window.Event("visibilitychange")); });
    assert.equal(slot.getAttribute("data-animated"), "false");
    act(() => { hidden = false; document.dispatchEvent(new window.Event("visibilitychange")); });
    assert.equal(slot.getAttribute("data-animated"), "true");
    for (const phase of ["approval", "paused", "done", "cancelled", "error", "idle"]) {
      render({ phase });
      assert.equal(container.querySelector(selector), slot);
      assert.equal(slot.getAttribute("data-animated"), "false");
    }
    render({ phase: "thinking" });
    assert.equal(slot.getAttribute("data-animated"), "true");
  } finally { delete document.hidden; }
});

test("streaming card uses host detail only during running and terminal overrides stale detail", () => {
  const base = { title: "Public task", status: "running", activityPhase: "searching", activityLabels: { searching: "Locate" }, collapsible: true, children: "Result" };
  const { container, render } = mount(AgentStreamingCard, base);
  const slot = container.querySelector(selector);
  assert.equal(slot.dataset.phase, "searching");
  assert.match(container.querySelector('[role="status"]').textContent, /Locate/);
  render({ ...base, activityPhase: undefined });
  assert.equal(slot.dataset.phase, "thinking");
  const card = container.querySelector("article");
  render({ ...base, status: "done" });
  assert.equal(container.querySelector("article"), card);
  assert.equal(container.querySelector(selector), slot);
  assert.equal(slot.dataset.phase, "done");
  assert.equal(slot.dataset.animated, "false");
  render({ ...base, status: "paused" });
  assert.equal(slot.dataset.phase, "paused");
  assert.equal(slot.dataset.animated, "false");
});

test("activity trace distinguishes pending, actual command/diff, streaming, stop and refusal", () => {
  const tool = { kind: "tool", id: "a", name: "Read not inferred", status: "pending" };
  const { container, render } = mount(AgentActivityTrace, { activities: [tool], running: true });
  const slot = container.querySelector(selector);
  assert.equal(slot.dataset.phase, "thinking");
  render({ activities: [{ ...tool, status: "running" }], running: true });
  assert.equal(slot.dataset.phase, "executing");
  render({ activities: [{ kind: "diff", id: "d", patch: "+line", status: "running" }], running: true });
  assert.equal(slot.dataset.phase, "files");
  render({ activities: [{ ...tool, status: "completed" }], running: true, streaming: true });
  assert.equal(slot.dataset.phase, "streaming");
  render({ activities: [{ ...tool, status: "running" }], running: false });
  assert.equal(slot.dataset.phase, "paused");
  assert.equal(slot.dataset.animated, "false");
  for (const [status, phase] of [["completed", "done"], ["cancelled", "cancelled"], ["failed", "error"]]) {
    render({ activities: [{ ...tool, status }], running: false });
    assert.equal(container.querySelector(selector), slot);
    assert.equal(slot.dataset.phase, phase);
    assert.equal(slot.dataset.animated, "false");
  }
});

test("actual pending AgentThread ignores text activity fence as source of active glyph", () => {
  const messages = [{ id: "history", role: "assistant", content: "previous" }];
  const base = { messages, enabled: true, onSend: async () => {}, onCancel: async () => {}, activityPresentation: "trace" };
  const turn = { key: "t1", input: "Question", text: "" };
  const { container, render } = mount(AgentThread, { ...base, pending: turn });
  const settled = container.querySelector(".av-agent-assistant");
  const current = container.querySelectorAll(".av-agent-assistant")[1];
  const phase = () => current.querySelector(selector)?.dataset.phase;
  assert.equal(phase(), "thinking");
  const text = '```auroraview-command\n{"kind":"command","status":"running","command":"not host verified"}\n```';
  render({ ...base, pending: { ...turn, text } });
  assert.equal(phase(), "thinking");
  render({ ...base, pending: { ...turn, activities: [{ id: "cmd", kind: "command", status: "running", command: "host supplied" }] } });
  assert.equal(phase(), "executing");
  render({ ...base, pending: { ...turn, text: "Answer" } });
  assert.equal(phase(), "streaming");
  assert.equal(container.querySelector(".av-agent-assistant"), settled);
  assert.equal(container.querySelectorAll(".av-agent-assistant")[1], current);
  render(base);
  assert.equal(container.querySelectorAll(".av-agent-assistant").length, 1);
  assert.equal(container.querySelector('[data-animated="true"]'), null);
});
