import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { mount, input } from "./dom.mjs";
import { AgentThread } from "../dist/thread.js";

test("changing chat skin preserves the composer draft and host controls", async () => {
  const sent = [];
  const props = { messages: [], enabled: true, onSend: async (text) => { sent.push(text); },
    composerContext: React.createElement("span", null, "This computer"),
    composerActions: React.createElement("span", null, "Ask before tools") };
  const { container, render } = mount(AgentThread, { ...props, skin: "minimal" });
  const textarea = container.querySelector("textarea");
  input(textarea, "Keep this draft");
  render({ ...props, skin: "studio", decoration: "constellation" });
  assert.equal(container.querySelector("textarea"), textarea);
  assert.equal(textarea.value, "Keep this draft");
  assert.equal(container.querySelector('[data-agent-skin]').dataset.agentSkin, "studio");
  assert.match(container.textContent, /This computer/);
  assert.match(container.textContent, /Ask before tools/);
  await act(async () => { container.querySelector('[aria-label="Send"]').click(); });
  assert.deepEqual(sent, ["Keep this draft"]);
});
