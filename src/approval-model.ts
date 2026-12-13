export const AGENT_APPROVAL_SCHEMA = "auroraview.approval/v1" as const;

export const AGENT_APPROVAL_LIMITS = Object.freeze({
  id: 256,
  title: 512,
  description: 16_384,
  commandPreview: 8_192,
  expiresAt: 64,
  optionId: 128,
  optionLabel: 128,
  optionDescription: 512,
  maxOptions: 8,
});

export type AgentApprovalStatus = "pending" | "approved" | "rejected" | "cancelled" | "expired";

export type AgentApprovalOptionTone = "primary" | "default" | "danger";

export interface AgentApprovalOption {
  id: string;
  label: string;
  tone?: AgentApprovalOptionTone;
  description?: string;
}

/** A host-owned snapshot. An approved request does not imply successful execution. */
export interface AgentApproval {
  /** Stable identity from the originating host, preserved across every surface. */
  id: string;
  title: string;
  description?: string;
  status: AgentApprovalStatus;
  /** Optional bounded command preview shown inside a crisp monospace frame. */
  commandPreview?: string;
  /** Optional ISO-8601 expiration timestamp for pending approvals. */
  expiresAt?: string;
  /** Optional multi-option decision buttons (e.g. Allow Once / Allow for Session / Reject). */
  options?: readonly AgentApprovalOption[];
}

/** An intent to submit to the originating host, not an authoritative result. */
export interface AgentApprovalDecision {
  approvalId: string;
  decision: "approve" | "reject";
}

function boundedText(value: unknown, limit: number, required = false): value is string {
  return typeof value === "string" && value.length <= limit && (!required || !!value.trim());
}

function sanitizeCommandPreview(value: string): string {
  return value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
}

function readApprovalOptions(value: unknown): readonly AgentApprovalOption[] | undefined {
  if (!Array.isArray(value) || value.length > AGENT_APPROVAL_LIMITS.maxOptions) return undefined;
  const seen = new Set<string>();
  const out: AgentApprovalOption[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return undefined;
    const raw = entry as Record<string, unknown>;
    if (!boundedText(raw.id, AGENT_APPROVAL_LIMITS.optionId, true)
      || !boundedText(raw.label, AGENT_APPROVAL_LIMITS.optionLabel, true)) return undefined;
    if (seen.has(raw.id)) return undefined;
    seen.add(raw.id);
    if (raw.tone !== undefined && raw.tone !== "primary" && raw.tone !== "default" && raw.tone !== "danger") {
      return undefined;
    }
    if (raw.description !== undefined && !boundedText(raw.description, AGENT_APPROVAL_LIMITS.optionDescription)) {
      return undefined;
    }
    const option: AgentApprovalOption = { id: raw.id, label: raw.label };
    if (raw.tone !== undefined) option.tone = raw.tone;
    if (raw.description !== undefined) option.description = raw.description;
    out.push(option);
  }
  return out;
}

/** Validate host data. Approval requests are never extracted from assistant Markdown. */
export function readAgentApproval(value: unknown): AgentApproval | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const item = value as Record<string, unknown>;
  if (item.schema !== undefined && item.schema !== AGENT_APPROVAL_SCHEMA) return;
  if (!boundedText(item.id, AGENT_APPROVAL_LIMITS.id, true)
    || !boundedText(item.title, AGENT_APPROVAL_LIMITS.title, true)) return;
  if (item.description !== undefined && !boundedText(item.description, AGENT_APPROVAL_LIMITS.description)) return;
  const status = item.status;
  if (status !== "pending" && status !== "approved" && status !== "rejected"
    && status !== "cancelled" && status !== "expired") return;

  let commandPreview: string | undefined;
  if (item.commandPreview !== undefined) {
    if (!boundedText(item.commandPreview, AGENT_APPROVAL_LIMITS.commandPreview)) return;
    commandPreview = sanitizeCommandPreview(item.commandPreview);
  }

  let expiresAt: string | undefined;
  if (item.expiresAt !== undefined) {
    if (!boundedText(item.expiresAt, AGENT_APPROVAL_LIMITS.expiresAt, true)) return;
    expiresAt = item.expiresAt;
  }

  let options: readonly AgentApprovalOption[] | undefined;
  if (item.options !== undefined) {
    options = readApprovalOptions(item.options);
    if (!options) return;
  }

  const result: AgentApproval = { id: item.id, title: item.title, description: item.description, status };
  if (commandPreview !== undefined) result.commandPreview = commandPreview;
  if (expiresAt !== undefined) result.expiresAt = expiresAt;
  if (options !== undefined) result.options = options;
  return result;
}
