import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AgentThread } from "../dist/thread.js";
import { mount } from "./dom.mjs";

const noop = async () => {};
function props(messages, pending) {
  return { messages, pending, enabled: true, onSend: noop, onCancel: noop };
}

// Count reads at the actual parser boundary without injecting a test-only
// parser or adding state to the component's public API.
function trackAnswers() {
  const calls = [];
  function answer(id, value) {
    // Keep the getter out of React development diagnostics that walk enumerable props.
    return Object.defineProperty({ id, role: "assistant" }, "content", {
      get() { calls.push(value); return value; },
    });
  }
  return { calls, answer };
}

test("AgentThread renders settled history during server rendering", () => {
  const messages = [
    { id: "u1", role: "user", content: "hello" },
    { id: "a1", role: "assistant", content: "settled answer" },
  ];
  const html = renderToStaticMarkup(React.createElement(AgentThread, props(messages)));
  assert.match(html, /hello/);
  assert.match(html, /settled answer/);
});

test("streaming pending updates reuse parsed history and DOM nodes", () => {
  const tracked = trackAnswers();
  const messages = [
    { id: "u1", role: "user", content: "question" },
    tracked.answer("a1", "historical answer"),
  ];
  const mounted = mount(AgentThread, props(messages, undefined));
  const historyNode = mounted.container.querySelector(".av-agent-assistant .av-agent-reply");
  assert.ok(historyNode);
  assert.deepEqual(tracked.calls, ["historical answer"]);

  mounted.render(props(messages, { key: "turn-1", input: "question", text: "a" }));
  mounted.render(props(messages, { key: "turn-1", input: "question", text: "ab" }));
  mounted.render(props(messages, { key: "turn-1", input: "question", text: "abc" }));

  assert.deepEqual(tracked.calls, ["historical answer"]);
  assert.equal(mounted.container.querySelector(".av-agent-assistant .av-agent-reply"), historyNode);
  assert.equal(mounted.container.querySelectorAll(".av-agent-assistant").length, 2);
});

test("replacing one history message reparses only that message", () => {
  const tracked = trackAnswers();
  const first = tracked.answer("a1", "first answer");
  const second = tracked.answer("a2", "second answer");
  const messages = [first];
  const mounted = mount(AgentThread, props(messages, undefined));
  assert.deepEqual(tracked.calls, ["first answer"]);

  mounted.render(props([first, second], undefined));
  assert.deepEqual(tracked.calls, ["first answer", "second answer"]);

  mounted.render(props([tracked.answer("a1", "replaced answer"), second], undefined));
  assert.deepEqual(tracked.calls, ["first answer", "second answer", "replaced answer"]);
  assert.equal(mounted.container.querySelectorAll(".av-agent-assistant").length, 2);
});

test("switching sessions reparses the new history", () => {
  const tracked = trackAnswers();
  const first = [tracked.answer("a1", "session one")];
  const second = [tracked.answer("a1", "session two")];
  const mounted = mount(AgentThread, props(first, undefined));
  assert.deepEqual(tracked.calls, ["session one"]);

  mounted.render(props(second, undefined));
  assert.deepEqual(tracked.calls, ["session one", "session two"]);
  assert.match(mounted.container.textContent, /session two/);
  assert.doesNotMatch(mounted.container.textContent, /session one/);
});

test("AgentThread supports host Reply and renderUserExtension slots", () => {
  const messages = [
    { id: "u1", role: "user", content: "Check viewport" },
    {
      id: "a1",
      role: "assistant",
      content: "Viewport captured.",
      activities: [{ id: "act-1", kind: "tool", name: "capture", status: "completed" }],
    },
  ];
  function CustomReply({ text, running, copy, activity }) {
    return React.createElement(
      "div",
      { "data-custom-reply": "true", "data-running": String(running), "data-copy": copy },
      React.createElement("span", { className: "custom-body" }, text),
      activity,
    );
  }
  const html = renderToStaticMarkup(React.createElement(AgentThread, {
    ...props(messages),
    Reply: CustomReply,
    renderUserExtension: (id) => React.createElement("span", { "data-user-ext": id }, "attachment"),
  }));
  assert.match(html, /data-user-ext="u1"/);
  assert.match(html, /data-custom-reply="true"/);
  assert.match(html, /Viewport captured\./);
  assert.match(html, /av-agent-activities/);
});
