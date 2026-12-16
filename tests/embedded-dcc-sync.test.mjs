import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act } from "react";
import { mount, window } from "./dom.mjs";
if (!globalThis.DOMRect && window.DOMRect) {
  globalThis.DOMRect = window.DOMRect;
}
import {
  AgentThread,
  AgentWorkspace,
  composerLayout,
  composingKey,
  matchingTargets,
  visiblePanes,
  workspaceLayout,
} from "../dist/index.js";

test("workspaceLayout and visiblePanes classify narrow, slim, short, and flat embedded DCC docks", () => {
  assert.deepEqual(workspaceLayout(260, 210, 920), {
    compact: true,
    slim: true,
    depth: "flat",
  });
  assert.deepEqual(workspaceLayout(380, 300, 920), {
    compact: true,
    slim: false,
    depth: "short",
  });
  assert.deepEqual(workspaceLayout(1100, 800, 920), {
    compact: false,
    slim: false,
    depth: "normal",
  });

  assert.deepEqual(visiblePanes(true, "conversation"), {
    conversation: true,
    history: false,
  });
  assert.deepEqual(visiblePanes(true, "history"), {
    conversation: false,
    history: true,
  });
  assert.deepEqual(visiblePanes(false, "conversation"), {
    conversation: true,
    history: true,
  });
});

test("AgentWorkspace supports function slots, toolbar, notices, compactConversation, and observeScale", () => {
  let observed = false;
  let cleaned = false;
  const { container, unmount } = mount(AgentWorkspace, {
    preset: "dcc",
    compactConversation: true,
    observeScale: (_el, _cb) => {
      observed = true;
      return () => {
        cleaned = true;
      };
    },
    toolbar: ({ compact, depth }) =>
      React.createElement("span", { "data-testid": "room-toolbar" }, `${compact}:${depth}`),
    notices: React.createElement("div", { "data-testid": "host-notice" }, "Reconnected"),
    history: ({ compact }) => React.createElement("div", null, `history:${compact}`),
    children: ({ depth }) => React.createElement("div", null, `chat:${depth}`),
  });

  assert.equal(observed, true);
  assert.ok(container.querySelector('[data-testid="room-toolbar"]'));
  assert.ok(container.querySelector('[data-testid="host-notice"]'));
  assert.equal(container.querySelector(".av-agent-workspace").getAttribute("data-notice"), "true");
  assert.ok(container.querySelector(".av-agent-history-toggle"));

  unmount();
  assert.equal(cleaned, true);
});

test("composingKey detects WebView2 IME 229 and matchingTargets bounds each group separately", () => {
  assert.equal(composingKey({ isComposing: true, keyCode: 13 }), true);
  assert.equal(composingKey({ isComposing: false, keyCode: 229 }), true);
  assert.equal(composingKey({ isComposing: false, keyCode: 13 }), false);

  const manyHistory = Array.from({ length: 24 }, (_, i) => ({
    id: `hist-${i}`,
    label: `Session ${i}`,
    group: "History",
  }));
  const liveInstances = [
    { id: "maya-1", label: "Maya 2025", group: "Live DCC" },
    { id: "blender-1", label: "Blender 4.3", group: "Live DCC" },
  ];
  const matched = matchingTargets([...manyHistory, ...liveInstances], "");
  assert.equal(matched.filter((m) => m.group === "History").length, 16);
  assert.equal(matched.filter((m) => m.group === "Live DCC").length, 2);
});

test("AgentThread forwards composerBehavior, composerContent, and sendContent cleanly", () => {
  const keys = [];
  const { container } = mount(AgentThread, {
    enabled: true,
    messages: [],
    onSend: async () => {},
    composerContent: React.createElement("div", { "data-testid": "custom-composer-slot" }, "Scene context"),
    sendContent: React.createElement("span", { "data-testid": "custom-send-glyph" }, "GO"),
    composerBehavior: {
      minRows: 1,
      maxRows: 4,
      enterKeyHint: "send",
      onKeyDown: (e) => keys.push(e.key),
    },
  });

  assert.ok(container.querySelector('[data-testid="custom-composer-slot"]'));
  assert.ok(container.querySelector('[data-testid="custom-send-glyph"]'));
  const textarea = container.querySelector("textarea");
  assert.equal(textarea.getAttribute("enterkeyhint"), "send");
  act(() => {
    textarea.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  assert.deepEqual(keys, ["Escape"]);

  const pop = composerLayout(324, 180, 96, 178, 52);
  assert.equal(pop.size, "small");
  assert.equal(pop.hint, "none");
  assert.ok(pop.menuHeight >= 40);
});
