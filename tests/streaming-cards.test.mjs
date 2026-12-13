import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mount } from "./dom.mjs";
import {
  AgentActivityDots,
  AgentCheckpointBar,
  AgentCitationPill,
  AgentPlanCard,
  AgentReasoningCard,
  AgentSourcesCard,
  AgentStreamingCard,
  AgentSubagentCard,
  AgentSubagentList,
  AgentTurnRecoveryCard,
} from "../dist/streaming-cards.js";

test("AgentActivityDots renders variants, decorative default, and accessible status label", () => {
  const { container, render } = mount(AgentActivityDots, {});
  const root = container.querySelector(".av-agent-dots");
  assert.ok(root);
  assert.equal(root.getAttribute("data-variant"), "regular");
  assert.equal(root.getAttribute("aria-hidden"), "true");
  assert.equal(root.querySelectorAll(".av-agent-dot").length, 3);

  render({ variant: "typing", label: "Assistant is typing" });
  assert.equal(root.getAttribute("data-variant"), "typing");
  assert.equal(root.getAttribute("role"), "status");
  assert.equal(root.getAttribute("aria-label"), "Assistant is typing");
  assert.equal(root.getAttribute("aria-hidden"), null);

  render({ variant: "compact" });
  assert.equal(root.getAttribute("data-variant"), "compact");
});

test("AgentStreamingCard handles streaming/done states, clamped progressbar, collapse toggle, and slots", () => {
  const toggled = [];
  const { container, render } = mount(AgentStreamingCard, {
    title: "Baking Ambient Occlusion",
    subtitle: "hero_character.fbx",
    badge: "GPU",
    status: "streaming",
    streamingText: "Baking pass 1/4 <script>alert(1)</script>",
    smooth: false,
    elapsedMs: 4200,
    progress: 145,
    collapsible: true,
    defaultExpanded: true,
    onExpandedChange: (next) => toggled.push(next),
    headerActions: React.createElement("button", { type: "button", className: "custom-hdr-act" }, "Stop"),
    footer: React.createElement("span", { className: "custom-footer" }, "Output: /renders/ao.exr"),
    children: React.createElement("div", { className: "custom-child" }, "Ray count: 256"),
  });

  const card = container.querySelector(".av-agent-streaming-card");
  assert.equal(card.getAttribute("data-status"), "streaming");
  assert.equal(card.getAttribute("data-variant"), "card");
  assert.equal(card.getAttribute("data-active"), "true");
  assert.equal(card.getAttribute("aria-busy"), "true");

  // Progress bar clamps >100 to 100
  const bar = container.querySelector('[role="progressbar"]');
  assert.ok(bar);
  assert.equal(bar.getAttribute("aria-valuemin"), "0");
  assert.equal(bar.getAttribute("aria-valuemax"), "100");
  assert.equal(bar.getAttribute("aria-valuenow"), "100");

  // Escapes streaming text, renders elapsed duration, slots, and caret
  assert.equal(container.querySelector("script"), null);
  assert.match(container.textContent, /Baking pass 1\/4/);
  assert.match(container.textContent, /4\.2s/);
  assert.ok(container.querySelector(".av-agent-streaming-caret"));
  assert.ok(container.querySelector(".custom-hdr-act"));
  assert.ok(container.querySelector(".custom-child"));
  assert.ok(container.querySelector(".custom-footer"));

  // Header action button must NOT be nested inside collapse toggle button
  const toggleBtn = container.querySelector(".av-agent-streaming-toggle");
  assert.equal(toggleBtn.querySelector(".custom-hdr-act"), null);
  assert.equal(toggleBtn.getAttribute("aria-expanded"), "true");

  // Collapse hides body & footer and emits callback
  act(() => toggleBtn.click());
  assert.deepEqual(toggled, [false]);
  assert.equal(toggleBtn.getAttribute("aria-expanded"), "false");
  assert.equal(container.querySelector(".av-agent-streaming-body"), null);
  assert.equal(container.querySelector(".av-agent-streaming-footer"), null);

  // Re-expand and transition to done with negative progress clamped to 0
  act(() => toggleBtn.click());
  assert.deepEqual(toggled, [false, true]);
  render({
    title: "Baking Ambient Occlusion",
    status: "done",
    variant: "borderless",
    streamingText: "Finished baking AO map.",
    progress: -12,
    elapsedMs: 65_000,
    collapsible: true,
    expanded: true,
  });
  assert.equal(card.getAttribute("data-status"), "done");
  assert.equal(card.getAttribute("data-variant"), "borderless");
  assert.equal(card.getAttribute("data-active"), "false");
  assert.equal(container.querySelector(".av-agent-streaming-caret"), null);
  assert.equal(container.querySelector('[role="progressbar"]').getAttribute("aria-valuenow"), "0");
  assert.match(container.textContent, /1m 05s/);
});

