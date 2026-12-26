import type { AgentActivity, AgentToolActivity } from "./activity-model.js";
import type { AgentApproval } from "./approval-model.js";
import type { AgentTimelineStatus, AgentTimelineTurn } from "./session-timeline.js";
import type { AgentMessage } from "./thread.js";
import {
  AGENT_TRANSCRIPT_LIMITS,
  AGENT_TRANSCRIPT_SCHEMA,
  applyJsonPatch,
  cloneTranscriptValue,
  isPlainRecord,
  isSafeTranscriptUrl,
  type AgentJsonPatchOp,
  type AgentTranscriptAttachmentItem,
  type AgentTranscriptBlock,
  type AgentTranscriptCapabilities,
  type AgentTranscriptEvent,
  type AgentTranscriptMcpAppBlock,
  type AgentTranscriptProvenance,
  type AgentTranscriptState,
  type AgentTranscriptStepBlock,
  type AgentTranscriptTextBlock,
  type AgentTranscriptToolBlock,
} from "./transcript-types.js";

export * from "./transcript-types.js";

export function createTranscriptState(sessionId: string): AgentTranscriptState {
  return {
    schema: AGENT_TRANSCRIPT_SCHEMA,
    sessionId,
    status: "idle",
    lastCursor: 0,
    reconnectCursor: 0,
    seenEventIds: [],
    duplicateCount: 0,
    staleCount: 0,
    appliedCount: 0,
    blocks: [],
    sharedState: {},
    errors: [],
  };
}

function makeProvenance(event: AgentTranscriptEvent): AgentTranscriptProvenance {
  return {
    source: typeof event.source === "string" && event.source.trim() ? event.source : "host",
    eventId: event.eventId,
    cursor: event.cursor,
    ...(typeof event.provider === "string" ? { provider: event.provider } : {}),
    ...(typeof event.nativeSessionId === "string" ? { nativeSessionId: event.nativeSessionId } : {}),
    ...(typeof event.turnId === "string" ? { turnId: event.turnId } : {}),
    ...(typeof event.timestamp === "string" ? { timestamp: event.timestamp } : {}),
  };
}

function upsertBlock(blocks: readonly AgentTranscriptBlock[], next: AgentTranscriptBlock): AgentTranscriptBlock[] {
  const index = blocks.findIndex((block) => block.id === next.id && block.kind === next.kind);
  if (index === -1) return [...blocks, next];
  const copy = blocks.slice();
  copy[index] = next;
  return copy;
}

function pushUnsupported(
  blocks: readonly AgentTranscriptBlock[],
  event: AgentTranscriptEvent,
  provenance: AgentTranscriptProvenance,
  reason: string,
): AgentTranscriptBlock[] {
  const id = typeof event.id === "string" && event.id.trim() ? event.id : `unsupported-${event.eventId}`;
  return upsertBlock(blocks, {
    kind: "unsupported",
    id,
    rawType: String(event.type || "UNKNOWN"),
    reason: reason.slice(0, AGENT_TRANSCRIPT_LIMITS.unsupportedReason),
    summary: typeof event.summary === "string" ? event.summary : undefined,
    metadata: isPlainRecord(event.metadata) ? cloneTranscriptValue(event.metadata) : undefined,
    provenance,
  });
}

function recordSeen(seen: readonly string[], eventId: string): string[] {
  if (seen.includes(eventId)) return seen.slice();
  const next = [...seen, eventId];
  return next.length > AGENT_TRANSCRIPT_LIMITS.seenEvents
    ? next.slice(next.length - AGENT_TRANSCRIPT_LIMITS.seenEvents)
    : next;
}

const asString = (value: unknown, fallback = ""): string => (typeof value === "string" ? value : fallback);

/**
 * Pure deterministic reducer for unified streaming rich content, AG-UI events,
 * reconnect cursor tracking, duplicate/stale replay filtering, and capability gates.
 */
