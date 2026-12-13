import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act } from "react";
import { input, mount, window } from "./dom.mjs";
import {
  AgentAuthGate,
  AgentMarketplaceCatalog,
  AgentMcpServerCard,
  AgentMcpServerList,
  AgentPermissionMatrix,
} from "../dist/marketplace.js";

function pressKey(target, key, opts = {}) {
  act(() => {
    target.dispatchEvent(
      new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts }),
    );
  });
}

/* -------------------------------------------------------------------------- */
/* 1. AgentMarketplaceCatalog                                                 */
/* -------------------------------------------------------------------------- */

const sampleCatalogItems = [
  {
    id: "maya-rig",
    name: "Maya Rigging Suite",
    summary: "Automated biped and quadruped rigging tools.",
    description: "Full production rigging assistant with IK/FK switch builders and joint validation.",
    kind: "plugin",
    category: "Rigging",
    version: "2.4.0",
    publisher: "Aurora Studio",
    downloads: 14200,
    state: "installed",
    runtimeStatus: "live",
    verified: true,
    bundledSkills: ["biped-guide", "$fk-ik-bake"],
    mcpServers: ["dcc-mcp-maya"],
    tryPrompts: [
      "Build a biped spine rig on selected joints",
      "Check skin weights for >4 influences",
    ],
    tags: ["maya", "rigging"],
  },
  {
    id: "usd-validator",
    name: "USD Scene Validator",
    summary: "Audit stage layers, schemas, and asset paths.",
    kind: "skill",
    category: "Pipeline",
    version: "1.1.0",
    publisher: "Pixar Tools",
    downloads: 850,
    state: "available",
    runtimeStatus: "idle",
  },
  {
    id: "blender-mcp",
    name: "Blender Bridge MCP",
    summary: "Live viewport and mesh ops over stdio.",
    kind: "mcp",
    category: "DCC Bridges",
    version: "0.9.2",
    publisher: "Community",
    downloads: 3250,
    state: "update_available",
    runtimeStatus: "error",
    monogram: "BL",
  },
  {
    id: "lookdev-agent",
    name: "Lookdev Assistant",
    summary: "Shader calibration and turntable lighting.",
    kind: "agent",
    category: "Pipeline",
    version: "1.0.0",
    state: "disabled",
  },
  {
    id: "houdini-fx",
    name: "Houdini FX Pack",
    summary: "Pyro and RBD shelf presets.",
    kind: "plugin",
    category: "Rigging",
    version: "3.0.0",
    state: "installing",
  },
];

