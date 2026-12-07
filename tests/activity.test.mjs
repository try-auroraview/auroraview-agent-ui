import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  AGENT_ACTIVITY_SCHEMA,
  mergeAgentActivities,
  parseAgentActivityFences,
  readAgentActivities,
} from "../dist/activity-model.js";
import { AgentActivityList, parseUnifiedDiff } from "../dist/activity.js";

test("activity fences are parsed while malformed content remains visible", () => {
  const content = [
    "Before",
    "```auroraview-tool",
    JSON.stringify({ schema: AGENT_ACTIVITY_SCHEMA, kind: "tool", id: "tool-1",
      status: "running", name: "Read scene" }),
    "```",
    "```auroraview-command",
    JSON.stringify({ schema: AGENT_ACTIVITY_SCHEMA, kind: "command", id: "command-1",
      status: "queued", command: "npm test", output: "ok" }),
    "```",
    "```auroraview-diff",
    JSON.stringify({ schema: AGENT_ACTIVITY_SCHEMA, kind: "diff", id: "diff-1",
      status: "completed", path: "src/example.ts", patch: "@@ -1 +1 @@\n-old\n+new" }),
    "```",
    "```auroraview-diff",
    "{not-json}",
    "```",
    "After",
  ].join("\n");

  const parsed = parseAgentActivityFences(content);
  assert.deepEqual(parsed.activities.map(({ kind }) => kind), ["tool", "command", "diff"]);
  assert.equal(parsed.activities[1].status, "pending");
  assert.match(parsed.content, /Before/);
  assert.match(parsed.content, /After/);
  assert.match(parsed.content, /auroraview-diff\n\{not-json\}/);
  assert.doesNotMatch(parsed.content, /Read scene/);
});

test("activity validation rejects malformed fields and inherited status keys", () => {
  const activities = readAgentActivities([
    { kind: "tool", id: "ok", status: "success", name: "Valid tool" },
    { kind: "tool", id: "proto", status: "__proto__", name: "Unsafe" },
    { kind: "tool", id: "constructor", status: "constructor", name: "Unsafe" },
    { kind: "command", id: "toString", status: "toString", command: "Unsafe" },
    { kind: "diff", id: "invalid", status: "invented", patch: "+unsafe" },
  ]);
  assert.deepEqual(activities.map(({ id }) => id), ["ok"]);
  assert.equal(activities[0].status, "completed");

  const inheritedLanguage = parseAgentActivityFences([
    "```constructor",
    JSON.stringify({ kind: "tool", status: "completed", name: "Unsafe" }),
    "```",
  ].join("\n"));
  assert.equal(inheritedLanguage.activities.length, 0);
  assert.match(inheritedLanguage.content, /constructor/);

  assert.equal(mergeAgentActivities(
    [{ kind: "tool", id: "same", status: "running", name: "Host" }],
    [{ kind: "tool", id: "same", status: "completed", name: "Fence" }],
  )[0].name, "Host");
});

test("unified diff keeps safe text and old/new line numbers", () => {
  const lines = parseUnifiedDiff([
    "@@ -10,2 +20,3 @@",
    " context",
    "-old",
    "+new",
    "+<img src=x onerror=alert(1)>",
  ].join("\n"));
  assert.deepEqual(lines.map(({ kind }) => kind), ["hunk", "context", "remove", "add", "add"]);
  assert.deepEqual([lines[1].oldLine, lines[1].newLine], [10, 20]);
  assert.deepEqual([lines[2].oldLine, lines[3].newLine, lines[4].newLine], [11, 21, 22]);
  assert.equal(lines[4].text, "+<img src=x onerror=alert(1)>");
});

test("activity cards are compact by default and contain no untrusted HTML", () => {
  const html = renderToStaticMarkup(React.createElement(AgentActivityList, {
    activities: [
      { kind: "tool", id: "tool", status: "completed", name: "Read scene",
        input: "scene.blend", output: "<script>alert('no')</script>" },
      { kind: "command", id: "command", status: "failed", command: "npm test", output: "failed" },
      { kind: "diff", id: "diff", status: "completed", path: "src/example.ts",
        patch: "@@ -1 +1 @@\n-old\n+<img src=x onerror=alert(1)>" },
    ],
  }));
  assert.equal((html.match(/aria-expanded="false"/g) ?? []).length, 3);
  assert.match(html, /Read scene/);
  assert.match(html, /Copy diff/);
  assert.match(html, /src\/example\.ts/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.doesNotMatch(html, /<img src=x/);
});
