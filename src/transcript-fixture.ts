import {
  AGENT_TRANSCRIPT_SCHEMA,
  type AgentTranscriptCapabilities,
  type AgentTranscriptEvent,
} from "./transcript-model.js";

/**
 * Shared deterministic protocol fixture exercising streaming rich content,
 * AG-UI snapshots/deltas, reconnect cursor, duplicate & stale replay,
 * disabled marker historical read-only rendering, MCP App authorization,
 * and typed unsupported fallback.
 */
export interface TranscriptProtocolFixture {
  schema: typeof AGENT_TRANSCRIPT_SCHEMA;
  sessionId: string;
  reconnectCursor: number;
  defaultCapabilities: AgentTranscriptCapabilities;
  disabledMarkerCapabilities: AgentTranscriptCapabilities;
  events: readonly AgentTranscriptEvent[];
  /** Events replayed after reconnect: duplicate eventId, stale cursor, and one new event. */
  replayEvents: readonly AgentTranscriptEvent[];
  expectedFinalSummary: {
    appliedCount: number;
    duplicateCount: number;
    staleCount: number;
    lastCursor: number;
    sceneFps: number;
    activeLayer: string;
  };
}

const BASE_SOURCE = "host-gateway";
const BASE_PROVIDER = "sample-agent";
const BASE_SESSION = "sess-unified-29";