test("AgentMarketplaceCatalog filters by scope, category, search, and dispatches card actions", () => {
  const events = [];
  const { container } = mount(AgentMarketplaceCatalog, {
    items: sampleCatalogItems,
    onInstall: (item) => events.push(["install", item.id]),
    onUpdate: (item) => events.push(["update", item.id]),
    onToggleEnabled: (item, enabled) => events.push(["toggle", item.id, enabled]),
  });

  // Auto-derived unique categories: All + Rigging, Pipeline, DCC Bridges
  const categoryPills = [...container.querySelectorAll(".av-agent-mkt-category-pill")];
  assert.deepEqual(
    categoryPills.map((p) => p.textContent),
    ["All", "Rigging", "Pipeline", "DCC Bridges"],
  );

  // Scope tabs counts: All (5), Installed (3: installed + update_available + disabled), Updates (1)
  const scopeTabs = [...container.querySelectorAll('[role="tab"]')];
  assert.deepEqual(
    scopeTabs.map((t) => t.textContent),
    ["All (5)", "Installed (3)", "Updates (1)"],
  );

  // Host-safety: zero <a href>
  assert.equal(container.querySelectorAll("a[href]").length, 0);

  // Primary card action buttons without opening detail view
  const installBtn = container.querySelector('[data-item-id="usd-validator"] .av-agent-mkt-card-actions button');
  assert.equal(installBtn.textContent, "Install");
  act(() => installBtn.click());

  const updateBtn = container.querySelector('[data-item-id="blender-mcp"] .av-agent-mkt-card-actions button');
  assert.equal(updateBtn.textContent, "Update");
  act(() => updateBtn.click());

  const enableBtn = container.querySelector('[data-item-id="lookdev-agent"] .av-agent-mkt-card-actions button');
  assert.equal(enableBtn.textContent, "Enable");
  act(() => enableBtn.click());

  const installingBtn = container.querySelector('[data-item-id="houdini-fx"] .av-agent-mkt-card-actions button');
  assert.equal(installingBtn.textContent, "Installing…");
  assert.equal(installingBtn.disabled, true);

  assert.deepEqual(events, [
    ["install", "usd-validator"],
    ["update", "blender-mcp"],
    ["toggle", "lookdev-agent", true],
  ]);
  // Still on grid view (action buttons did not open detail view)
  assert.equal(container.querySelector(".av-agent-mkt-detail"), null);

  // Filter by Updates scope
  act(() => scopeTabs[2].click());
  assert.deepEqual(
    [...container.querySelectorAll(".av-agent-mkt-card")].map((c) => c.dataset.itemId),
    ["blender-mcp"],
  );

  // Back to All scope + filter by category Pipeline
  act(() => scopeTabs[0].click());
  const pipelinePill = categoryPills.find((p) => p.dataset.category === "Pipeline");
  act(() => pipelinePill.click());
  assert.deepEqual(
    [...container.querySelectorAll(".av-agent-mkt-card")].map((c) => c.dataset.itemId),
    ["usd-validator", "lookdev-agent"],
  );

  // Search query filtering + empty state
  const searchInput = container.querySelector('input[type="search"]');
  input(searchInput, "turntable");
  assert.deepEqual(
    [...container.querySelectorAll(".av-agent-mkt-card")].map((c) => c.dataset.itemId),
    ["lookdev-agent"],
  );

  input(searchInput, "does-not-exist");
  assert.equal(container.querySelectorAll(".av-agent-mkt-card").length, 0);
  assert.ok(container.querySelector('[role="status"]').textContent.includes("No matching items"));
});

test("AgentMarketplaceCatalog opens inline breadcrumb detail view, fires Try-It prompts, and supports controlled selection", () => {
  const events = [];
  const { container, render } = mount(AgentMarketplaceCatalog, {
    items: sampleCatalogItems,
    onSelectItem: (id) => events.push(["select", id]),
    onTryPrompt: (prompt, item) => events.push(["try", item.id, prompt]),
    onConfigure: (item) => events.push(["configure", item.id]),
    onUninstall: (item) => events.push(["uninstall", item.id]),
    onToggleEnabled: (item, enabled) => events.push(["toggle", item.id, enabled]),
  });

  // Click card to open uncontrolled inline detail view
  act(() => container.querySelector('[data-item-id="maya-rig"] .av-agent-mkt-card-open').click());
  assert.ok(container.querySelector(".av-agent-mkt-detail"));
  assert.equal(container.querySelector(".av-agent-mkt-crumb-current").textContent, "Maya Rigging Suite");
  assert.ok(container.querySelector(".av-agent-mkt-breadcrumb").textContent.includes("Catalog"));

  // Bundled $skill chips & mounted MCP servers
  const skillChips = [...container.querySelectorAll(".av-agent-mkt-skill-chip")].map((el) => el.textContent);
  assert.deepEqual(skillChips, ["$biped-guide", "$fk-ik-bake"]);
  const mcpChips = [...container.querySelectorAll(".av-agent-mkt-mcp-chip")].map((el) => el.textContent);
  assert.deepEqual(mcpChips, ["dcc-mcp-maya"]);

  // Clickable Try-It prompt row
  const tryButtons = [...container.querySelectorAll(".av-agent-mkt-try-row")];
  assert.equal(tryButtons.length, 2);
  act(() => tryButtons[0].click());

  // Configure & Uninstall buttons
  const detailActions = [...container.querySelectorAll(".av-agent-mkt-detail-actions button")];
  act(() => detailActions.find((b) => b.textContent === "Configure").click());
  act(() => detailActions.find((b) => b.textContent === "Uninstall").click());

  // Back button closes detail view
  act(() => container.querySelector(".av-agent-mkt-back-btn").click());
  assert.equal(container.querySelector(".av-agent-mkt-detail"), null);

  assert.deepEqual(events, [
    ["select", "maya-rig"],
    ["try", "maya-rig", "Build a biped spine rig on selected joints"],
    ["configure", "maya-rig"],
    ["uninstall", "maya-rig"],
    ["select", null],
  ]);

  // Controlled selectedId overrides internal state
  render({ items: sampleCatalogItems, selectedId: "usd-validator", onSelectItem: (id) => events.push(["ctrl", id]) });
  assert.equal(container.querySelector(".av-agent-mkt-crumb-current").textContent, "USD Scene Validator");
  act(() => container.querySelector(".av-agent-mkt-crumb-btn").click());
  assert.deepEqual(events[events.length - 1], ["ctrl", null]);
});