test("AgentReasoningCard supports minimal, steps_only, expanded, hidden modes, elapsed formatting, and file callbacks", () => {
  const openedFiles = [];
  const steps = [
    {
      id: "st-1",
      kind: "search",
      label: "Locate shader graph",
      detail: "Matched 3 material files",
      status: "completed",
      durationMs: 320,
      filePath: "shaders/skin.osl",
    },
    {
      id: "st-2",
      kind: "command",
      label: "Validate normals",
      status: "failed",
      durationMs: 1400,
    },
  ];
  const baseProps = {
    content: "Inspecting tangent space mismatch across mirrored UVs.",
    steps,
    streaming: false,
    durationMs: 2400,
    tokenCount: 1280,
    onOpenFile: (filePath, step) => openedFiles.push([filePath, step.id]),
  };

  // minimal: collapsed by default, formatted "Thought for 2.4s"
  const { container, render } = mount(AgentReasoningCard, { ...baseProps, displayMode: "minimal" });
  const summaryBtn = container.querySelector(".av-agent-reasoning-summary");
  assert.ok(summaryBtn);
  assert.equal(summaryBtn.getAttribute("aria-expanded"), "false");
  assert.match(summaryBtn.textContent, /Thought for 2\.4s/);
  assert.match(summaryBtn.textContent, /2 steps/);
  assert.match(summaryBtn.textContent, /1,280 tokens/);
  assert.equal(container.querySelector(".av-agent-reasoning-body"), null);

  // Expanding minimal mode reveals steps + prose and allows clicking filePath
  act(() => summaryBtn.click());
  assert.equal(summaryBtn.getAttribute("aria-expanded"), "true");
  assert.match(container.textContent, /Inspecting tangent space mismatch/);
  assert.match(container.textContent, /Locate shader graph/);
  const fileBtn = container.querySelector("button.av-agent-reasoning-file");
  assert.ok(fileBtn);
  act(() => fileBtn.click());
  assert.deepEqual(openedFiles, [["shaders/skin.osl", "st-1"]]);

  // steps_only: shows steps WITHOUT raw thought prose
  render({ ...baseProps, displayMode: "steps_only" });
  assert.match(container.textContent, /Locate shader graph/);
  assert.equal(container.querySelector(".av-agent-reasoning-prose"), null);
  assert.doesNotMatch(container.textContent, /Inspecting tangent space mismatch/);

  // expanded: opens with steps AND prose, and streaming shows "Thinking…"
  render({ ...baseProps, displayMode: "expanded", streaming: true, durationMs: undefined });
  assert.equal(container.querySelector(".av-agent-reasoning-summary").getAttribute("aria-expanded"), "true");
  assert.match(container.querySelector(".av-agent-reasoning-headline").textContent, /Thinking…/);
  assert.ok(container.querySelector(".av-agent-reasoning-prose"));
  assert.equal(container.querySelector("a"), null);

  // hidden: renders nothing
  render({ ...baseProps, displayMode: "hidden" });
  assert.equal(container.children.length, 0);
});

