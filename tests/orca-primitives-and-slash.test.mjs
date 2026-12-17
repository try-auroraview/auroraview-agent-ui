import assert from "node:assert/strict";
import test from "node:test";
import React, { act } from "react";
import { input, mount, window } from "./dom.mjs";
import { AgentOverlayProvider } from "../dist/overlay-context.js";
import {
  AgentSlashCommandPalette,
  filterSlashCommands,
  matchExactSlashCommand,
  splitSlashHighlightSegments,
} from "../dist/composer-slash.js";
import { AgentComposerStatusTray } from "../dist/composer-status-tray.js";
import { AgentMultiEnginePicker } from "../dist/engine-picker.js";
import { AgentBotBootCard, AgentBotSidebarSection } from "../dist/bot-workspace.js";
import { buildGitHubIssueReportUrl, redactLocalPaths } from "../dist/error-report.js";

const SLASH_CMDS = [
  { id: "status", command: "status", title: "状态", description: "显示聊天 ID、上下文用量和速率限制", aliases: ["st"] },
  { id: "fast", command: "fast", title: "快速", description: "开启快速低延迟响应", aliases: ["st", "speed"], active: true },
  { id: "persistent", command: "persistent", title: "Persistent 模式", description: "持续处理长时间运行的任务", aliases: ["st", "goal"] },
];

test("filterSlashCommands ranks /st matches, highlights substrings, and matches exact slash input", () => {
  const segs = splitSlashHighlightSegments("Persistent 模式", "st");
  assert.deepEqual(segs, [
    { text: "Persi", matched: false },
    { text: "st", matched: true },
    { text: "ent 模式", matched: false },
  ]);

  const ranked = filterSlashCommands("st", SLASH_CMDS);
  assert.deepEqual(ranked.map((r) => r.item.id), ["status", "fast", "persistent"]);
  assert.equal(matchExactSlashCommand("/status", SLASH_CMDS)?.id, "status");
  assert.equal(matchExactSlashCommand("  /goal  ", SLASH_CMDS)?.id, "persistent");
  assert.equal(matchExactSlashCommand("check /status", SLASH_CMDS), null);
});