export function reduceTranscriptEvent(
  state: AgentTranscriptState,
  event: AgentTranscriptEvent,
  capabilities: AgentTranscriptCapabilities = {},
): AgentTranscriptState {
  if (!event || typeof event.eventId !== "string" || !event.eventId.trim()
    || typeof event.cursor !== "number" || !Number.isSafeInteger(event.cursor) || event.cursor <= 0) {
    return { ...state, errors: [...state.errors, "Rejected malformed transcript event envelope"] };
  }
  if (state.seenEventIds.includes(event.eventId)) {
    return { ...state, duplicateCount: state.duplicateCount + 1 };
  }
  if (event.cursor <= state.lastCursor) {
    return { ...state, staleCount: state.staleCount + 1 };
  }
  if (event.schema !== undefined && event.schema !== AGENT_TRANSCRIPT_SCHEMA) {
    return {
      ...state,
      blocks: pushUnsupported(state.blocks, event, makeProvenance(event), `Unsupported schema: ${String(event.schema)}`),
      lastCursor: event.cursor,
      reconnectCursor: event.cursor,
      seenEventIds: recordSeen(state.seenEventIds, event.eventId),
      appliedCount: state.appliedCount + 1,
    };
  }

  const provenance = makeProvenance(event);
  let blocks = state.blocks.slice();
  let sharedState = state.sharedState;
  let status = state.status;
  let runId = state.runId;
  const errors = state.errors.slice();

  switch (event.type) {
    case "RUN_STARTED":
      runId = asString(event.runId, runId ?? "");
      status = "running";
      break;
    case "RUN_FINISHED":
      status = "completed";
      blocks = blocks.map((b) => (b.kind === "text" && b.streaming ? { ...b, streaming: false } : b));
      break;
    case "RUN_ERROR":
      status = "failed";
      errors.push(asString(event.message, "Run failed"));
      blocks = blocks.map((b) => (b.kind === "text" && b.streaming ? { ...b, streaming: false } : b));
      break;
    case "STEP_STARTED":
    case "STEP_FINISHED": {
      const id = `step-${asString(event.stepId, event.eventId)}`;
      blocks = upsertBlock(blocks, {
        kind: "step",
        id,
        label: asString(event.stepName, asString(event.label, id)),
        status: event.type === "STEP_STARTED" ? "running" : event.status === "failed" ? "failed" : "completed",
        durationMs: typeof event.durationMs === "number" ? event.durationMs : undefined,
        provenance,
      });
      break;
    }
    case "TEXT_MESSAGE_START": {
      const id = asString(event.messageId, `msg-${event.eventId}`);
      const role = event.role === "user" || event.role === "system" ? event.role : "assistant";
      blocks = upsertBlock(blocks, {
        kind: "text", id, role, content: asString(event.content, ""), streaming: role === "assistant", provenance,
      });
      break;
    }
    case "TEXT_MESSAGE_CONTENT": {
      const id = asString(event.messageId, `msg-${event.eventId}`);
      const delta = asString(event.delta, "").slice(0, AGENT_TRANSCRIPT_LIMITS.textChunk);
      const existing = blocks.find((b): b is AgentTranscriptTextBlock => b.kind === "text" && b.id === id);
      blocks = upsertBlock(blocks, {
        kind: "text", id, role: existing?.role ?? "assistant", content: (existing?.content ?? "") + delta,
        streaming: true, provenance: existing?.provenance ?? provenance,
      });
      break;
    }
    case "TEXT_MESSAGE_END": {
      const id = asString(event.messageId, `msg-${event.eventId}`);
      const existing = blocks.find((b): b is AgentTranscriptTextBlock => b.kind === "text" && b.id === id);
      if (existing) blocks = upsertBlock(blocks, { ...existing, streaming: false });
      break;
    }
    case "TOOL_CALL_START": {
      const id = asString(event.toolCallId, `tool-${event.eventId}`);
      blocks = upsertBlock(blocks, {
        kind: "tool", id, provenance,
        activity: { id, kind: "tool", name: asString(event.toolCallName, "tool"), status: "running", input: "", startedAt: provenance.timestamp },
      });
      break;
    }
    case "TOOL_CALL_ARGS": {
      const id = asString(event.toolCallId, `tool-${event.eventId}`);
      const existing = blocks.find((b): b is AgentTranscriptToolBlock => b.kind === "tool" && b.id === id);
      if (existing) {
        blocks = upsertBlock(blocks, {
          ...existing,
          activity: { ...existing.activity, input: `${existing.activity.input ?? ""}${asString(event.delta, "")}` },
        });
      }
      break;
    }
    case "TOOL_CALL_END": {
      const id = asString(event.toolCallId, `tool-${event.eventId}`);
      const existing = blocks.find((b): b is AgentTranscriptToolBlock => b.kind === "tool" && b.id === id);
      if (existing && existing.activity.status === "running") {
        blocks = upsertBlock(blocks, { ...existing, activity: { ...existing.activity, endedAt: provenance.timestamp } });
      }
      break;
    }
    case "TOOL_CALL_RESULT": {
      const id = asString(event.toolCallId, `tool-${event.eventId}`);
      const existing = blocks.find((b): b is AgentTranscriptToolBlock => b.kind === "tool" && b.id === id);
      const isError = Boolean(event.isError);
      const output = typeof event.content === "string" ? event.content : JSON.stringify(event.content ?? "", null, 2);
      const activity: AgentToolActivity = {
        id, kind: "tool", name: existing?.activity.name ?? asString(event.toolCallName, "tool"),
        input: existing?.activity.input, output: isError ? undefined : output, error: isError ? output : undefined,
        status: isError ? "failed" : "completed",
        startedAt: existing?.activity.startedAt ?? provenance.timestamp, endedAt: provenance.timestamp,
      };
      blocks = upsertBlock(blocks, { kind: "tool", id, activity, provenance });
      break;
    }
    case "STATE_SNAPSHOT":
      if (isPlainRecord(event.snapshot)) sharedState = cloneTranscriptValue(event.snapshot);
      else errors.push(`Invalid STATE_SNAPSHOT payload for ${event.eventId}`);
      break;
    case "STATE_DELTA": {
      const patched = applyJsonPatch(sharedState, event.delta as readonly AgentJsonPatchOp[]);
      if (patched.ok) sharedState = patched.value;
      else {
        errors.push(patched.error);
        blocks = pushUnsupported(blocks, event, provenance, patched.error);
      }
      break;
    }
    case "STRUCTURED_DATA":
      blocks = capabilities.json === false
        ? pushUnsupported(blocks, event, provenance, "Structured JSON rendering is disabled.")
        : upsertBlock(blocks, {
          kind: "json", id: asString(event.id, `json-${event.eventId}`),
          title: typeof event.title === "string" ? event.title : undefined,
          value: cloneTranscriptValue(event.value), provenance,
        });
      break;
    case "DIFF_RECORDED": {
      if (capabilities.diff === false) {
        blocks = pushUnsupported(blocks, event, provenance, "Diff rendering is disabled.");
      } else {
        const id = asString(event.id, `diff-${event.eventId}`);
        blocks = upsertBlock(blocks, {
          kind: "diff", id, provenance,
          activity: {
            id, kind: "diff", path: typeof event.path === "string" ? event.path : undefined,
            patch: asString(event.patch, ""), status: "completed", startedAt: provenance.timestamp,
          },
        });
      }
      break;
    }
    case "ATTACHMENT_ADDED": {
      const attachment = event.attachment as AgentTranscriptAttachmentItem | undefined;
      if (capabilities.attachments === false || !attachment || typeof attachment.id !== "string" || typeof attachment.name !== "string") {
        blocks = pushUnsupported(blocks, event, provenance, "Attachment capability is disabled or payload is invalid.");
      } else if (attachment.kind === "audio" && capabilities.audio === false) {
        blocks = pushUnsupported(blocks, event, provenance, "Audio attachment playback is disabled on this surface.");
      } else {
        blocks = upsertBlock(blocks, {
          kind: "attachment", id: attachment.id, provenance,
          attachment: { ...attachment, mediaUrl: isSafeTranscriptUrl(attachment.mediaUrl) ? attachment.mediaUrl : undefined },
        });
      }
      break;
    }
    case "APPROVAL_UPDATED": {
      const approval = event.approval as AgentApproval | undefined;
      if (capabilities.approvals === false || !approval || typeof approval.id !== "string" || typeof approval.title !== "string") {
        blocks = pushUnsupported(blocks, event, provenance, "Approval card rendering is disabled or payload is invalid.");
      } else {
        blocks = upsertBlock(blocks, { kind: "approval", id: approval.id, approval, provenance });
      }
      break;
    }
    case "MARKER_RECORDED": {
      const id = asString(event.markerId, `marker-${event.eventId}`);
      const historicalReadOnly = capabilities.markers === false || event.historical === true;
      blocks = upsertBlock(blocks, {
        kind: "marker", id, markerType: asString(event.markerType, "annotation"),
        label: asString(event.label, "Historical marker").slice(0, AGENT_TRANSCRIPT_LIMITS.markerLabel),
        detail: typeof event.detail === "string" ? event.detail : undefined,
        status: historicalReadOnly ? "historical-readonly" : (typeof event.status === "string" ? event.status : "recorded"),
        historicalReadOnly, provenance,
      });
      break;
    }
    case "MCP_APP_ATTACHED": {
      const resourceUri = asString(event.resourceUri, "");
      if (capabilities.mcpApps === false || !resourceUri.startsWith("ui://")) {
        blocks = pushUnsupported(
          blocks, event, provenance,
          capabilities.mcpApps === false
            ? "MCP Apps capability is disabled on this surface."
            : "Invalid MCP App resource URI (expected ui:// scheme).",
        );
      } else {
        blocks = upsertBlock(blocks, {
          kind: "mcp-app", id: asString(event.id, `mcp-${event.eventId}`),
          toolName: asString(event.toolName, "mcp-app"), resourceUri,
          toolInput: isPlainRecord(event.toolInput) ? cloneTranscriptValue(event.toolInput) : undefined,
          toolResult: isPlainRecord(event.toolResult)
            ? (cloneTranscriptValue(event.toolResult) as AgentTranscriptMcpAppBlock["toolResult"])
            : undefined,
          requiredScopes: Array.isArray(event.requiredScopes)
            ? event.requiredScopes.filter((s): s is string => typeof s === "string")
            : undefined,
          provenance,
        });
      }
      break;
    }
    default:
      blocks = pushUnsupported(blocks, event, provenance, `Unsupported event type: ${event.type}`);
      break;
  }

  return {
    ...state, runId, status, lastCursor: event.cursor, reconnectCursor: event.cursor,
    seenEventIds: recordSeen(state.seenEventIds, event.eventId),
    appliedCount: state.appliedCount + 1, blocks, sharedState, errors,
  };
}

