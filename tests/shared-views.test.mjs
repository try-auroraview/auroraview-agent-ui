import assert from "node:assert/strict";
import test from "node:test";
import { act } from "react";
import { mount } from "./dom.mjs";
import { AgentAttachmentList } from "../dist/attachment.js";
import { AgentActivityTrace } from "../dist/activity-trace.js";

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