/* -------------------------------------------------------------------------- */
/* 2. AgentAuthGate                                                           */
/* -------------------------------------------------------------------------- */

test("AgentAuthGate renders runtime readiness, auth phases, account switcher, and zero credential fields", () => {
  const events = [];
  const accounts = [
    { id: "acc-work", label: "Work Studio", email: "artist@studio.dev", badge: "Pro" },
    { id: "acc-personal", label: "Personal", email: "me@example.com" },
  ];

  const { container, render } = mount(AgentAuthGate, {
    providerName: "GitHub Copilot",
    runtimeStage: "starting",
    phase: "signed_out",
    scopeSummary: "read:user, repo:status",
    onSignIn: () => events.push(["signIn"]),
    onCancelSignIn: () => events.push(["cancel"]),
    onSignOut: () => events.push(["signOut"]),
    onSwitchAccount: (id) => events.push(["switch", id]),
    onRetry: () => events.push(["retry"]),
  });

  // Zero password inputs or anchors
  assert.equal(container.querySelectorAll('input[type="password"], input, a[href]').length, 0);
  assert.ok(container.textContent.includes("Credentials and tokens remain in the host"));

  // Runtime not ready -> shows runtime stage banner & disables Sign in
  const runtimeBanner = container.querySelector(".av-agent-auth-runtime");
  assert.equal(runtimeBanner.dataset.stage, "starting");
  const signInBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Sign in");
  assert.equal(signInBtn.disabled, true);

  // Ready + signed_out -> enables Sign in
  render({
    providerName: "GitHub Copilot",
    runtimeStage: "ready",
    phase: "signed_out",
    onSignIn: () => events.push(["signIn"]),
  });
  assert.equal(container.querySelector(".av-agent-auth-runtime"), null);
  const readySignInBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Sign in");
  assert.equal(readySignInBtn.disabled, false);
  act(() => readySignInBtn.click());

  // signing_in -> Cancel button
  render({
    providerName: "GitHub Copilot",
    runtimeStage: "ready",
    phase: "signing_in",
    accounts,
    activeAccountId: "acc-work",
    onCancelSignIn: () => events.push(["cancel"]),
    onSwitchAccount: (id) => events.push(["switch", id]),
  });
  const cancelBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Cancel");
  act(() => cancelBtn.click());
  // Account buttons disabled during signing_in
  assert.equal(container.querySelector('[data-account-id="acc-personal"]').disabled, true);

  // connected -> account switching & Sign out
  render({
    providerName: "GitHub Copilot",
    runtimeStage: "ready",
    phase: "connected",
    accounts,
    activeAccountId: "acc-work",
    onSignOut: () => events.push(["signOut"]),
    onSwitchAccount: (id) => events.push(["switch", id]),
  });
  assert.equal(container.querySelector('[data-account-id="acc-work"]').getAttribute("aria-pressed"), "true");
  act(() => container.querySelector('[data-account-id="acc-personal"]').click());
  const signOutBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Sign out");
  act(() => signOutBtn.click());

  // error -> displays errorMessage, nextStepHint, and Retry
  render({
    providerName: "GitHub Copilot",
    runtimeStage: "ready",
    phase: "error",
    errorMessage: "OAuth callback timed out.",
    nextStepHint: "Check your browser popup blocker and retry.",
    onRetry: () => events.push(["retry"]),
  });
  assert.equal(container.querySelector('[role="alert"] .av-agent-auth-error-msg').textContent, "OAuth callback timed out.");
  assert.equal(container.querySelector(".av-agent-auth-hint").textContent, "Check your browser popup blocker and retry.");
  const retryBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Retry");
  act(() => retryBtn.click());

  assert.deepEqual(events, [
    ["signIn"],
    ["cancel"],
    ["switch", "acc-personal"],
    ["signOut"],
    ["retry"],
  ]);
});

