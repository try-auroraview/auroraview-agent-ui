import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mount } from "./dom.mjs";
import { AgentTranscript } from "../dist/transcript.js";
import {
  AGENT_TRANSCRIPT_LIMITS,
  AGENT_TRANSCRIPT_SCHEMA,
  applyJsonPatch,
  authorizeMcpToolCall,
  createTranscriptState,
  isSafeTranscriptUrl,
  projectTranscriptMessages,
  projectTranscriptTimeline,
  reduceTranscriptBatch,
  reduceTranscriptEvent,
} from "../dist/transcript-model.js";
import {
  TRANSCRIPT_PROTOCOL_FIXTURE,
  createTranscriptFixtureEvents,
} from "../dist/transcript-fixture.js";

const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
};

test("shared fixture produces deterministic final state across live, reconnect, duplicate, and stale replay", () => {
  const { sessionId, events, replayEvents, defaultCapabilities, expectedFinalSummary, reconnectCursor } =
    TRANSCRIPT_PROTOCOL_FIXTURE;

  const live = reduceTranscriptBatch(createTranscriptState(sessionId), events, defaultCapabilities);
  assert.equal(live.reconnectCursor, reconnectCursor);
  assert.equal(live.lastCursor, reconnectCursor);
  assert.equal(live.duplicateCount, 0);
  assert.equal(live.staleCount, 0);

  const afterReplay = reduceTranscriptBatch(live, replayEvents, defaultCapabilities);
  assert.equal(afterReplay.appliedCount, expectedFinalSummary.appliedCount);
  assert.equal(afterReplay.duplicateCount, expectedFinalSummary.duplicateCount);
  assert.equal(afterReplay.staleCount, expectedFinalSummary.staleCount);
  assert.equal(afterReplay.lastCursor, expectedFinalSummary.lastCursor);
  assert.equal(afterReplay.reconnectCursor, expectedFinalSummary.lastCursor);
  assert.equal(afterReplay.status, "completed");
  assert.equal(afterReplay.sharedState.scene.fps, expectedFinalSummary.sceneFps);
  assert.equal(afterReplay.sharedState.scene.activeLayer, expectedFinalSummary.activeLayer);
  assert.deepEqual(afterReplay.sharedState.checks, ["normals", "uv-overlap"]);
  assert.equal(Object.hasOwn(afterReplay.sharedState, "tempDraft"), false);

  // Stale chunk must never leak into the assistant message text.
  const assistant = afterReplay.blocks.find((b) => b.kind === "text" && b.id === "msg-asst-1");
  assert.ok(assistant);
  assert.equal(assistant.streaming, false);
  assert.doesNotMatch(assistant.content, /STALE_CHUNK_MUST_NOT_APPEAR/);
  assert.match(assistant.content, /Timeline Audit/);

  // Re-running the full batch in one pass yields the exact same transcript & state.
  const onePass = reduceTranscriptBatch(
    createTranscriptState(sessionId),
    createTranscriptFixtureEvents(true),
    defaultCapabilities,
  );
  assert.deepEqual(onePass.blocks, afterReplay.blocks);
  assert.deepEqual(onePass.sharedState, afterReplay.sharedState);
});

test("applyJsonPatch applies RFC 6902 subset safely and blocks prototype pollution", () => {
  const base = { scene: { fps: 24 }, tags: ["a"] };
  const ok = applyJsonPatch(base, [
    { op: "replace", path: "/scene/fps", value: 60 },
    { op: "add", path: "/tags/-", value: "b" },
    { op: "remove", path: "/tags/0" },
  ]);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.value, { scene: { fps: 60 }, tags: ["b"] });
  assert.equal(base.scene.fps, 24, "input must not be mutated");

  for (const dangerous of ["/__proto__/polluted", "/constructor/prototype/polluted", "/scene/__proto__/x"]) {
    const blocked = applyJsonPatch(base, [{ op: "add", path: dangerous, value: true }]);
    assert.equal(blocked.ok, false, `expected patch rejection for ${dangerous}`);
  }
});