test("AgentPlanCard computes progress, renders step states, and emits Approve/Reject/Edit/SelectStep callbacks", () => {
  const events = [];
  const steps = [
    { id: "p1", title: "Audit scene hierarchy", status: "done", badge: "Maya" },
    { id: "p2", title: "Rebuild UV layout", detail: "Unwrap mirrored shells", status: "in_progress" },
    { id: "p3", title: "Bake normal map", status: "pending" },
    { id: "p4", title: "Skip legacy LOD0", status: "skipped" },
    { id: "p5", title: "Export USD", status: "failed" },
  ];

  const { container, render } = mount(AgentPlanCard, {
    title: "Asset Cleanup Plan",
    summary: "Prepare hero prop for Unreal import.",
    steps,
    status: "awaiting_approval",
    collapsible: true,
    onApprovePlan: () => events.push("approve"),
    onRejectPlan: () => events.push("reject"),
    onEditPlan: () => events.push("edit"),
    onSelectStep: (step) => events.push(`step:${step.id}`),
  });

  // 1 done out of 5 -> 20%
  assert.match(container.querySelector(".av-agent-plan-counter").textContent, /1\s*\/\s*5/);
  const bar = container.querySelector('[role="progressbar"]');
  assert.equal(bar.getAttribute("aria-valuenow"), "20");

  // Verify all 5 step status attributes and animated ring for in_progress
  const stepItems = container.querySelectorAll(".av-agent-plan-step");
  assert.equal(stepItems.length, 5);
  assert.equal(stepItems[0].getAttribute("data-status"), "done");
  assert.equal(stepItems[1].getAttribute("data-status"), "in_progress");
  assert.ok(stepItems[1].querySelector(".av-agent-plan-ring"));
  assert.equal(stepItems[2].getAttribute("data-status"), "pending");
  assert.equal(stepItems[3].getAttribute("data-status"), "skipped");
  assert.equal(stepItems[4].getAttribute("data-status"), "failed");

  // Click step, edit, reject, approve
  act(() => stepItems[1].querySelector("button").click());
  const footerBtns = container.querySelectorAll(".av-agent-plan-actions button");
  assert.equal(footerBtns.length, 3);
  act(() => footerBtns[0].click()); // Edit
  act(() => footerBtns[1].click()); // Reject
  act(() => footerBtns[2].click()); // Approve
  assert.deepEqual(events, ["step:p2", "edit", "reject", "approve"]);

  // Submitting state disables buttons
  render({
    title: "Asset Cleanup Plan",
    steps,
    status: "awaiting_approval",
    submitting: true,
    onApprovePlan: () => events.push("should-not-fire"),
    onRejectPlan: () => events.push("should-not-fire"),
  });
  const disabledBtns = container.querySelectorAll(".av-agent-plan-actions button");
  assert.equal(disabledBtns[0].disabled, true);
  assert.equal(disabledBtns[1].disabled, true);
  assert.match(disabledBtns[1].textContent, /Submitting…/);
});

test("AgentSubagentList and AgentSubagentCard render role tones, pending approvals, and Inspect/Cancel/Return callbacks", () => {
  const inspected = [];
  const cancelled = [];
  let returned = 0;

  const items = [
    {
      id: "sub-rig",
      name: "Rigging Specialist",
      role: "Rig",
      roleTone: "rig",
      status: "running",
      currentAction: "Generating IK limb chains",
      summary: "Building biped control rig in Maya",
      elapsedMs: 12_400,
      pendingApprovalCount: 2,
    },
    {
      id: "sub-lookdev",
      name: "Lookdev Artist",
      role: "Lookdev",
      roleTone: "lookdev",
      status: "completed",
      summary: "Assigned ACEScg shader network",
      elapsedMs: 8_100,
    },
  ];

  const { container } = mount(AgentSubagentList, {
    title: "Active Swarm",
    items,
    onInspect: (item) => inspected.push(item.id),
    onCancel: (item) => cancelled.push(item.id),
    onReturnToParent: () => { returned += 1; },
  });

  const cards = container.querySelectorAll(".av-agent-subagent-card");
  assert.equal(cards.length, 2);
  assert.equal(cards[0].getAttribute("data-role-tone"), "rig");
  assert.equal(cards[0].getAttribute("data-status"), "running");
  assert.equal(cards[1].getAttribute("data-role-tone"), "lookdev");
  assert.equal(cards[1].getAttribute("data-status"), "completed");

  // Pending approval badge on first card only
  assert.match(cards[0].querySelector(".av-agent-subagent-approvals").textContent, /2 pending approval/);
  assert.equal(cards[1].querySelector(".av-agent-subagent-approvals"), null);

  // Completed card has Inspect only (no Cancel button); running card has both Inspect and Cancel
  const rigBtns = cards[0].querySelectorAll(".av-agent-subagent-btn");
  assert.equal(rigBtns.length, 2);
  const lookdevBtns = cards[1].querySelectorAll(".av-agent-subagent-btn");
  assert.equal(lookdevBtns.length, 1);

  act(() => rigBtns[0].click());
  act(() => rigBtns[1].click());
  act(() => lookdevBtns[0].click());
  act(() => container.querySelector(".av-agent-subagents-return").click());

  assert.deepEqual(inspected, ["sub-rig", "sub-lookdev"]);
  assert.deepEqual(cancelled, ["sub-rig"]);
  assert.equal(returned, 1);

  // Standalone AgentSubagentCard compact mode hides summary
  const { container: singleRoot } = mount(AgentSubagentCard, {
    item: items[0],
    compact: true,
  });
  assert.equal(singleRoot.querySelector(".av-agent-subagent-summary"), null);
  assert.ok(singleRoot.querySelector(".av-agent-subagent-action-text"));
});

