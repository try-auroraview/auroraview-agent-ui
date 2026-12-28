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
test("settled thread derives lifecycle from host activity, not command examples", () => {
  const base = { enabled: true, onSend: async () => {}, onCancel: async () => {} };
  const example = (status) => 'Example:\n\n```auroraview-command\n' + JSON.stringify({kind:"command", id:"example", status, command:"example-only"}) + '\n```';
  for (const activityPresentation of ["trace", "minimal"]) {
    for (const status of ["pending", "running", "failed", "cancelled"]) {
      const host = {kind:"command", id:"real", status:"completed", command:"actual"};
      const {container} = mount(AgentThread, {...base, activityPresentation, messages:[{id:"a", role:"assistant", content:example(status), activities:[host]}]});
      const slot = container.querySelector(selector);
      assert.equal(slot.dataset.phase, "done", activityPresentation + ":" + status);
      assert.equal(slot.dataset.animated, "false");
      act(() => container.querySelector(".av-agent-trace-summary").click());
      assert.match(container.textContent, /example-only/);
      assert.match(container.textContent, /actual/);
    }
  }
});

test("display-only settled examples remain visible and genuine terminal states stay authoritative", () => {
  const base = { enabled: true, onSend: async () => {}, onCancel: async () => {}, activityPresentation: "trace" };
  const content = '```auroraview-command\n{"kind":"command","status":"failed","id":"example","command":"example-only"}\n```';
  const message = {id:"a", role:"assistant", content};
  const {container, render} = mount(AgentThread, {...base, messages:[message]});
  assert.equal(container.querySelector(selector).dataset.phase, "done");
  for (const [status, phase] of [["running","paused"],["pending","paused"],["failed","error"],["cancelled","cancelled"]]) {
    render({...base, messages:[{...message, activities:[{kind:"command",id:"actual",status,command:"actual"}]}]});
    assert.equal(container.querySelector(selector).dataset.phase, phase);
    assert.equal(container.querySelector(selector).dataset.animated, "false");
  }
});

test("standalone example summary requires explicit running to animate", () => {
  const activities = [{id:"example",kind:"command",status:"pending",command:"example"}];
  const {container, render} = mount(AgentActivityTrace, {activities, summary:"Example"});
  assert.equal(container.querySelector(selector).dataset.animated, "false");
  assert.equal(container.querySelector(selector).dataset.phase, "idle");
  render({activities, summary:"Example", running:true});
  assert.equal(container.querySelector(selector).dataset.phase, "thinking");
  assert.equal(container.querySelector(selector).dataset.animated, "true");
});
test("standalone host-only terminal activity remains static, explicit lifecycle overrides display examples", () => {
  const {container, render} = mount(AgentActivityTrace, {activities:[{kind:"command",id:"real",command:"job",status:"completed"}]});
  for (const [status,phase] of [["completed","done"],["failed","error"],["cancelled","cancelled"],["running","idle"],["pending","idle"]]) {
    render({activities:[{kind:"command",id:"real",command:"job",status}]});
    assert.equal(container.querySelector(selector).dataset.phase,phase);
    assert.equal(container.querySelector(selector).dataset.animated,"false");
  }
  render({activities:[{kind:"command",id:"example",command:"example",status:"failed"}], settledPhase:"done"});
  assert.equal(container.querySelector(selector).dataset.phase,"done");
  assert.equal(container.querySelector(selector).dataset.animated,"false");
});
