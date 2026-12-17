import assert from "node:assert/strict";
import { test } from "node:test";
import React, { act } from "react";
import { mount } from "./dom.mjs";
import {
  AgentDiagramBlock,
  layoutFlowchartDiagram,
  parseMermaidDiagram,
} from "../dist/diagrams.js";
import {
  AgentProjectSessionTree,
  buildProjectSessionTree,
} from "../dist/session-tree.js";
import {
  AgentFileArtifactCard,
  AgentSessionInspectorPanel,
  AgentTurnScrubberRail,
  AgentTurnTraceBar,
  detectFileArtifactKind,
} from "../dist/message-rich.js";

test("parseMermaidDiagram & AgentDiagramBlock render LR flowchart, sequenceDiagram, stateDiagram-v2 & toggle code/lightbox", () => {
  const flow = `flowchart LR
    GK["GuideKit<br/>引导引擎"] --> SW["第三方软件"]
    GK --> TR["企业培训系统"]
    GK --> OB["新手引导产品"]
    GK --> DB["DCC Buddy"]
    CUA["dcc-cua<br/>操作引擎"] --> DB
    MCP["DCC-MCP<br/>宿主能力"] --> DB
    AB["Agent Buddy<br/>助手框架"] --> DB
  `;
  const parsed = parseMermaidDiagram(flow);
  assert.equal(parsed?.kind, "flowchart");
  assert.equal(parsed.nodes.length, 8);
  assert.equal(parsed.edges.length, 7);

  const layout = layoutFlowchartDiagram(parsed);
  assert.ok(layout.width > 300);
  assert.ok(layout.height > 200);
  assert.equal(layout.edges.length, 7);

  const { container } = mount(AgentDiagramBlock, { code: flow });
  const root = container.querySelector('[data-testid="agent-diagram-block"]');
  assert.equal(root?.getAttribute("data-diagram-kind"), "flowchart");
  assert.equal(root?.getAttribute("data-view-mode"), "diagram");
  assert.equal(container.querySelectorAll(".av-diagram-node").length, 8);
  assert.equal(container.querySelectorAll(".av-diagram-edge").length, 7);

  // Toggle Diagram -> Code -> Diagram
  act(() => {
    container.querySelector('[data-testid="agent-diagram-toggle-mode"]').click();
  });
  assert.equal(root?.getAttribute("data-view-mode"), "code");
  assert.ok(container.querySelector('[data-testid="agent-diagram-code"]'));
  act(() => {
    container.querySelector('[data-testid="agent-diagram-toggle-mode"]').click();
  });
  assert.equal(root?.getAttribute("data-view-mode"), "diagram");

  // Open lightbox
  act(() => {
    container.querySelector('[data-testid="agent-diagram-expand"]').click();
  });
  assert.ok(container.querySelector('[data-testid="agent-diagram-lightbox"]'));

  // Sequence diagram
  const seq = `sequenceDiagram
    participant U as User
    participant A as DCC Buddy
    U->>A: Export Hero USD
    A-->>U: Done (2.1s)
  `;
  const parsedSeq = parseMermaidDiagram(seq);
  assert.equal(parsedSeq?.kind, "sequence");
  assert.equal(parsedSeq.participants.length, 2);
  assert.equal(parsedSeq.messages.length, 2);

  // State diagram
  const st = `stateDiagram-v2
    [*] --> Idle
    Idle --> Guiding : start
    Guiding --> Correcting : mistake
    Correcting --> [*]
  `;
  const parsedSt = parseMermaidDiagram(st);
  assert.equal(parsedSt?.kind, "flowchart");
  assert.equal(parsedSt.edges.length, 4);
});

