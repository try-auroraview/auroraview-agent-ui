import type { AgentDiffActivity, AgentToolActivity } from "./activity-model.js";
import type { AgentApproval } from "./approval-model.js";
import type { AgentAttachment } from "./attachment.js";

export const AGENT_TRANSCRIPT_SCHEMA = "auroraview.transcript/v1" as const;

export const AGENT_TRANSCRIPT_LIMITS = Object.freeze({
  seenEvents: 4_096,
  eventsPerBatch: 1_024,
  id: 256,
  textChunk: 65_536,
  patchOps: 256,
  jsonDepth: 12,
  markerLabel: 256,
  unsupportedReason: 512,
});

export interface AgentTranscriptProvenance {
  source: string;
  eventId: string;
  cursor: number;
  provider?: string;
  nativeSessionId?: string;
  turnId?: string;
  timestamp?: string;
}

export interface AgentTranscriptCapabilities {
  markdown?: boolean;
  json?: boolean;
  diff?: boolean;
  attachments?: boolean;
  audio?: boolean;
  approvals?: boolean;
  mcpApps?: boolean;
  /** When false, marker blocks render as historical read-only records without revival. */
  markers?: boolean;
  mcpToolCalls?: boolean;
  /** Explicit allowlist of MCP tool names permitted for interactive MCP App calls. */
  allowedMcpTools?: readonly string[];
}

export interface AgentJsonPatchOp {
  op: "add" | "replace" | "remove";
  path: string;
  value?: unknown;
}

export type AgentTranscriptAttachmentKind =
  | "document"
  | "code"
  | "image"
  | "table"
  | "model"
  | "file"
  | "audio";

export interface AgentTranscriptAttachmentItem extends Omit<AgentAttachment, "kind"> {
  kind?: AgentTranscriptAttachmentKind;
  mediaUrl?: string;
  mimeType?: string;
  durationMs?: number;
}

export interface AgentTranscriptTextBlock {
  kind: "text";
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  streaming: boolean;
  provenance: AgentTranscriptProvenance;
}

export interface AgentTranscriptJsonBlock {
  kind: "json";
  id: string;
  title?: string;
  value: unknown;
  provenance: AgentTranscriptProvenance;
}

export interface AgentTranscriptDiffBlock {
  kind: "diff";
  id: string;
  activity: AgentDiffActivity;
  provenance: AgentTranscriptProvenance;
}

export interface AgentTranscriptToolBlock {
  kind: "tool";
  id: string;
  activity: AgentToolActivity;
  provenance: AgentTranscriptProvenance;
}

export interface AgentTranscriptAttachmentBlock {
  kind: "attachment";
  id: string;
  attachment: AgentTranscriptAttachmentItem;
  provenance: AgentTranscriptProvenance;
}

export interface AgentTranscriptApprovalBlock {
  kind: "approval";
  id: string;
  approval: AgentApproval;
  provenance: AgentTranscriptProvenance;
}

export interface AgentTranscriptMarkerBlock {
  kind: "marker";
  id: string;
  markerType: string;
  label: string;
  detail?: string;
  status?: string;
  /** True when the marker capability is disabled or the record is historical-only. */
  historicalReadOnly: boolean;
  provenance: AgentTranscriptProvenance;
}

export interface AgentTranscriptMcpAppBlock {
  kind: "mcp-app";
  id: string;
  toolName: string;
  resourceUri: string;
  toolInput?: Record<string, unknown>;
  toolResult?: { content: Array<{ type: "text"; text: string }>; isError?: boolean };
  requiredScopes?: readonly string[];
  provenance: AgentTranscriptProvenance;
}

export interface AgentTranscriptStepBlock {
  kind: "step";
  id: string;
  label: string;
  status: "running" | "completed" | "failed";
  durationMs?: number;
  provenance: AgentTranscriptProvenance;
}

export interface AgentTranscriptUnsupportedBlock {
  kind: "unsupported";
  id: string;
  rawType: string;
  reason: string;
  summary?: string;
  metadata?: Record<string, unknown>;
  provenance: AgentTranscriptProvenance;
}

export type AgentTranscriptBlock =
  | AgentTranscriptTextBlock
  | AgentTranscriptJsonBlock
  | AgentTranscriptDiffBlock
  | AgentTranscriptToolBlock
  | AgentTranscriptAttachmentBlock
  | AgentTranscriptApprovalBlock
  | AgentTranscriptMarkerBlock
  | AgentTranscriptMcpAppBlock
  | AgentTranscriptStepBlock
  | AgentTranscriptUnsupportedBlock;

export interface AgentTranscriptEventBase {
  schema?: typeof AGENT_TRANSCRIPT_SCHEMA;
  type: string;
  eventId: string;
  cursor: number;
  source?: string;
  provider?: string;
  nativeSessionId?: string;
  turnId?: string;
  timestamp?: string;
}

export type AgentTranscriptEvent = AgentTranscriptEventBase & Record<string, unknown>;

export type AgentTranscriptRunStatus = "idle" | "running" | "completed" | "failed";

