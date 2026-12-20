import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act } from "react";
import { mount } from "./dom.mjs";
import { AgentInstallPanel } from "../dist/agent-install-panel.js";

test("AgentInstallPanel renders host-owned runtime state and keeps native resolution visible", () => {
  const events = [];
  const { container } = mount(AgentInstallPanel, {
    tools: [
      {
        id: "codex",
        name: "Codex",
        summary: "Use the existing local runtime when it is available.",
        status: "installed",
        statusDetail: "Native runtime is ready for this session.",
        runtime: {
          selectedSource: "native",
          options: [
            { source: "vx", state: "available" },
            {
              source: "native",
              state: "detected",
              configuration: "preserved",
              authentication: "signed-in",
              commandAvailability: "available",
            },
          ],
        },
        command: "codex",
        commandAvailability: "available",
        capabilities: { canRecheck: true, canCopyCommand: true, canSelectRuntime: true },
      },
      {
        id: "claude",
        name: "Claude Code",
        status: "missing-dependency",
        statusDetail: "Node.js and npm are required.",
        dependencies: [
          { id: "node", name: "Node.js", source: "vx", status: "missing" },
          { id: "npm", name: "npm", source: "vx", status: "missing" },
        ],
        installCommand: "vx install claude-code",
        commandAvailability: "new-terminal",
        environmentNotice: { kind: "path-not-configured", detail: "Available in a new terminal." },
        capabilities: {
          canInstall: true,
          canCopyCommand: true,
          canOpenOfficialDownload: true,
          canRecheck: true,
          canReportFeedback: true,
        },
      },
    ],
    onAction: (action) => events.push(action),
  });

  assert.equal(container.querySelectorAll('[data-testid="agent-install-tool"]').length, 2);
  assert.equal(container.querySelectorAll('[data-tool-id="codex"] [role="radio"]')[0]?.getAttribute("data-testid"), "runtime-native");
  assert.equal(container.querySelector('[data-tool-id="codex"] [data-testid="runtime-native"][aria-checked="true"]') !== null, true);
  assert.match(container.textContent, /preserved/i);
  assert.match(container.textContent, /Node\.js/);
  assert.match(container.textContent, /new terminal/i);
  assert.equal(container.querySelectorAll("a[href]").length, 0);

  act(() => container.querySelector('[data-tool-id="claude"] [data-testid="action-install"]').click());
  act(() => container.querySelector('[data-tool-id="claude"] [data-testid="action-copy-install-command"]').click());
  act(() => container.querySelector('[data-tool-id="claude"] [data-testid="action-open-official-download"]').click());

  assert.deepEqual(events, [
    { type: "install", toolId: "claude" },
    { type: "copy-install-command", toolId: "claude" },
    { type: "open-official-download", toolId: "claude" },
  ]);
});

test("AgentInstallPanel forwards retry, login, runtime selection, recheck, and feedback actions", () => {
  const events = [];
  const { container } = mount(AgentInstallPanel, {
    tools: [
      {
        id: "workbuddy",
        name: "WorkBuddy",
        status: "install-failed",
        errorDetail: "The host could not complete the installation.",
        runtime: {
          selectedSource: "vx",
          options: [
            { source: "native", state: "invalid", configuration: "invalid" },
            { source: "vx", state: "available" },
          ],
        },
        command: "workbuddy",
        commandAvailability: "unavailable",
        capabilities: {
          canRetry: true,
          canRecheck: true,
          canSelectRuntime: true,
          canCopyCommand: true,
          canReportFeedback: true,
        },
      },
      {
        id: "claude",
        name: "Claude Code",
        status: "login-required",
        capabilities: { canOpenLogin: true, canRecheck: true },
      },
    ],
    onAction: (action) => events.push(action),
  });

  const workbuddy = container.querySelector('[data-tool-id="workbuddy"]');
  act(() => workbuddy.querySelector('[data-testid="action-retry-install"]').click());
  act(() => workbuddy.querySelector('[data-testid="action-recheck"]').click());
  act(() => workbuddy.querySelector('[data-testid="runtime-native"]').click());
  act(() => workbuddy.querySelector('[data-testid="action-copy-command"]').click());
  act(() => workbuddy.querySelector('[data-testid="action-report-feedback"]').click());
  act(() => container.querySelector('[data-tool-id="claude"] [data-testid="action-open-login"]').click());

  assert.deepEqual(events, [
    { type: "retry-install", toolId: "workbuddy" },
    { type: "recheck", toolId: "workbuddy" },
    { type: "select-native", toolId: "workbuddy" },
    { type: "copy-command", toolId: "workbuddy" },
    { type: "report-feedback", toolId: "workbuddy" },
    { type: "open-login", toolId: "claude" },
  ]);
  assert.equal(workbuddy.querySelector('[data-testid="runtime-native"]').getAttribute("aria-checked"), "false");
  assert.equal(workbuddy.querySelector('[data-testid="runtime-vx"]').getAttribute("aria-checked"), "true");
});

test("AgentInstallPanel reflects controlled progress and status changes without mutating host state", () => {
  const tool = {
    id: "cue",
    name: "CueMesh",
    status: "installing",
    progress: 42,
    statusDetail: "Preparing the VX dependency bundle.",
    dependencies: [{ id: "node", name: "Node.js", source: "vx", status: "installing" }],
    capabilities: { canRecheck: false },
  };
  const { container, render } = mount(AgentInstallPanel, { tools: [tool] });

  assert.equal(container.querySelector('[role="progressbar"]').getAttribute("aria-valuenow"), "42");
  assert.equal(container.querySelector('[data-testid="action-recheck"]'), null);
  assert.match(container.textContent, /Preparing the VX dependency bundle/);

  render({
    tools: [{
      ...tool,
      status: "installed",
      progress: undefined,
      statusDetail: "VX runtime is ready.",
      command: "cue-mesh",
      commandAvailability: "available",
      capabilities: { canRecheck: true, canCopyCommand: true },
    }],
  });

  assert.equal(container.querySelector('[role="progressbar"]'), null);
  assert.equal(container.querySelector('[data-status="installed"]') !== null, true);
  assert.match(container.textContent, /VX runtime is ready/);
  assert.match(container.textContent, /Available/);
});

test("AgentInstallPanel provides an accessible empty state", () => {
  const { container } = mount(AgentInstallPanel, { tools: [] });
  assert.equal(container.querySelector('[data-testid="agent-install-panel"]') !== null, true);
  assert.match(container.textContent, /No tools were provided/);
  assert.equal(container.querySelectorAll("button").length, 0);
});