test("AgentCitationPill and AgentSourcesCard forbid <a href>, block unsafe URLs, and emit valid source clicks", () => {
  const pillClicks = [];
  const { container: pillRoot, render: renderPill } = mount(AgentCitationPill, {
    index: 1,
    title: "USD Spec",
    onClick: () => pillClicks.push(1),
  });
  assert.equal(pillRoot.querySelector("a"), null);
  const pillBtn = pillRoot.querySelector("button.av-agent-citation-pill");
  assert.ok(pillBtn);
  assert.equal(pillBtn.textContent, "[1]");
  act(() => pillBtn.click());
  assert.deepEqual(pillClicks, [1]);

  // Without onClick, renders inert span
  renderPill({ index: 2, title: "Readonly" });
  assert.equal(pillRoot.querySelector("button"), null);
  assert.equal(pillRoot.querySelector("span.av-agent-citation-pill").textContent, "[2]");

  // AgentSourcesCard URL validation & zero <a href>
  const opened = [];
  const sources = [
    {
      id: "src-safe",
      index: 1,
      title: "OpenUSD Documentation",
      url: "https://openusd.org/release/index.html",
      snippet: "Universal Scene Description core concepts.",
      badge: "Docs",
    },
    {
      id: "src-js",
      index: 2,
      title: "Malicious JS Link",
      url: "javascript:alert(1)",
      snippet: "Should never open.",
    },
    {
      id: "src-data",
      index: 3,
      title: "Data URI Payload",
      url: "  DATA:text/html,<script>evil()</script>",
    },
    {
      id: "src-file",
      index: 4,
      title: "Local File Link",
      url: "file:///etc/passwd",
    },
    {
      id: "src-vb",
      index: 5,
      title: "VBScript Link",
      url: "vbscript:msgbox(1)",
    },
    {
      id: "src-obf",
      index: 6,
      title: "Control Char JS",
      url: "java\tscript:alert(2)",
    },
  ];

  const { container: srcRoot } = mount(AgentSourcesCard, {
    sources,
    onOpenSource: (source) => opened.push(source.id),
  });

  // Zero <a> tags in collapsed state
  assert.equal(srcRoot.querySelectorAll("a").length, 0);

  // Only the 1 valid source pill is a clickable button; all 5 unsafe sources are inert spans marked data-blocked
  const pillButtons = srcRoot.querySelectorAll("button.av-agent-source-pill");
  assert.equal(pillButtons.length, 1);
  assert.match(pillButtons[0].textContent, /openusd\.org/);
  const blockedPills = srcRoot.querySelectorAll('span.av-agent-source-pill[data-blocked="true"]');
  assert.equal(blockedPills.length, 5);

  // Clicking every pill (safe + blocked) only fires onOpenSource for the safe source
  act(() => {
    srcRoot.querySelectorAll(".av-agent-source-pill").forEach((el) => el.click());
  });
  assert.deepEqual(opened, ["src-safe"]);

  // Expand details list: still zero <a> tags, blocked entries show Blocked URL and no Open button
  act(() => srcRoot.querySelector(".av-agent-sources-toggle").click());
  assert.equal(srcRoot.querySelectorAll("a").length, 0);
  assert.equal(srcRoot.querySelectorAll(".av-agent-source-entry").length, 6);
  assert.equal(srcRoot.querySelectorAll("button.av-agent-source-open").length, 1);
  assert.equal(srcRoot.querySelectorAll(".av-agent-source-entry-blocked").length, 5);

  act(() => srcRoot.querySelector("button.av-agent-source-open").click());
  assert.deepEqual(opened, ["src-safe", "src-safe"]);
});