test("disabled marker capability renders historical markers read-only without revival", () => {
  const state = reduceTranscriptBatch(
    createTranscriptState("sess-marker"),
    createTranscriptFixtureEvents(true),
    TRANSCRIPT_PROTOCOL_FIXTURE.disabledMarkerCapabilities,
  );
  const marker = state.blocks.find((b) => b.kind === "marker");
  assert.ok(marker);
  assert.equal(marker.historicalReadOnly, true);
  assert.equal(marker.status, "historical-readonly");

  const { container } = mount(AgentTranscript, {
    state,
    capabilities: TRANSCRIPT_PROTOCOL_FIXTURE.disabledMarkerCapabilities,
    showProvenance: true,
  });
  const el = container.querySelector('[data-block-kind="marker"]');
  assert.ok(el);
  assert.equal(el.getAttribute("data-readonly"), "true");
  assert.match(el.textContent, /Historical \(read-only\)/);
  assert.match(el.textContent, /without revival/i);
  assert.equal(el.querySelectorAll("button, input, select, textarea, a[href]").length, 0);
});

test("unsupported events and disabled capabilities produce typed visible fallbacks", () => {
  const base = reduceTranscriptBatch(
    createTranscriptState("sess-unsupported"),
    TRANSCRIPT_PROTOCOL_FIXTURE.events,
    { ...TRANSCRIPT_PROTOCOL_FIXTURE.defaultCapabilities, audio: false, mcpApps: false },
  );
  const unsupported = base.blocks.filter((b) => b.kind === "unsupported");
  const rawTypes = unsupported.map((u) => u.rawType);
  assert.ok(rawTypes.includes("CUSTOM_FUTURE_WIDGET"));
  assert.ok(rawTypes.includes("ATTACHMENT_ADDED"));
  assert.ok(rawTypes.includes("MCP_APP_ATTACHED"));

  const malformed = reduceTranscriptEvent(base, {
    schema: "other.schema/v99",
    type: "FUTURE_ENVELOPE",
    eventId: "ev-future-schema",
    cursor: 99,
  });
  assert.ok(malformed.blocks.some((b) => b.kind === "unsupported" && b.rawType === "FUTURE_ENVELOPE"));

  const html = renderToStaticMarkup(React.createElement(AgentTranscript, {
    state: malformed,
    capabilities: { ...TRANSCRIPT_PROTOCOL_FIXTURE.defaultCapabilities, audio: false, mcpApps: false },
  }));
  assert.match(html, /CUSTOM_FUTURE_WIDGET/);
  assert.match(html, /FUTURE_ENVELOPE/);
});

test("authorizeMcpToolCall enforces capability flag and explicit allowlist", () => {
  assert.equal(authorizeMcpToolCall({ name: "scene_read_stats" }, { mcpApps: false, mcpToolCalls: true, allowedMcpTools: ["scene_read_stats"] }).allowed, false);
  assert.equal(authorizeMcpToolCall({ name: "scene_read_stats" }, { mcpApps: true, mcpToolCalls: false, allowedMcpTools: ["scene_read_stats"] }).allowed, false);
  assert.equal(authorizeMcpToolCall({ name: "scene_delete_all" }, TRANSCRIPT_PROTOCOL_FIXTURE.defaultCapabilities).allowed, false);
  assert.equal(authorizeMcpToolCall({ name: "scene_read_stats" }, TRANSCRIPT_PROTOCOL_FIXTURE.defaultCapabilities).allowed, true);
});