/* -------------------------------------------------------------------------- */
/* 3. AgentPermissionMatrix                                                   */
/* -------------------------------------------------------------------------- */

test("AgentPermissionMatrix handles Allow/Ask/Deny changes, keyboard arrows, locked/unavailable, and Reset all", () => {
  const events = [];
  const entries = [
    {
      id: "fs-write",
      capability: "workspace.write",
      label: "Write Workspace Files",
      description: "Create and edit source files in the active project.",
      scope: "workspace",
      level: "prompt",
    },
    {
      id: "shell-exec",
      capability: "shell.exec",
      label: "Run Shell Commands",
      scope: "host",
      level: "denied",
      locked: true,
    },
    {
      id: "gpu-probe",
      capability: "gpu.cuda",
      label: "CUDA Profiling",
      level: "unavailable",
    },
  ];

  const { container } = mount(AgentPermissionMatrix, {
    title: "Tool Permissions",
    entries,
    onChangeLevel: (id, next) => events.push(["change", id, next]),
    onResetAll: () => events.push(["reset"]),
  });

  // Row 1: fs-write currently "prompt" (Ask)
  const fsRadios = [...container.querySelectorAll('[data-entry-id="fs-write"] [role="radio"]')];
  assert.equal(fsRadios.length, 3);
  assert.equal(fsRadios[1].getAttribute("aria-checked"), "true");

  act(() => fsRadios[0].click());
  pressKey(fsRadios[1], "ArrowRight");
  pressKey(fsRadios[1], "Home");

  // Row 2: locked -> all radios disabled
  const shellRadios = [...container.querySelectorAll('[data-entry-id="shell-exec"] [role="radio"]')];
  assert.ok(shellRadios.every((r) => r.disabled));
  assert.ok(container.querySelector('[data-entry-id="shell-exec"]').textContent.includes("Locked"));

  // Row 3: unavailable -> all radios disabled & none checked
  const gpuRadios = [...container.querySelectorAll('[data-entry-id="gpu-probe"] [role="radio"]')];
  assert.ok(gpuRadios.every((r) => r.disabled));
  assert.ok(gpuRadios.every((r) => r.getAttribute("aria-checked") === "false"));
  assert.ok(container.querySelector('[data-entry-id="gpu-probe"]').textContent.includes("Unavailable"));

  // Reset all button
  const resetBtn = [...container.querySelectorAll("button")].find((b) => b.textContent === "Reset all");
  act(() => resetBtn.click());

  assert.deepEqual(events, [
    ["change", "fs-write", "granted"],
    ["change", "fs-write", "denied"],
    ["change", "fs-write", "granted"],
    ["reset"],
  ]);
});

/* -------------------------------------------------------------------------- */
/* 4. AgentMcpServerList & AgentMcpServerCard                                 */
/* -------------------------------------------------------------------------- */