const CORE_EVENTS: readonly AgentTranscriptEvent[] = [
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "RUN_STARTED",
    eventId: "ev-001",
    cursor: 1,
    source: BASE_SOURCE,
    provider: BASE_PROVIDER,
    nativeSessionId: BASE_SESSION,
    turnId: "turn-1",
    runId: "run-29-alpha",
    timestamp: "2026-12-26T09:00:00.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TEXT_MESSAGE_START",
    eventId: "ev-002",
    cursor: 2,
    source: "desktop",
    provider: BASE_PROVIDER,
    nativeSessionId: BASE_SESSION,
    turnId: "turn-1",
    messageId: "msg-user-1",
    role: "user",
    content: "Inspect the scene timeline, report metrics, diff the config, and show the inspector app.",
    timestamp: "2026-12-26T09:00:01.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "STEP_STARTED",
    eventId: "ev-003",
    cursor: 3,
    source: BASE_SOURCE,
    provider: BASE_PROVIDER,
    stepId: "inspect",
    stepName: "Inspect scene & collect telemetry",
    timestamp: "2026-12-26T09:00:02.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "STATE_SNAPSHOT",
    eventId: "ev-004",
    cursor: 4,
    source: BASE_SOURCE,
    snapshot: {
      scene: { name: "lookdev_shot010", fps: 24, activeLayer: "beauty" },
      checks: ["normals"],
      tempDraft: true,
    },
    timestamp: "2026-12-26T09:00:03.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "STATE_DELTA",
    eventId: "ev-005",
    cursor: 5,
    source: BASE_SOURCE,
    delta: [
      { op: "replace", path: "/scene/fps", value: 30 },
      { op: "add", path: "/checks/-", value: "uv-overlap" },
      { op: "remove", path: "/tempDraft" },
    ],
    timestamp: "2026-12-26T09:00:04.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TEXT_MESSAGE_START",
    eventId: "ev-006",
    cursor: 6,
    source: BASE_SOURCE,
    provider: BASE_PROVIDER,
    nativeSessionId: BASE_SESSION,
    turnId: "turn-1",
    messageId: "msg-asst-1",
    role: "assistant",
    content: "",
    timestamp: "2026-12-26T09:00:05.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TEXT_MESSAGE_CONTENT",
    eventId: "ev-007",
    cursor: 7,
    source: BASE_SOURCE,
    messageId: "msg-asst-1",
    delta: "### Timeline Audit (时间轴检查)\n\nFrame rate formula: $t = f / \\text{fps}$.\n\n| Check | Status |\n| --- | --- |\n| Normals | Pass |\n| UV Overlap | Pass |\n\n",
    timestamp: "2026-12-26T09:00:05.500Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TEXT_MESSAGE_CONTENT",
    eventId: "ev-008",
    cursor: 8,
    source: BASE_SOURCE,
    messageId: "msg-asst-1",
    delta: "```ts\nexport const fps = 30;\nexport const layer = \"beauty\";\n```\n",
    timestamp: "2026-12-26T09:00:06.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TOOL_CALL_START",
    eventId: "ev-009",
    cursor: 9,
    source: BASE_SOURCE,
    toolCallId: "tc-scene-stats",
    toolCallName: "scene.get_stats",
    timestamp: "2026-12-26T09:00:06.500Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TOOL_CALL_ARGS",
    eventId: "ev-010",
    cursor: 10,
    source: BASE_SOURCE,
    toolCallId: "tc-scene-stats",
    delta: "{\"layer\":\"beauty\",",
    timestamp: "2026-12-26T09:00:06.700Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TOOL_CALL_ARGS",
    eventId: "ev-011",
    cursor: 11,
    source: BASE_SOURCE,
    toolCallId: "tc-scene-stats",
    delta: "\"includeBounds\":true}",
    timestamp: "2026-12-26T09:00:06.900Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TOOL_CALL_END",
    eventId: "ev-012",
    cursor: 12,
    source: BASE_SOURCE,
    toolCallId: "tc-scene-stats",
    timestamp: "2026-12-26T09:00:07.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TOOL_CALL_RESULT",
    eventId: "ev-013",
    cursor: 13,
    source: BASE_SOURCE,
    toolCallId: "tc-scene-stats",
    content: JSON.stringify({ triangles: 48200, drawCalls: 19, fps: 30 }),
    timestamp: "2026-12-26T09:00:07.500Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "STRUCTURED_DATA",
    eventId: "ev-014",
    cursor: 14,
    source: BASE_SOURCE,
    id: "json-metrics-1",
    title: "Scene Telemetry Summary",
    value: { triangles: 48200, drawCalls: 19, warnings: 0, fps: 30 },
    timestamp: "2026-12-26T09:00:08.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "DIFF_RECORDED",
    eventId: "ev-015",
    cursor: 15,
    source: BASE_SOURCE,
    id: "diff-config-1",
    path: "config/render.json",
    patch: "@@ -1,3 +1,3 @@\n-  \"fps\": 24,\n+  \"fps\": 30,\n   \"layer\": \"beauty\"\n",
    timestamp: "2026-12-26T09:00:08.500Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "ATTACHMENT_ADDED",
    eventId: "ev-016",
    cursor: 16,
    source: BASE_SOURCE,
    attachment: {
      id: "att-report",
      name: "lookdev-audit.json",
      kind: "document",
      typeLabel: "JSON Report",
      sizeBytes: 4120,
      previewText: "{\"status\":\"ok\",\"fps\":30}",
    },
    timestamp: "2026-12-26T09:00:09.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "ATTACHMENT_ADDED",
    eventId: "ev-017",
    cursor: 17,
    source: BASE_SOURCE,
    attachment: {
      id: "att-audio",
      name: "turntable-note.wav",
      kind: "audio",
      typeLabel: "Audio Note",
      mimeType: "audio/wav",
      durationMs: 4200,
      sizeBytes: 184320,
      mediaUrl: "/fixtures/turntable.wav",
    },
    timestamp: "2026-12-26T09:00:09.200Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "APPROVAL_UPDATED",
    eventId: "ev-018",
    cursor: 18,
    source: BASE_SOURCE,
    approval: {
      id: "apr-save-scene",
      title: "Save updated render config",
      description: "Updates target frame rate from 24 to 30 fps.",
      status: "approved",
      commandPreview: "write config/render.json",
    },
    timestamp: "2026-12-26T09:00:09.500Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "MARKER_RECORDED",
    eventId: "ev-019",
    cursor: 19,
    source: "history-store",
    markerId: "mrk-legacy-01",
    markerType: "checkpoint-note",
    label: "Pre-migration scene marker",
    detail: "Captured before marker capability was disabled; must remain read-only without revival.",
    historical: true,
    timestamp: "2026-12-26T08:55:00.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "MCP_APP_ATTACHED",
    eventId: "ev-020",
    cursor: 20,
    source: BASE_SOURCE,
    id: "mcp-inspector-1",
    toolName: "scene_inspector",
    resourceUri: "ui://studio/scene-inspector",
    toolInput: { layer: "beauty" },
    toolResult: { content: [{ type: "text", text: "Inspector ready (fps: 30)" }] },
    requiredScopes: ["scene:read"],
    timestamp: "2026-12-26T09:00:10.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "CUSTOM_FUTURE_WIDGET",
    eventId: "ev-021",
    cursor: 21,
    source: "plugin-v2",
    summary: "Experimental volumetric histogram widget",
    metadata: { widgetVersion: 2 },
    timestamp: "2026-12-26T09:00:10.500Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "STEP_FINISHED",
    eventId: "ev-022",
    cursor: 22,
    source: BASE_SOURCE,
    stepId: "inspect",
    stepName: "Inspect scene & collect telemetry",
    durationMs: 8500,
    status: "completed",
    timestamp: "2026-12-26T09:00:10.800Z",
  },
];