export interface AgentTranscriptState {
  schema: typeof AGENT_TRANSCRIPT_SCHEMA;
  sessionId: string;
  runId?: string;
  status: AgentTranscriptRunStatus;
  lastCursor: number;
  reconnectCursor: number;
  seenEventIds: readonly string[];
  duplicateCount: number;
  staleCount: number;
  appliedCount: number;
  blocks: readonly AgentTranscriptBlock[];
  sharedState: Record<string, unknown>;
  errors: readonly string[];
}

export interface AgentMcpAuthorizationResult {
  allowed: boolean;
  reason?: string;
}

export const FORBIDDEN_PATCH_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const SAFE_MEDIA_URL_RE = /^(?:https?:\/\/|\/(?!\/))/i;

export function isSafeTranscriptUrl(url: string | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  return SAFE_MEDIA_URL_RE.test(trimmed);
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function cloneTranscriptValue<T>(value: T, depth = 0): T {
  if (depth > AGENT_TRANSCRIPT_LIMITS.jsonDepth || value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => cloneTranscriptValue(item, depth + 1)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_PATCH_KEYS.has(key)) continue;
    out[key] = cloneTranscriptValue(entry, depth + 1);
  }
  return out as T;
}

function decodePointerSegment(segment: string): string {
  return segment.replace(/~1/g, "/").replace(/~0/g, "~");
}

function parseJsonPointer(path: string): string[] | null {
  if (!path.startsWith("/")) return null;
  const segments = path.slice(1).split("/").map(decodePointerSegment);
  if (segments.some((seg) => !seg || FORBIDDEN_PATCH_KEYS.has(seg))) return null;
  return segments;
}

/**
 * Applies a bounded RFC 6902 subset (`add`, `replace`, `remove`) safely without
 * mutating the input or allowing prototype-pollution path segments.
 */
export function applyJsonPatch(
  target: Readonly<Record<string, unknown>>,
  ops: readonly AgentJsonPatchOp[],
): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  if (!Array.isArray(ops) || ops.length > AGENT_TRANSCRIPT_LIMITS.patchOps) {
    return { ok: false, error: "Invalid or oversized JSON patch batch" };
  }
  const root = cloneTranscriptValue(target as Record<string, unknown>);
  for (const op of ops) {
    if (!op || (op.op !== "add" && op.op !== "replace" && op.op !== "remove")) {
      return { ok: false, error: `Unsupported JSON patch op: ${String((op as { op?: unknown })?.op)}` };
    }
    const segments = parseJsonPointer(String(op.path ?? ""));
    if (!segments) return { ok: false, error: `Invalid JSON patch path: ${String(op.path)}` };
    let cursor: unknown = root;
    for (let i = 0; i < segments.length - 1; i += 1) {
      const seg = segments[i];
      if (Array.isArray(cursor)) {
        const idx = Number(seg);
        if (!Number.isInteger(idx) || idx < 0 || idx >= cursor.length) {
          return { ok: false, error: `Patch parent index out of range: ${op.path}` };
        }
        cursor = cursor[idx];
      } else if (isPlainRecord(cursor)) {
        if (!Object.hasOwn(cursor, seg)) return { ok: false, error: `Patch parent missing: ${op.path}` };
        cursor = cursor[seg];
      } else {
        return { ok: false, error: `Patch parent is not a container: ${op.path}` };
      }
    }
    const leaf = segments[segments.length - 1];
    if (Array.isArray(cursor)) {
      if (op.op === "add" && leaf === "-") {
        cursor.push(cloneTranscriptValue(op.value));
        continue;
      }
      const idx = Number(leaf);
      if (!Number.isInteger(idx) || idx < 0 || idx > cursor.length) {
        return { ok: false, error: `Patch array index out of range: ${op.path}` };
      }
      if (op.op === "add") cursor.splice(idx, 0, cloneTranscriptValue(op.value));
      else if (op.op === "replace") {
        if (idx >= cursor.length) return { ok: false, error: `Patch replace out of range: ${op.path}` };
        cursor[idx] = cloneTranscriptValue(op.value);
      } else {
        if (idx >= cursor.length) return { ok: false, error: `Patch remove out of range: ${op.path}` };
        cursor.splice(idx, 1);
      }
    } else if (isPlainRecord(cursor)) {
      if (op.op === "remove") delete cursor[leaf];
      else cursor[leaf] = cloneTranscriptValue(op.value);
    } else {
      return { ok: false, error: `Patch target is not a container: ${op.path}` };
    }
  }
  return { ok: true, value: root };
}

/** Explicit authorization gate for interactive MCP App tool calls. */
export function authorizeMcpToolCall(
  request: { name: string; allowed?: readonly string[] },
  capabilities: AgentTranscriptCapabilities = {},
): AgentMcpAuthorizationResult {
  if (capabilities.mcpApps === false) {
    return { allowed: false, reason: "MCP Apps capability is disabled on this surface." };
  }
  if (!capabilities.mcpToolCalls) {
    return { allowed: false, reason: "Interactive MCP tool calls are disabled by host policy." };
  }
  const allowlist = request.allowed ?? capabilities.allowedMcpTools;
  if (!allowlist || !allowlist.includes(request.name)) {
    return { allowed: false, reason: `Tool "${request.name}" is not authorized for this MCP App.` };
  }
  return { allowed: true };
}
