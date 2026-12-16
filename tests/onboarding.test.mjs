import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act } from "react";
import { input, mount, window } from "./dom.mjs";
import {
  AgentCoachPopover,
  AgentDccDiscoveryPanel,
  AgentInstallerProgressShell,
  AgentOnboardingChecklist,
  AgentOnboardingWizard,
  AgentStudioDeployPanel,
  AgentWhatsNewModal,
  buildSilentInstallCommand,
  isSafeOnboardingUrl,
} from "../dist/onboarding.js";
import { AgentOverlayProvider } from "../dist/index.js";

test("isSafeOnboardingUrl permits http/https only and buildSilentInstallCommand formats studio flags", () => {
  assert.equal(isSafeOnboardingUrl("https://example.com/download"), true);
  assert.equal(isSafeOnboardingUrl("javascript:alert(1)"), false);

  const cmd = buildSilentInstallCommand({
    installerBinary: "dcc-buddy-setup.exe",
    targetOs: "windows",
    scope: "machine",
    silent: true,
    noLaunchAfterInstall: true,
    includeAdapters: ["maya", "blender"],
    bundleOutputPath: "C:\\Studio Deploy\\bundle.zip",
    discoveryPolicyPath: "dcc-discovery.json",
    cuemeshContextUrl: "https://cuemesh.studio.internal",
  });

  assert.ok(cmd.includes("--silent"));
  assert.ok(cmd.includes("--scope=machine"));
  assert.ok(cmd.includes('--bundle="C:\\Studio Deploy\\bundle.zip"'));
  assert.ok(cmd.includes("--discovery-policy=dcc-discovery.json"));
  assert.ok(cmd.includes("--cuemesh-url=https://cuemesh.studio.internal"));
  assert.ok(cmd.includes("--adapters=maya,blender"));
  assert.ok(cmd.includes("--no-launch"));
});

test("AgentDccDiscoveryPanel separates running processes, adds custom studio rules, and saves Global DCC Discovery Prompt", async () => {
  const events = [];
  const { container } = mount(AgentDccDiscoveryPanel, {
    discovered: [
      {
        id: "maya-live",
        app: "maya",
        displayName: "Autodesk Maya",
        version: "2025",
        status: "running",
        detectionSource: "live_process",
        processId: 4412,
        windowTitle: "hero_rig_v08.ma - Maya 2025",
      },
      {
        id: "blender-inst",
        app: "blender",
        displayName: "Blender",
        version: "4.3",
        status: "installed",
        detectionSource: "standard_path",
        executablePath: "C:\\Program Files\\Blender Foundation\\Blender 4.3\\blender.exe",
      },
      {
        id: "houdini-miss",
        app: "houdini",
        displayName: "SideFX Houdini",
        status: "missing",
        downloadUrl: "https://www.sidefx.com/download/",
      },
    ],
    policy: {
      autoDetectRunningProcesses: true,
      autoDetectInstalledApps: true,
      customRules: [
        {
          id: "r-1",
          name: "Rez Maya",
          dccApp: "maya",
          kind: "command",
          value: "rez-env maya-2025 -- which mayapy",
        },
      ],
      globalDiscoveryPrompt: "",
    },
    onConfigureMcp: (dcc) => events.push(["configureMcp", dcc.id]),
    onOpenUrl: (url) => events.push(["openUrl", url]),
    onSavePolicy: (pol) => events.push(["savePolicy", pol]),
    onTestRule: (rule) => events.push(["testRule", rule.id]),
  });

  // Zero <a href> host safety
  assert.equal(container.querySelectorAll("a[href]").length, 0);

  // 1-click Configure MCP on live running Maya
  act(() => {
    container.querySelector('[data-testid="btn-configure-mcp-maya-live"]').click();
  });
  assert.deepEqual(events.at(-1), ["configureMcp", "maya-live"]);

  // Test existing custom studio rule
  const testBtn = [...container.querySelectorAll('[data-rule-id="r-1"] button')].find(
    (b) => b.textContent === "Test",
  );
  act(() => {
    testBtn.click();
  });
  assert.deepEqual(events.at(-1), ["testRule", "r-1"]);

  // Add new studio custom discovery rule
  const form = container.querySelector('[data-testid="add-discovery-rule-form"]');
  const inputs = form.querySelectorAll("input");
  input(inputs[0], "ShotGrid Nuke Launcher");
  input(inputs[1], "nuke");
  input(inputs[2], "studio-launch --dcc nuke --print-exe");
  await act(async () => {
    form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
  });
  assert.equal(events.at(-1)[0], "savePolicy");
  assert.equal(events.at(-1)[1].customRules.length, 2);

  // Update Global DCC Discovery Prompt & save
  const promptArea = container.querySelector('[data-testid="global-dcc-discovery-prompt"]');
  input(promptArea, "Use studio-which <dcc> when default Windows registry probes miss.");
  await act(async () => {
    container.querySelector('[data-testid="btn-save-discovery-policy"]').click();
  });
  assert.equal(events.at(-1)[0], "savePolicy");
  assert.ok(events.at(-1)[1].globalDiscoveryPrompt.includes("studio-which"));
});