test("unsafe attachment media URLs are stripped and never rendered", () => {
  assert.equal(isSafeTranscriptUrl("/fixtures/turntable.wav"), true);
  assert.equal(isSafeTranscriptUrl("https://example.com/a.wav"), true);
  assert.equal(isSafeTranscriptUrl("javascript:alert(1)"), false);
  assert.equal(isSafeTranscriptUrl("data:audio/wav;base64,AAAA"), false);

  const state = reduceTranscriptEvent(createTranscriptState("sess-url"), {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "ATTACHMENT_ADDED",
    eventId: "ev-bad-audio",
    cursor: 1,
    attachment: { id: "a1", name: "evil.wav", kind: "audio", mediaUrl: "javascript:alert(1)" },
  });
  const block = state.blocks[0];
  assert.equal(block.kind, "attachment");
  assert.equal(block.attachment.mediaUrl, undefined);
});

test("AgentTranscript renders accessible rich transcript, toggles shared state, and blocks raw HTML/links", async () => {
  const state = reduceTranscriptBatch(
    createTranscriptState(TRANSCRIPT_PROTOCOL_FIXTURE.sessionId),
    createTranscriptFixtureEvents(true),
    TRANSCRIPT_PROTOCOL_FIXTURE.defaultCapabilities,
  );
  const injected = reduceTranscriptEvent(state, {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TEXT_MESSAGE_START",
    eventId: "ev-xss",
    cursor: 26,
    messageId: "msg-xss",
    role: "assistant",
    content: "<script>alert(1)</script> [bad](javascript:alert(2)) [docs](https://example.com/docs)",
  });

  const { container } = mount(AgentTranscript, {
    state: injected,
    capabilities: TRANSCRIPT_PROTOCOL_FIXTURE.defaultCapabilities,
    showProvenance: true,
    showStateInspector: true,
    showTimeline: true,
  });
  await settle();

  assert.equal(container.querySelector("script"), null);
  assert.equal(container.querySelectorAll("a[href]").length, 0);
  assert.equal(container.querySelector('[role="log"]')?.getAttribute("aria-live"), "polite");
  assert.match(container.textContent, /Cursor: 26/);
  assert.match(container.textContent, /Duplicates ignored: 1/);
  assert.match(container.textContent, /Stale ignored: 1/);
  assert.ok(container.querySelector("audio[controls]"));

  const inspectorBtn = [...container.querySelectorAll("button")].find((b) => /Shared state/i.test(b.textContent ?? ""));
  assert.ok(inspectorBtn);
  assert.equal(inspectorBtn.getAttribute("aria-expanded"), "false");
  await act(async () => inspectorBtn.click());
  assert.equal(inspectorBtn.getAttribute("aria-expanded"), "true");
  assert.match(container.querySelector('[data-testid="transcript-shared-state"]')?.textContent ?? "", /final-beauty/);

  const messages = projectTranscriptMessages(state);
  assert.equal(messages.length, 2);
  assert.equal(messages[1].activities.length, 2);
  const timeline = projectTranscriptTimeline(state);
  assert.equal(timeline.length, 1);
  assert.equal(timeline[0].status, "completed");
});

test("unsupported schema events obey duplicate and stale cursor filtering", () => {
  const initial = reduceTranscriptEvent(createTranscriptState("sess-schema"), {
    schema: "other.schema/v99",
    type: "FUTURE_ENVELOPE",
    eventId: "ev-foreign-1",
    cursor: 10,
    id: "blk-foreign",
    summary: "original",
  });
  assert.equal(initial.appliedCount, 1);
  assert.equal(initial.lastCursor, 10);
  assert.equal(initial.blocks.length, 1);

  const duplicate = reduceTranscriptEvent(initial, {
    schema: "other.schema/v99",
    type: "FUTURE_ENVELOPE",
    eventId: "ev-foreign-1",
    cursor: 11,
    id: "blk-foreign",
    summary: "duplicate-overwrite",
  });
  assert.equal(duplicate.duplicateCount, 1);
  assert.equal(duplicate.appliedCount, 1);
  assert.equal(duplicate.lastCursor, 10);
  assert.equal(duplicate.blocks[0].summary, "original");

  const stale = reduceTranscriptEvent(duplicate, {
    schema: "other.schema/v99",
    type: "FUTURE_ENVELOPE",
    eventId: "ev-foreign-stale",
    cursor: 9,
    id: "blk-foreign",
    summary: "stale-overwrite",
  });
  assert.equal(stale.staleCount, 1);
  assert.equal(stale.appliedCount, 1);
  assert.equal(stale.lastCursor, 10);
  assert.equal(stale.blocks.length, 1);
  assert.equal(stale.blocks[0].summary, "original");
});