test("buildProjectSessionTree & AgentProjectSessionTree collapse same-project sessions and nest 16 sub-agents cleanly", () => {
  const parent = {
    id: "ext:codex:parent-1",
    externalId: "parent-1",
    title: "确认项目上下文",
    provider: "codex",
    projectDir: "P:/code/dcc-cua",
    projectName: "dcc-cua",
    branch: "task/guarded-dcc-workflows",
    updatedEpoch: 1000,
    updatedLabel: "00:19",
  };
  const workers = ["Bacon", "Nietzsche", "Sagan", "Newton", "Kuhn", "Hubble", "Laplace"].map(
    (nick, idx) => ({
      id: `ext:codex:sub-${idx}`,
      externalId: `sub-${idx}`,
      title: "确认项目上下文",
      provider: "codex",
      projectDir: "P:/code/dcc-cua/",
      projectName: "dcc-cua",
      branch: "task/guarded-dcc-workflows",
      parentId: "parent-1",
      agentNickname: nick,
      agentRole: idx === 0 ? "explorer" : "default",
      isSubagent: true,
      updatedEpoch: 990 - idx,
      updatedLabel: `00:${18 - idx}`,
    }),
  );
  const claudeInSameProject = {
    id: "ext:claude:c1",
    externalId: "c1",
    title: "main",
    provider: "claude-code",
    projectDir: "p:\\code\\dcc-cua",
    projectName: "dcc-cua",
    branch: "main",
    isMainBranch: true,
    status: "sleeping",
    updatedEpoch: 800,
    updatedLabel: "20h",
  };
  const secondProject = {
    id: "ext:antigravity:a1",
    externalId: "a1",
    title: "cornetfish",
    provider: "antigravity",
    projectDir: "C:/work/claude-test",
    projectName: "claude-test",
    updatedEpoch: 700,
    updatedLabel: "20h",
  };

  const groups = buildProjectSessionTree([parent, ...workers, claudeInSameProject, secondProject]);
  assert.equal(groups.length, 2);
  const dccGroup = groups.find((g) => g.name === "dcc-cua");
  assert.ok(dccGroup);
  assert.equal(dccGroup.totalSessions, 9);
  assert.equal(dccGroup.sessions.length, 2, "main + parent only at root level; 7 workers nested!");
  assert.deepEqual(dccGroup.providers.sort(), ["claude-code", "codex"]);

  const selected = [];
  const { container } = mount(AgentProjectSessionTree, {
    items: [parent, ...workers, claudeInSameProject, secondProject],
    initialVisibleChildren: 5,
    onSelectSession: (it) => selected.push(it.id),
  });

  // Sub-agent pill shows ↳ 7, collapsed by default
  assert.equal(
    container.querySelector('[data-testid="agent-tree-subcount-ext:codex:parent-1"]')?.textContent,
    "↳ 7",
  );
  assert.equal(container.querySelector('[data-testid="agent-tree-children-ext:codex:parent-1"]'), null);

  // Expand parent -> shows 5 workers + "+2 more" button
  act(() => {
    container.querySelector('[data-testid="agent-tree-expand-ext:codex:parent-1"]').click();
  });
  assert.equal(container.querySelectorAll('[data-testid^="agent-tree-child-"]').length, 5);
  act(() => {
    container.querySelector('[data-testid="agent-tree-more-ext:codex:parent-1"]').click();
  });
  assert.equal(container.querySelectorAll('[data-testid^="agent-tree-child-"]').length, 7);

  // Click child worker selects it cleanly
  act(() => {
    container.querySelector('[data-testid="agent-tree-child-ext:codex:sub-0"]').click();
  });
  assert.deepEqual(selected, ["ext:codex:sub-0"]);
});

test("AgentFileArtifactCard, AgentTurnTraceBar, AgentSessionInspectorPanel & AgentTurnScrubberRail work cleanly", () => {
  assert.equal(detectFileArtifactKind("Willow-Benchmark.xlsx").kind, "spreadsheet");
  assert.equal(detectFileArtifactKind("hero_rig.usd").kind, "model3d");

  const opened = [];
  const { container: cardEl } = mount(AgentFileArtifactCard, {
    name: "Willow-Benchmark.xlsx",
    path: "C:/reports/Willow-Benchmark.xlsx",
    openLabel: "打开",
    onOpen: (p) => opened.push(p),
  });
  assert.equal(
    cardEl.querySelector('[data-testid="agent-file-artifact-card"]')?.getAttribute("data-kind"),
    "spreadsheet",
  );
  act(() => {
    cardEl.querySelector('[data-testid="agent-artifact-open-btn"]').click();
  });
  assert.deepEqual(opened, ["C:/reports/Willow-Benchmark.xlsx"]);

  const { container: traceEl } = mount(AgentTurnTraceBar, {
    durationLabel: "用时 1m 42s",
    steps: [
      { id: "s1", label: "Read scene graph", detail: "hero.blend" },
      { id: "s2", label: "Validate normals", status: "done" },
    ],
  });
  assert.equal(traceEl.querySelector('[data-testid="agent-turn-trace-steps"]'), null);
  act(() => {
    traceEl.querySelector(".av-turn-trace-trigger").click();
  });
  assert.equal(traceEl.querySelectorAll(".av-turn-trace-item").length, 2);

  const subClicks = [];
  const { container: inspEl } = mount(AgentSessionInspectorPanel, {
    parentSessionLabel: "确认项目上下文",
    onSelectParent: () => subClicks.push("parent"),
    changes: [{ id: "c1", label: "dcc-cua", branch: "task/guarded-dcc-workflows" }],
    prs: [{ id: "p1", title: "#556 · Restore doc", status: "merged" }],
    subagents: ["Bacon", "Nietzsche", "Sagan", "Newton", "Kuhn", "Hubble", "Laplace"].map(
      (name, i) => ({ id: `w${i}`, name }),
    ),
    initialSubagentsVisible: 4,
    onSelectSubagent: (s) => subClicks.push(s.id),
  });
  assert.equal(inspEl.querySelectorAll('[data-testid^="agent-inspector-sub-w"]').length, 4);
  act(() => {
    inspEl.querySelector('[data-testid="agent-inspector-sub-more"]').click();
  });
  assert.equal(inspEl.querySelectorAll('[data-testid^="agent-inspector-sub-w"]').length, 7);
  act(() => {
    inspEl.querySelector('[data-testid="agent-inspector-parent-btn"]').click();
  });
  assert.deepEqual(subClicks, ["parent"]);

  const jumps = [];
  const { container: scrubEl } = mount(AgentTurnScrubberRail, {
    turns: [
      { id: "t1", label: "Turn 1", role: "user" },
      { id: "t2", label: "Turn 2", role: "assistant" },
      { id: "t3", label: "Turn 3", role: "user" },
    ],
    activeTurnId: "t2",
    onJumpToTurn: (id) => jumps.push(id),
  });
  assert.equal(scrubEl.querySelectorAll(".av-scrubber-tick").length, 3);
  act(() => {
    scrubEl.querySelectorAll(".av-scrubber-tick")[2].click();
  });
  assert.deepEqual(jumps, ["t3"]);
});