test("AgentCheckpointBar and AgentTurnRecoveryCard handle interactions and technical log disclosure", () => {
  const checkpointActions = [];
  const { container: cpRoot, render: renderCp } = mount(AgentCheckpointBar, {
    id: "chk-42",
    label: "Before rig rebuild",
    timestamp: new Date("2026-12-13T03:30:00Z"),
    fileCount: 3,
    summary: "Saved Maya scene and skin weights.",
    onCompare: (id) => checkpointActions.push(`compare:${id}`),
    onRestore: (id) => checkpointActions.push(`restore:${id}`),
  });

  assert.match(cpRoot.textContent, /Before rig rebuild/);
  assert.match(cpRoot.textContent, /3 files/);
  assert.ok(cpRoot.querySelector("time[datetime]"));
  assert.match(cpRoot.textContent, /Saved Maya scene/);

  const cpBtns = cpRoot.querySelectorAll(".av-agent-checkpoint-btn");
  assert.equal(cpBtns.length, 2);
  act(() => cpBtns[0].click());
  act(() => cpBtns[1].click());
  assert.deepEqual(checkpointActions, ["compare:chk-42", "restore:chk-42"]);

  // Restoring disables both buttons and updates Restore label
  renderCp({
    id: "chk-42",
    label: "Before rig rebuild",
    fileCount: 1,
    restoring: true,
    onCompare: () => checkpointActions.push("no"),
    onRestore: () => checkpointActions.push("no"),
  });
  assert.equal(cpRoot.querySelector(".av-agent-checkpoint-files").textContent, "1 file");
  assert.equal(cpRoot.querySelectorAll(".av-agent-checkpoint-btn")[0].disabled, true);
  assert.equal(cpRoot.querySelectorAll(".av-agent-checkpoint-btn")[1].disabled, true);
  assert.match(cpRoot.querySelectorAll(".av-agent-checkpoint-btn")[1].textContent, /Restoring…/);

  // AgentTurnRecoveryCard
  const recoveryActions = [];
  const { container: recRoot, render: renderRec } = mount(AgentTurnRecoveryCard, {
    title: "Gateway timeout",
    reason: "The DCC host stopped responding during mesh export.",
    hint: "Check Maya script editor for modal dialogs before retrying.",
    technicalDetails: "Error: ETIMEDOUT\n  at mcpCall (bridge.ts:88)\n<script>bad()</script>",
    onRetry: () => recoveryActions.push("retry"),
    onStartFresh: () => recoveryActions.push("fresh"),
  });

  const alertEl = recRoot.querySelector('[role="alert"]');
  assert.ok(alertEl);
  assert.match(alertEl.textContent, /Gateway timeout/);
  assert.match(alertEl.textContent, /stopped responding/);
  assert.match(alertEl.textContent, /modal dialogs/);
  assert.equal(recRoot.querySelector("script"), null);

  // Collapsible <details> containing <pre> technical log
  const details = recRoot.querySelector("details.av-agent-recovery-details");
  assert.ok(details);
  const pre = details.querySelector("pre.av-agent-recovery-log");
  assert.ok(pre);
  assert.match(pre.textContent, /ETIMEDOUT/);

  const recBtns = recRoot.querySelectorAll(".av-agent-recovery-btn");
  assert.equal(recBtns.length, 2);
  act(() => recBtns[0].click()); // Start fresh
  act(() => recBtns[1].click()); // Retry
  assert.deepEqual(recoveryActions, ["fresh", "retry"]);

  // Retrying disables controls and updates Retry label
  renderRec({
    reason: "Timed out",
    retrying: true,
    onRetry: () => recoveryActions.push("no"),
    onStartFresh: () => recoveryActions.push("no"),
  });
  assert.equal(recRoot.querySelector('[role="alert"]').getAttribute("aria-busy"), "true");
  assert.equal(recRoot.querySelectorAll(".av-agent-recovery-btn")[0].disabled, true);
  assert.equal(recRoot.querySelectorAll(".av-agent-recovery-btn")[1].disabled, true);
  assert.match(recRoot.querySelectorAll(".av-agent-recovery-btn")[1].textContent, /Retrying…/);
});