test("AgentMcpServerList renders statuses, OAuth Login CTA, expandable tool drawer, and host-safe endpoints", () => {
  const events = [];
  const servers = [
    {
      id: "sentry-mcp",
      name: "Sentry",
      transport: "http",
      endpoint: "https://sentry.internal/mcp",
      status: "needs_login",
      enabled: true,
      boundAgents: ["Debugger", "Triage"],
      tools: [
        { name: "list_issues", description: "Search open Sentry issues" },
        { name: "get_event", description: "Fetch event stacktrace" },
      ],
    },
    {
      id: "maya-mcp",
      name: "Maya Bridge",
      transport: "stdio",
      endpoint: "dcc-mcp-maya --stdio",
      status: "testing",
      enabled: true,
    },
    {
      id: "houdini-mcp",
      name: "Houdini Bridge",
      transport: "sse",
      endpoint: "http://127.0.0.1:9100/sse",
      status: "error",
      enabled: false,
      error: "Connection refused on port 9100",
    },
  ];

  const { container, render } = mount(AgentMcpServerList, {
    servers,
    onOAuthLogin: (srv) => events.push(["oauth", srv.id]),
    onTest: (srv) => events.push(["test", srv.id]),
    onToggle: (srv, enabled) => events.push(["toggle", srv.id, enabled]),
    onConfigure: (srv) => events.push(["configure", srv.id]),
    onSelectTool: (tool, srv) => events.push(["tool", srv.id, tool.name]),
  });

  // Zero <a href> even when HTTP endpoints are displayed
  assert.equal(container.querySelectorAll("a[href]").length, 0);
  assert.equal(container.querySelector(".av-agent-mcp-list-count").textContent, "3");

  // Sentry card: needs_login -> OAuth Login CTA
  const sentryCard = container.querySelector('[data-server-id="sentry-mcp"]');
  const oauthBtn = sentryCard.querySelector('[data-action="oauth-login"]');
  assert.equal(oauthBtn.textContent, "OAuth Login");
  act(() => oauthBtn.click());

  // Bound agent chips
  assert.deepEqual(
    [...sentryCard.querySelectorAll(".av-agent-mcp-agent-chip")].map((c) => c.textContent),
    ["Debugger", "Triage"],
  );

  // Expandable tool drawer
  const toolsToggle = sentryCard.querySelector(".av-agent-mcp-tools-toggle");
  assert.equal(toolsToggle.getAttribute("aria-expanded"), "false");
  assert.equal(sentryCard.querySelector(".av-agent-mcp-tools-drawer"), null);

  act(() => toolsToggle.click());
  assert.equal(toolsToggle.getAttribute("aria-expanded"), "true");
  const toolRows = [...sentryCard.querySelectorAll(".av-agent-mcp-tool-row")];
  assert.equal(toolRows.length, 2);
  act(() => toolRows[1].click());

  // Testing state disables Test button
  const mayaCard = container.querySelector('[data-server-id="maya-mcp"]');
  const testingBtn = [...mayaCard.querySelectorAll("button")].find((b) => b.textContent === "Testing…");
  assert.equal(testingBtn.disabled, true);
  assert.equal(testingBtn.getAttribute("aria-busy"), "true");

  // Error card shows alert and Enable button (since enabled: false)
  const houdiniCard = container.querySelector('[data-server-id="houdini-mcp"]');
  assert.equal(houdiniCard.querySelector('[role="alert"]').textContent, "Connection refused on port 9100");
  const enableBtn = [...houdiniCard.querySelectorAll("button")].find((b) => b.textContent === "Enable");
  act(() => enableBtn.click());

  assert.deepEqual(events, [
    ["oauth", "sentry-mcp"],
    ["tool", "sentry-mcp", "get_event"],
    ["toggle", "houdini-mcp", true],
  ]);

  // Empty server list state
  render({ servers: [] });
  assert.equal(container.querySelector('[role="status"]').textContent, "No MCP servers configured");
});

test("AgentMcpServerCard works standalone with localized labels", () => {
  const { container } = mount(AgentMcpServerCard, {
    server: {
      id: "local-fs",
      name: "Filesystem",
      transport: "stdio",
      status: "connected",
      tools: [{ name: "read_file" }],
    },
    defaultToolsExpanded: true,
    labels: {
      statusConnected: "Online",
      toolsToggle: "Available Tools",
    },
  });

  assert.equal(container.querySelector(".av-agent-mcp-status-text").textContent, "Online");
  assert.ok(container.querySelector(".av-agent-mcp-tools-toggle").textContent.includes("Available Tools (1)"));
  assert.equal(container.querySelector(".av-agent-mcp-tool-name").textContent, "read_file");
});