test("AgentSlashCommandPalette tracks overlay occlusion, renders highlights, and fires onSelect/onClose", () => {
  const occlusion = [];
  const selected = [];
  let closed = false;
  const items = filterSlashCommands("st", SLASH_CMDS);

  const { container } = mount(() =>
    React.createElement(
      AgentOverlayProvider,
      { onOcclusionChange: (occ, count) => occlusion.push([occ, count]) },
      React.createElement(AgentSlashCommandPalette, {
        open: true,
        items,
        onSelect: (item) => selected.push(item.id),
        onClose: () => {
          closed = true;
        },
      }),
    ),
  );

  assert.deepEqual(occlusion.at(-1), [true, 1]);
  assert.equal(container.querySelectorAll('[role="option"]').length, 3);
  assert.equal(container.querySelector(".av-agent-slash-match")?.textContent, "st");
  assert.ok(container.querySelector(".av-agent-slash-active-dot"));

  act(() => {
    container.querySelector('[data-slash-id="persistent"]').click();
  });
  assert.deepEqual(selected, ["persistent"]);

  act(() => {
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  assert.equal(closed, true);
});

test("AgentComposerStatusTray renders session ID, context budget, weekly progress bar, and quick toggles", () => {
  let fastToggled = 0;
  let persistentToggled = 0;
  let compacted = 0;
  let copiedId = "";

  const { container } = mount(() =>
    React.createElement(AgentComposerStatusTray, {
      open: true,
      sessionId: "01a281e8-7913-76b2-9c11-6ad7b905e69d",
      contextUsed: 67010,
      contextWindow: 828000,
      contextUsedPercent: 8,
      rateLimits: [{ label: "每周限额", usedPercent: 2, resetLabel: "重置时间：12月24日" }],
      fastMode: true,
      persistentMode: false,
      onClose: () => {},
      onCopySessionId: (id) => {
        copiedId = id;
      },
      onToggleFast: () => {
        fastToggled += 1;
      },
      onTogglePersistent: () => {
        persistentToggled += 1;
      },
      onCompact: () => {
        compacted += 1;
      },
    }),
  );

  assert.equal(
    container.querySelector('[data-slot="status-session-id"]')?.textContent,
    "01a281e8-7913-76b2-9c11-6ad7b905e69d",
  );
  assert.match(container.querySelector('[data-slot="status-context"]')?.textContent ?? "", /92%/);
  assert.equal(container.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow"), "98");

  act(() => {
    container.querySelector('[data-slot="status-copy-id"]').click();
    container.querySelector('[data-slot="status-fast-toggle"]').click();
    container.querySelector('[data-slot="status-persistent-toggle"]').click();
    container.querySelector('[data-slot="status-compact-btn"]').click();
  });

  assert.equal(copiedId, "01a281e8-7913-76b2-9c11-6ad7b905e69d");
  assert.equal(fastToggled, 1);
  assert.equal(persistentToggled, 1);
  assert.equal(compacted, 1);
});

test("AgentMultiEnginePicker switches providers, filters models, guards unsafe URLs, and emits changes", () => {
  const changes = [];
  const downloads = [];
  const providers = [
    {
      id: "cuemesh",
      name: "CueMesh",
      shortLabel: "C",
      installed: true,
      models: [
        { id: "sonnet-4.6", label: "Claude Sonnet 4.6" },
        { id: "gpt-5.4", label: "GPT-5.4 Codex", badge: "Fast" },
      ],
    },
    {
      id: "antigravity",
      name: "Antigravity",
      shortLabel: "A",
      installed: false,
      downloadUrl: "https://antigravity.google/download",
      models: [{ id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen" }],
    },
  ];

  const { container } = mount(() =>
    React.createElement(AgentMultiEnginePicker, {
      providers,
      selectedProviderId: "antigravity",
      selectedModelId: "gemini-4-hydrogen",
      selectedEffort: "high",
      onChange: (next) => changes.push(next),
      onOpenDownload: (url) => downloads.push(url),
    }),
  );

  // Zero <a href> security invariant
  assert.equal(container.querySelectorAll("a[href]").length, 0);
  assert.ok(container.querySelector('[data-slot="engine-picker-download-banner"]'));

  act(() => {
    container.querySelector('[data-slot="engine-picker-download-btn"]').click();
  });
  assert.deepEqual(downloads, ["https://antigravity.google/download"]);

  // Search across all providers
  const search = container.querySelector('[data-slot="engine-picker-search"]');
  input(search, "codex");
  assert.equal(container.querySelectorAll('[data-model-id]').length, 1);
  act(() => {
    container.querySelector('[data-model-id="gpt-5.4"]').click();
  });
  assert.deepEqual(changes.at(-1), { providerId: "cuemesh", modelId: "gpt-5.4", effort: "high" });
});

test("AgentBotSidebarSection and AgentBotBootCard render Orca Bots promo, active Main Chat subrow, and boot steps", () => {
  let created = 0;
  let skipped = 0;
  const selected = [];

  const empty = mount(() =>
    React.createElement(AgentBotSidebarSection, {
      bots: [],
      onSelectBot: () => {},
      onCreateBot: () => {
        created += 1;
      },
      onDismissPromo: () => {
        skipped += 1;
      },
    }),
  );

  assert.ok(empty.container.querySelector('[data-slot="bots-promo-card"]'));
  act(() => {
    empty.container.querySelector('[data-slot="bots-promo-create"]').click();
    empty.container.querySelector('[data-slot="bots-promo-skip"]').click();
  });
  assert.equal(created, 1);
  assert.equal(skipped, 1);

  const filled = mount(() =>
    React.createElement(
      "div",
      null,
      React.createElement(AgentBotSidebarSection, {
        bots: [{ id: "rig-bot", name: "Rig Master", status: "running", subtitle: "Checking skin weights" }],
        activeBotId: "rig-bot",
        onSelectBot: (b) => selected.push(b.id),
        onCreateBot: () => {},
      }),
      React.createElement(AgentBotBootCard, {
        botName: "Rig Master",
        engineLabel: "Antigravity",
        steps: [
          { id: "create", label: "Create bot", status: "done" },
          { id: "launch", label: "Start Antigravity", status: "done" },
          { id: "first", label: "First message", status: "active" },
        ],
      }),
    ),
  );

  assert.ok(filled.container.querySelector('[data-slot="bot-main-chat"]'));
  assert.equal(filled.container.querySelectorAll('[role="listitem"]').length, 3);
  act(() => {
    filled.container.querySelector('[data-bot-id="rig-bot"]').click();
  });
  assert.deepEqual(selected, ["rig-bot"]);
});

test("redactLocalPaths and buildGitHubIssueReportUrl scrub local usernames and reject invalid repo slugs", () => {
  assert.equal(
    redactLocalPaths("C:\\Users\\alice\\AppData\\file.ts /Users/bob/app.ts /home/charlie/x.ts"),
    "C:\\Users\\<user>\\AppData\\file.ts /Users/<user>/app.ts /home/<user>/x.ts",
  );

  assert.equal(buildGitHubIssueReportUrl({ repository: "javascript:alert(1)", title: "x" }), null);

  const url = buildGitHubIssueReportUrl({
    repository: "dcc-mcp/dcc-mcp-desktop",
    title: "React Error #300 on C:\\Users\\hallong\\work",
    summary: "Rendered more hooks than during the previous render",
    stack: "at MainWorkbench (C:\\Users\\hallong\\repo\\MainWorkbench.tsx:10:2)",
    environment: { version: "0.1.11", os: "windows" },
    labels: ["bug", "crash"],
  });
  assert.ok(url?.startsWith("https://github.com/dcc-mcp/dcc-mcp-desktop/issues/new?"));
  assert.ok(!url.includes("hallong"));
  assert.ok(url.includes("labels=bug%2Ccrash"));
});