test("edge cases: live clock, localized reasoning labels, URL-less sources, string timestamps, and SSR", () => {
  // AgentStreamingCard liveClock displays initial 0.0s while running
  const { container: liveRoot } = mount(AgentStreamingCard, {
    title: "Live Shader Compile",
    status: "running",
    liveClock: true,
    clockKey: "compile-1",
    streamingText: "Compiling PTX kernel…",
  });
  assert.match(liveRoot.querySelector(".av-agent-streaming-elapsed").textContent, /0\.0s/);
  assert.match(liveRoot.textContent, /Compiling PTX kernel…/);

  // AgentReasoningCard default "Thought process" without duration & localized template
  const { container: reasonRoot, render: renderReason } = mount(AgentReasoningCard, {
    content: "Checked vertex count.",
    streaming: false,
  });
  assert.equal(reasonRoot.querySelector(".av-agent-reasoning-headline").textContent, "Thought process");
  renderReason({
    content: "Checked vertex count.",
    streaming: false,
    durationMs: 1500,
    labels: { thoughtFor: "思考用时 {duration}" },
  });
  assert.equal(reasonRoot.querySelector(".av-agent-reasoning-headline").textContent, "思考用时 1.5s");

  // AgentSourcesCard allows local grounded sources without url
  const openedLocal = [];
  const { container: localSrcRoot } = mount(AgentSourcesCard, {
    sources: [{ id: "local-doc", title: "Scene Manifest", host: "workspace" }],
    onOpenSource: (s) => openedLocal.push(s.id),
  });
  act(() => localSrcRoot.querySelector("button.av-agent-source-pill").click());
  assert.deepEqual(openedLocal, ["local-doc"]);

  // AgentCheckpointBar handles human string timestamp without invalid dateTime
  const { container: strTimeRoot } = mount(AgentCheckpointBar, {
    id: "chk-str",
    label: "Manual save",
    timestamp: "10:42 AM",
  });
  const timeEl = strTimeRoot.querySelector("time");
  assert.equal(timeEl.textContent, "10:42 AM");
  assert.equal(timeEl.getAttribute("datetime"), null);

  // SSR renderToStaticMarkup produces valid markup with zero <a> tags
  const html = renderToStaticMarkup(
    React.createElement(
      "div",
      null,
      React.createElement(AgentActivityDots, { variant: "typing", label: "Working" }),
      React.createElement(AgentStreamingCard, { title: "Stream", status: "done", streamingText: "OK" }),
      React.createElement(AgentReasoningCard, { content: "Trace", durationMs: 900, displayMode: "expanded" }),
      React.createElement(AgentPlanCard, { steps: [{ id: "s1", title: "Step 1", status: "done" }] }),
      React.createElement(AgentSubagentList, { items: [{ id: "a1", name: "Coder", roleTone: "code", status: "completed" }] }),
      React.createElement(AgentCitationPill, { index: 1, title: "Ref" }),
      React.createElement(AgentSourcesCard, { sources: [{ id: "s1", title: "Doc", url: "https://example.com" }], defaultExpanded: true }),
      React.createElement(AgentCheckpointBar, { id: "c1", label: "Saved", fileCount: 2 }),
      React.createElement(AgentTurnRecoveryCard, { reason: "Network dropped", technicalDetails: "ECONNRESET" }),
    ),
  );
  assert.doesNotMatch(html, /<a\b/i);
  assert.match(html, /av-agent-streaming-card/);
  assert.match(html, /av-agent-reasoning/);
  assert.match(html, /av-agent-plan-card/);
  assert.match(html, /av-agent-subagents/);
  assert.match(html, /av-agent-sources-card/);
  assert.match(html, /av-agent-checkpoint/);
  assert.match(html, /av-agent-recovery-card/);
});