test("AgentOnboardingWizard walks 4 steps, notifies overlay occlusion, and completes cleanly", () => {
  const occlusion = [];
  const completed = [];
  function Harness() {
    return React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occ, count) => occlusion.push([occ, count]) },
      React.createElement(AgentOnboardingWizard, {
        open: true,
        workspaceModes: [
          { id: "minimal", title: "Minimal Assistant", description: "Focused personal workflow", badge: "Recommended" },
          { id: "worktree", title: "Multi-Project Worktrees", description: "Parallel branches & agents" },
        ],
        platforms: [
          { id: "codex", displayName: "Codex", available: true, discoveredSessionCount: 14 },
          { id: "claude", displayName: "Claude Code", available: false, downloadUrl: "https://claude.ai/download" },
        ],
        onComplete: (res) => completed.push(res),
      }),
    );
  }

  const { container } = mount(Harness);
  assert.deepEqual(occlusion.at(-1), [true, 1]);
  assert.equal(container.querySelectorAll("a[href]").length, 0);

  // Select second mode and step through all 4 steps
  act(() => {
    container.querySelector('[data-mode-id="worktree"]').click();
  });
  for (let i = 0; i < 3; i++) {
    act(() => {
      container.querySelector('[data-testid="btn-onboarding-next"]').click();
    });
  }
  act(() => {
    container.querySelector('[data-testid="btn-onboarding-finish"]').click();
  });
  assert.equal(completed.length, 1);
  assert.equal(completed[0].workspaceModeId, "worktree");
  assert.equal(completed[0].approvalPolicy, "cautious");
});

test("AgentWhatsNewModal switches highlights, degrades to official download, and toggles changelog", () => {
  const events = [];
  const { container } = mount(AgentWhatsNewModal, {
    open: true,
    releases: [
      {
        version: "0.4.0",
        highlights: [
          {
            id: "h-1",
            category: "Work Tracker",
            title: "Linear-grade Work Board",
            badge: "NEW",
            summary: "Manage issues, PRs, and subagents in one workspace.",
            bullets: ["Structured query filter", "Two-step external sync"],
            ctaLabel: "Open Work Board",
          },
          {
            id: "h-2",
            category: "DCC",
            title: "Maya Live Bridge",
            summary: "Attach to live Maya sessions automatically.",
            bullets: ["Zero manual port setup"],
            requiresAvailable: false,
            downloadUrl: "https://example.com/maya-bridge",
          },
        ],
        changelogMarkdown: "## v0.4.0\n- Added Work Tracker and Studio Deploy",
      },
    ],
    onTryHighlight: (h) => events.push(["try", h.id]),
    onOpenUrl: (u) => events.push(["download", u]),
    onClose: () => events.push(["close"]),
  });

  assert.equal(container.querySelectorAll("a[href]").length, 0);
  const tryBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Open Work Board");
  act(() => {
    tryBtn.click();
  });
  assert.deepEqual(events.at(-1), ["try", "h-1"]);

  // Select second highlight -> degrades CTA to Official Download
  const options = container.querySelectorAll('[role="option"]');
  act(() => {
    options[1].click();
  });
  const dlBtn = container.querySelector('button[role="link"]');
  assert.ok(dlBtn);
  act(() => {
    dlBtn.click();
  });
  assert.deepEqual(events.at(-1), ["download", "https://example.com/maya-bridge"]);

  // Toggle Changelog tab
  const changelogBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Changelog");
  act(() => {
    changelogBtn.click();
  });
  assert.ok(container.querySelector('[data-testid="whats-new-changelog"]').textContent?.includes("v0.4.0"));
});