const REPLAY_EVENTS: readonly AgentTranscriptEvent[] = [
  // Duplicate eventId (must be ignored)
  { ...CORE_EVENTS[6] },
  // Stale cursor (new eventId, older cursor <= 22, must be ignored)
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TEXT_MESSAGE_CONTENT",
    eventId: "ev-stale-999",
    cursor: 12,
    source: BASE_SOURCE,
    messageId: "msg-asst-1",
    delta: "STALE_CHUNK_MUST_NOT_APPEAR",
    timestamp: "2026-12-26T09:00:07.100Z",
  },
  // Valid post-reconnect delta + run completion
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "STATE_DELTA",
    eventId: "ev-023",
    cursor: 23,
    source: BASE_SOURCE,
    delta: [{ op: "replace", path: "/scene/activeLayer", value: "final-beauty" }],
    timestamp: "2026-12-26T09:00:11.000Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "TEXT_MESSAGE_END",
    eventId: "ev-024",
    cursor: 24,
    source: BASE_SOURCE,
    messageId: "msg-asst-1",
    timestamp: "2026-12-26T09:00:11.200Z",
  },
  {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    type: "RUN_FINISHED",
    eventId: "ev-025",
    cursor: 25,
    source: BASE_SOURCE,
    timestamp: "2026-12-26T09:00:11.500Z",
  },
];

export const TRANSCRIPT_PROTOCOL_FIXTURE: TranscriptProtocolFixture = {
  schema: AGENT_TRANSCRIPT_SCHEMA,
  sessionId: BASE_SESSION,
  reconnectCursor: 22,
  defaultCapabilities: {
    markdown: true,
    json: true,
    diff: true,
    attachments: true,
    audio: true,
    approvals: true,
    mcpApps: true,
    markers: false,
    mcpToolCalls: true,
    allowedMcpTools: ["scene_read_stats"],
  },
  disabledMarkerCapabilities: {
    markdown: true,
    json: true,
    diff: true,
    attachments: true,
    audio: true,
    approvals: true,
    mcpApps: true,
    markers: false,
    mcpToolCalls: false,
    allowedMcpTools: [],
  },
  events: CORE_EVENTS,
  replayEvents: REPLAY_EVENTS,
  expectedFinalSummary: {
    appliedCount: 25,
    duplicateCount: 1,
    staleCount: 1,
    lastCursor: 25,
    sceneFps: 30,
    activeLayer: "final-beauty",
  },
};

export function createTranscriptFixtureEvents(includeReplay = true): AgentTranscriptEvent[] {
  return includeReplay
    ? [...TRANSCRIPT_PROTOCOL_FIXTURE.events, ...TRANSCRIPT_PROTOCOL_FIXTURE.replayEvents]
    : [...TRANSCRIPT_PROTOCOL_FIXTURE.events];
}