test("capabilities.markdown === false renders plain-text fallback without Markdown parsing", () => {
  const raw = "# Heading\n\n**bold** and `code`";
  const state = reduceTranscriptEvent(createTranscriptState("sess-md-off"), {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TEXT_MESSAGE_START",
    eventId: "ev-md-off",
    cursor: 1,
    messageId: "msg-plain",
    role: "assistant",
    content: raw,
  });

  let customCalled = false;
  const { container } = mount(AgentTranscript, {
    state,
    capabilities: { markdown: false },
    renderMarkdown: () => {
      customCalled = true;
      return React.createElement("strong", null, "should-not-render");
    },
  });
  assert.equal(customCalled, false);

  const fallback = container.querySelector(".av-tr-md-fallback");
  assert.ok(fallback);
  assert.equal(fallback.textContent, raw);
  const body = container.querySelector(".av-tr-msg-body");
  assert.equal(body.querySelectorAll("h1, strong, code, em, p").length, 0);
});

test("reduceTranscriptBatch appends explicit error when truncating oversized batches", () => {
  const limit = AGENT_TRANSCRIPT_LIMITS.eventsPerBatch;
  const makeEvents = (count) =>
    Array.from({ length: count }, (_, idx) => ({
      schema: AGENT_TRANSCRIPT_SCHEMA,
      type: "TEXT_MESSAGE_CONTENT",
      eventId: `ev-batch-${idx + 1}`,
      cursor: idx + 1,
      messageId: "msg-batch",
      delta: "x",
    }));

  const exact = reduceTranscriptBatch(createTranscriptState("sess-exact"), makeEvents(limit));
  assert.equal(exact.appliedCount, limit);
  assert.equal(exact.lastCursor, limit);
  assert.equal(exact.errors.length, 0);

  const overflow = reduceTranscriptBatch(createTranscriptState("sess-overflow"), makeEvents(limit + 5));
  assert.equal(overflow.appliedCount, limit);
  assert.equal(overflow.lastCursor, limit);
  assert.equal(overflow.errors.length, 1);
  assert.match(overflow.errors[0], new RegExp(`${limit}`));
  assert.match(overflow.errors[0], /5/);
});

test("AgentTranscript uses composite kind:id keys so blocks sharing an id do not warn", () => {
  const state = reduceTranscriptBatch(createTranscriptState("sess-keys"), [
    {
      schema: AGENT_TRANSCRIPT_SCHEMA,
      type: "TEXT_MESSAGE_START",
      eventId: "ev-k-1",
      cursor: 1,
      messageId: "shared-id",
      role: "assistant",
      content: "hello",
    },
    {
      schema: AGENT_TRANSCRIPT_SCHEMA,
      type: "STRUCTURED_DATA",
      eventId: "ev-k-2",
      cursor: 2,
      id: "shared-id",
      title: "Shared",
      value: { ok: true },
    },
  ]);

  const errors = [];
  const origError = console.error;
  console.error = (...args) => {
    errors.push(args.map(String).join(" "));
  };
  try {
    const { container } = mount(AgentTranscript, { state });
    assert.ok(container.querySelector('[data-turn-anchor="shared-id"]'));
    assert.ok(container.querySelector('[data-block-kind="json"]'));
  } finally {
    console.error = origError;
  }
  assert.equal(errors.some((msg) => /same key|duplicate key/i.test(msg)), false, errors.join("\n"));
});