test("AgentCoachPopover, AgentOnboardingChecklist, AgentStudioDeployPanel, and AgentInstallerProgressShell work cleanly", async () => {
  const events = [];

  // Coach popover
  const { container: coachEl } = mount(AgentCoachPopover, {
    open: true,
    steps: [
      { id: "s1", title: "Split pane", body: "Inspect workers side-by-side.", actionLabel: "Open Split", onAction: () => events.push(["coachAction"]) },
      { id: "s2", title: "Done", body: "All set." },
    ],
    currentIndex: 0,
    onChangeIndex: (i) => events.push(["coachStep", i]),
    onDismiss: () => events.push(["coachDismiss"]),
  });
  act(() => {
    [...coachEl.querySelectorAll("button")].find((b) => b.textContent === "Open Split").click();
  });
  assert.deepEqual(events.slice(-2), [["coachAction"], ["coachStep", 1]]);

  // Checklist footer-pill
  const { container: checkEl } = mount(AgentOnboardingChecklist, {
    variant: "footer-pill",
    items: [
      { id: "1", label: "Connect DCC", completed: true },
      { id: "2", label: "Create issue", completed: false },
    ],
    onOpenWizard: () => events.push(["reopenWizard"]),
  });
  assert.ok(checkEl.textContent?.includes("1/2"));
  act(() => {
    checkEl.querySelector('[data-testid="onboarding-checklist-footer-pill"]').click();
  });
  assert.deepEqual(events.at(-1), ["reopenWizard"]);

  // Studio deploy panel
  const { container: deployEl } = mount(AgentStudioDeployPanel, {
    availableAdapters: [
      { id: "maya", label: "Maya" },
      { id: "blender", label: "Blender" },
    ],
    onBuildBundle: (cfg) => events.push(["buildBundle", cfg.scope]),
    onCopyCommand: (cmd) => events.push(["copyCmd", cmd]),
  });
  assert.ok(deployEl.querySelector('[data-testid="silent-install-command"]').textContent?.includes("--silent"));
  await act(async () => {
    deployEl.querySelector('[data-testid="btn-build-studio-bundle"]').click();
  });
  assert.deepEqual(events.at(-1), ["buildBundle", "machine"]);

  // Custom Rust installer progress shell
  const { container: instEl } = mount(AgentInstallerProgressShell, {
    appName: "DCC Buddy",
    version: "0.4.0",
    phase: "done",
    progressPercent: 100,
    steps: [{ id: "extract", label: "Unpack Studio Bundle", status: "done" }],
    logs: ["Verified SHA-256 checksum", "Registered Maya MCP bridge"],
    onLaunch: () => events.push(["launch"]),
  });
  assert.equal(instEl.querySelector('[role="progressbar"]').getAttribute("aria-valuenow"), "100");
  act(() => {
    instEl.querySelector('[data-testid="btn-installer-launch"]').click();
  });
  assert.deepEqual(events.at(-1), ["launch"]);
});
