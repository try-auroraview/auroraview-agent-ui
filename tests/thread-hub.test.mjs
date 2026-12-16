import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act } from "react";
import { input, mount, window } from "./dom.mjs";
import {
  AgentCommandPalette,
  AgentEnginePicker,
  AgentFederatedThreadHub,
  AgentInstanceGroupList,
  AgentStatusFooterBar,
} from "../dist/thread-hub.js";
import { AgentOverlayProvider } from "../dist/index.js";

test("AgentFederatedThreadHub groups by project, filters platforms, renames aliases, and dispatches import/continue", () => {
  const events = [];
  const { container } = mount(AgentFederatedThreadHub, {
    threads: [
      {
        id: "t-1",
        title: "Build Maya shoulder corrective",
        platform: "codex",
        origin: "discovered",
        projectDir: "/repos/hero-rig",
        gitBranch: "feat/clavicle",
        worktreePath: "/wt/hero-rig-clavicle",
        running: true,
      },
      {
        id: "t-2",
        title: "Verify StageCut spotlight preset",
        platform: "cuemesh",
        origin: "native",
        projectDir: "/repos/stagecut",
        gitBranch: "main",
      },
      {
        id: "t-3",
        title: "Investigate WorkBuddy queue sync",
        platform: "workbuddy",
        origin: "discovered",
        projectDir: "/repos/hero-rig",
      },
    ],
    projectAliases: { "/repos/stagecut": "StageCut Studio" },
    onSelectThread: (t) => events.push(["select", t.id]),
    onImportThread: (t) => events.push(["import", t.id]),
    onContinueThread: (t) => events.push(["continue", t.id]),
    onRenameProjectAlias: (dir, alias) => events.push(["rename", dir, alias]),
  });

  assert.equal(container.querySelectorAll("a[href]").length, 0);
  assert.ok(container.textContent?.includes("StageCut Studio"));
  assert.ok(container.textContent?.includes("feat/clavicle"));

  // Filter by platform "codex"
  const codexTab = [...container.querySelectorAll('[role="tab"]')].find((t) =>
    t.textContent?.includes("codex"),
  );
  act(() => {
    codexTab.click();
  });
  assert.equal(container.querySelectorAll(".av-agent-hub-row").length, 1);

  // Trigger Continue on discovered thread
  const contBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Continue");
  act(() => {
    contBtn.click();
  });
  assert.deepEqual(events.at(-1), ["continue", "t-1"]);

  // Rename project alias
  act(() => {
    container.querySelector('[data-testid="btn-rename-project-hero-rig"]').click();
  });
  const aliasInput = container.querySelector('input[aria-label="Project alias"]');
  input(aliasInput, "Hero Rigging");
  act(() => {
    aliasInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.deepEqual(events.at(-1), ["rename", "/repos/hero-rig", "Hero Rigging"]);
});

test("AgentInstanceGroupList collapses multi-instance apps, keeps single apps flat, and pins embedded host", () => {
  const events = [];
  const { container } = mount(AgentInstanceGroupList, {
    activeHostInstanceId: "maya-host",
    instances: [
      { id: "maya-host", dccApp: "maya", displayName: "Maya", instanceLabel: "Maya 2025", scene: "shot_010.ma", port: 18801, online: true },
      { id: "st-1", dccApp: "speedtree", displayName: "SpeedTree", instanceLabel: "ST #1", scene: "oak_hero.spm", port: 18812, online: true },
      { id: "st-2", dccApp: "speedtree", displayName: "SpeedTree", instanceLabel: "ST #2", scene: "pine_lod0.spm", port: 18813, online: false },
      { id: "bl-1", dccApp: "blender", displayName: "Blender", instanceLabel: "Blender 4.3", scene: "prop.blend", port: 18820, online: true },
    ],
    onSelectInstance: (inst) => events.push(inst.id),
  });

  // Active host pinned at top
  assert.ok(container.querySelector('[data-active-host="true"][data-instance-id="maya-host"]'));
  // Single Blender instance rendered flat
  assert.ok(container.querySelector('[data-instance-id="bl-1"]'));
  // SpeedTree grouped with count 2 and collapsed by default
  const stGroup = container.querySelector('[data-instance-group="speedtree"]');
  assert.ok(stGroup);
  assert.equal(stGroup.querySelector('[data-instance-id="st-1"]'), null);

  // Expand SpeedTree group and select oak_hero.spm
  act(() => {
    stGroup.querySelector("button").click();
  });
  const st1 = stGroup.querySelector('[data-instance-id="st-1"]');
  assert.ok(st1);
  assert.ok(st1.textContent?.includes("oak_hero.spm"));
  act(() => {
    st1.click();
  });
  assert.equal(events.at(-1), "st-1");
});

test("AgentEnginePicker selects engine/model/effort and degrades unavailable provider to official download", () => {
  const events = [];
  let current = { providerId: "codex", modelId: "gpt-5.4", effort: "medium", openMode: "chat" };
  const providers = [
    {
      id: "codex",
      displayName: "Codex",
      available: true,
      models: [
        { id: "gpt-5.4", label: "GPT-5.4", badge: "1M" },
        { id: "gpt-6.1-terra", label: "GPT-6.1 Terra", badge: "CUA" },
      ],
    },
    {
      id: "claude-code",
      displayName: "Claude Code",
      available: false,
      models: [],
      downloadUrl: "https://claude.ai/download",
    },
  ];

  const { container, render } = mount(AgentEnginePicker, {
    providers,
    value: current,
    onChange: (next) => {
      current = next;
      events.push(["change", next]);
    },
    onOpenUrl: (url) => events.push(["download", url]),
  });

  assert.equal(container.querySelectorAll("a[href]").length, 0);
  act(() => {
    container.querySelector('[data-effort="high"]').click();
  });
  assert.equal(current.effort, "high");

  // Switch to unavailable provider -> shows Official Download link button
  render({
    providers,
    value: { ...current, providerId: "claude-code" },
    onChange: (next) => {
      current = next;
    },
    onOpenUrl: (url) => events.push(["download", url]),
  });
  const dlBtn = container.querySelector('button[role="link"]');
  assert.ok(dlBtn);
  act(() => {
    dlBtn.click();
  });
  assert.deepEqual(events.at(-1), ["download", "https://claude.ai/download"]);
});

test("AgentCommandPalette filters commands with keyboard navigation and notifies overlay occlusion", () => {
  const events = [];
  function Harness() {
    return React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occ) => events.push(["occlusion", occ]) },
      React.createElement(AgentCommandPalette, {
        open: true,
        items: [
          { id: "c1", section: "Actions", label: "Create Work Item", shortcut: "C", onSelect: () => events.push(["run", "c1"]) },
          { id: "c2", section: "DCC", label: "Attach Maya 2025 Viewport", onSelect: () => events.push(["run", "c2"]) },
        ],
        onClose: () => events.push(["close"]),
      }),
    );
  }

  const { container } = mount(Harness);
  assert.deepEqual(events[0], ["occlusion", true]);

  const searchInput = container.querySelector('input[aria-label="Command search"]');
  input(searchInput, "maya");
  assert.equal(container.querySelectorAll('[role="option"]').length, 1);

  act(() => {
    searchInput.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  assert.deepEqual(events.slice(-2), [["close"], ["run", "c2"]]);
});

test("AgentStatusFooterBar renders quotas, branch, needs-you count, and dispatches callbacks", () => {
  const events = [];
  const { container } = mount(AgentStatusFooterBar, {
    contextLabel: "studio-prod",
    daemonOnline: true,
    activeBranch: "feat/thread-hub",
    quotas: [
      { id: "codex", label: "Codex", displayValue: "89%", tone: "warn" },
      { id: "deepseek", label: "DeepSeek", displayValue: "$390.88" },
    ],
    runningWorkersCount: 2,
    needsYouCount: 3,
    onSelectContext: () => events.push("context"),
    onSelectQuota: (q) => events.push(`quota:${q.id}`),
    onOpenNeedsYou: () => events.push("needs_you"),
    onOpenCommandPalette: () => events.push("cmdk"),
  });

  assert.ok(container.textContent?.includes("studio-prod"));
  assert.ok(container.textContent?.includes("89%"));
  assert.ok(container.textContent?.includes("Workers 2"));

  act(() => {
    container.querySelector('[data-quota-id="codex"]').click();
    container.querySelector('[data-testid="btn-footer-needs-you"]').click();
    container.querySelector('[data-testid="btn-footer-cmdk"]').click();
  });
  assert.deepEqual(events, ["quota:codex", "needs_you", "cmdk"]);
});