export function reduceTranscriptBatch(
  state: AgentTranscriptState,
  events: readonly AgentTranscriptEvent[],
  capabilities: AgentTranscriptCapabilities = {},
): AgentTranscriptState {
  const limit = AGENT_TRANSCRIPT_LIMITS.eventsPerBatch;
  const truncated = events.length > limit;
  const next = events
    .slice(0, limit)
    .reduce((acc, event) => reduceTranscriptEvent(acc, event, capabilities), state);
  if (!truncated) return next;
  const dropped = events.length - limit;
  return {
    ...next,
    errors: [
      ...next.errors,
      `Transcript batch exceeded limit (${limit}); truncated ${dropped} trailing event(s).`,
    ],
  };
}

/** Projects committed text blocks and tool/diff activities into `AgentThread` messages. */
export function projectTranscriptMessages(state: AgentTranscriptState): AgentMessage[] {
  const activities: AgentActivity[] = [];
  for (const block of state.blocks) {
    if (block.kind === "tool" || block.kind === "diff") activities.push(block.activity);
  }
  const messages: AgentMessage[] = [];
  let attached = false;
  for (const block of state.blocks) {
    if (block.kind !== "text" || (block.role !== "user" && block.role !== "assistant")) continue;
    const includeActivities = block.role === "assistant" && !attached && activities.length > 0;
    if (includeActivities) attached = true;
    messages.push({
      id: block.id, role: block.role, content: block.content, source: block.provenance.source,
      createdAt: block.provenance.timestamp ? new Date(block.provenance.timestamp) : undefined,
      ...(includeActivities ? { activities } : {}),
    });
  }
  return messages;
}

/** Projects step/progress blocks into `AgentSessionTimeline` turns. */
export function projectTranscriptTimeline(state: AgentTranscriptState): AgentTimelineTurn[] {
  return state.blocks
    .filter((b): b is AgentTranscriptStepBlock => b.kind === "step")
    .map((step) => ({
      id: step.id, title: step.label, timestamp: step.provenance.timestamp,
      status: step.status as AgentTimelineStatus, durationMs: step.durationMs,
    }));
}
