import assert from "node:assert/strict";
import { test } from "node:test";
import { act } from "react";
import { input, mount, window } from "./dom.mjs";
import {
  AgentSubagentHeaderControl,
  AgentSubagentSessionPane,
} from "../dist/subagents.js";
import {
  AgentInputModalityBadge,
  AgentVoiceModalityPill,
} from "../dist/composer-controls.js";
import { AgentThread } from "../dist/index.js";

test("AgentSubagentSessionPane renders model drift alert, tabs, and sends direct follow-ups", async () => {
  const events = [];
  const { container } = mount(AgentSubagentSessionPane, {
    worker: {
      sessionId: "sess-child-1",
      parentSessionId: "sess-main",
      agentId: "rig-qa",
      label: "Laplace",
      status: "running",
      runId: "run-88",
      requestedModel: "gpt-6.1-terra",
      requestedEffort: "high",
      actualModel: "gpt-4o-mini",
      modelVerified: false,
      worktreeBranch: "task/rig-qa",
    },
    messages: [
      { id: "m-1", role: "user", content: "Inspect clavicle skin weights", seq: 1 },
      { id: "m-2", role: "assistant", content: "Found 3 vertices with >4 influences.", seq: 2 },
    ],
    changes: [{ id: "ch-1", path: "rig/clavicle_weights.json", additions: 14, deletions: 2 }],
    sources: [{ id: "src-1", label: "Maya 2025 Viewport", kind: "dcc" }],
    onSendFollowup: (msg) => events.push(["followup", msg]),
    onCancel: () => events.push(["cancel"]),
    onSelectChange: (c) => events.push(["change", c.path]),
  });

  // Drift badge + alert rendered
  assert.ok(container.querySelector('[data-testid="subagent-model-drift-badge"]'));
  assert.ok(container.querySelector('[data-testid="subagent-drift-alert"]'));
  assert.equal(container.querySelectorAll("a[href]").length, 0);

  // Send follow-up
  const followInput = container.querySelector('[data-testid="subagent-followup-input-sess-child-1"]');
  input(followInput, "Re-normalize those 3 vertices");
  const form = followInput.closest("form");
  await act(async () => {
    form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  });
  assert.deepEqual(events.at(-1), ["followup", "Re-normalize those 3 vertices"]);

  // Switch to Changes tab and click file
  const changesTab = [...container.querySelectorAll('[role="tab"]')].find((t) =>
    t.textContent?.includes("Changes"),
  );
  act(() => {
    changesTab.click();
  });
  act(() => {
    container.querySelector(".av-agent-sub-worker-row").click();
  });
  assert.deepEqual(events.at(-1), ["change", "rig/clavicle_weights.json"]);

  // Cancel active worker
  const stopBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Stop");
  act(() => {
    stopBtn.click();
  });
  assert.deepEqual(events.at(-1), ["cancel"]);
});

test("AgentSubagentHeaderControl lists workers and spawns a new worker", async () => {
  const events = [];
  const { container } = mount(AgentSubagentHeaderControl, {
    workers: [
      {
        sessionId: "w-1",
        agentId: "lookdev",
        label: "Willow",
        status: "completed",
        requestedModel: "claude-sonnet",
        modelVerified: true,
      },
    ],
    availableAgents: [
      { id: "lookdev", name: "Lookdev Specialist" },
      { id: "rigging", name: "Rigging Specialist" },
    ],
    onOpenWorker: (w) => events.push(["open", w.sessionId]),
    onSpawnWorker: (draft) => events.push(["spawn", draft]),
  });

  act(() => {
    container.querySelector('[data-testid="btn-subagents-header"]').click();
  });
  act(() => {
    container.querySelector('[data-testid="btn-toggle-spawn-subagent"]').click();
  });

  const form = container.querySelector('[data-testid="spawn-subagent-form"]');
  assert.ok(form);
  const labelInput = form.querySelector('input[placeholder*="label" i]');
  const promptArea = form.querySelector("textarea");
  input(labelInput, "Euler");
  input(promptArea, "Audit shader texture paths");
  await act(async () => {
    form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  });
  assert.equal(events.at(-1)[0], "spawn");
  assert.equal(events.at(-1)[1].label, "Euler");
  assert.equal(events.at(-1)[1].instruction, "Audit shader texture paths");
});

test("AgentVoiceModalityPill, AgentInputModalityBadge, and AgentThread expose voice ASR metadata", () => {
  const events = [];
  const modality = {
    source: "voice_stt",
    sttEngine: "whisper-large-v3",
    locale: "zh-CN",
    confidence: 0.87,
    mayContainAsrTypos: true,
  };

  const { container: pillEl } = mount(AgentVoiceModalityPill, {
    modality,
    onToggleAsrAware: (v) => events.push(["asr", v]),
    onClear: () => events.push(["clear"]),
  });
  assert.ok(pillEl.textContent?.includes("Voice STT"));
  assert.ok(pillEl.textContent?.includes("87%"));
  act(() => {
    pillEl.querySelector(".av-agent-modality-toggle").click();
  });
  assert.deepEqual(events.at(-1), ["asr", false]);

  const { container: badgeEl } = mount(AgentInputModalityBadge, {
    modality: { source: "voice_live", locale: "en-US", mayContainAsrTypos: true },
  });
  assert.ok(badgeEl.textContent?.includes("Live Call"));
  assert.equal(badgeEl.querySelector(".av-agent-modality-badge").getAttribute("data-asr-aware"), "true");

  // Thread user message displays voice badge without affecting normal text messages
  const { container: threadEl } = mount(AgentThread, {
    enabled: true,
    onSend: async () => {},
    messages: [
      { id: "u-1", role: "user", content: "Export the hero rig", inputModality: modality },
      { id: "u-2", role: "user", content: "Normal typed message" },
    ],
  });
  assert.equal(threadEl.querySelectorAll(".av-agent-modality-badge").length, 1);
  assert.ok(threadEl.querySelector(".av-agent-modality-badge").textContent?.includes("Voice STT"));
});
