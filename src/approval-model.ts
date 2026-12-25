export const AGENT_APPROVAL_SCHEMA = "auroraview.approval/v1" as const;

export const AGENT_APPROVAL_LIMITS = Object.freeze({
  id: 256,
  title: 512,
  description: 16_384,
  commandPreview: 8_192,
  expiresAt: 64,
  optionId: 128,
  optionLabel: 256,
  optionDescription: 512,
  maxOptions: 8,
  planText: 32_768,
  feedback: 4_096,
  questions: 24,
  options: 32,
  optionDetail: 1_024,
  answerText: 4_096,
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
  /** Optional host-supported approval scope when approving. */
  scope?: "once" | "session";
}

/** A host-owned plan review snapshot. */
export interface AgentPlanApproval {
  id: string;
  title: string;
  plan: string;
  steps?: readonly string[];
  status: AgentApprovalStatus;
}

/** Intent emitted from a plan review card. */
export type AgentPlanDecision =
  | { approvalId: string; decision: "approve"; acceptEdits: boolean }
  | { approvalId: string; decision: "revise"; feedback?: string };

export interface AgentQuestionOption {
  label: string;
  description?: string;
}

export interface AgentQuestionItem {
  id: string;
  prompt: string;
  description?: string;
  options: readonly AgentQuestionOption[];
  multiple?: boolean;
  allowCustom?: boolean;
  customPlaceholder?: string;
}

export interface AgentQuestionRequest {
  id: string;
  title: string;
  description?: string;
  questions: readonly AgentQuestionItem[];
  status: AgentApprovalStatus;
}

export interface AgentQuestionAnswer {
  selected: string[];
  customText?: string;
  /** True when the custom input is the active answer rather than preset selections. */
  own?: boolean;
}

export interface AgentQuestionDraft {
  page: number;
  answers: Record<string, AgentQuestionAnswer>;
}

export interface AgentQuestionSubmission {
  requestId: string;
  answers: Record<string, { selected: string[]; customText?: string }>;
}

function boundedText(value: unknown, limit: number, required = false): value is string {
  return typeof value === "string" && value.length <= limit && (!required || !!value.trim());
}

function isStatus(value: unknown): value is AgentApprovalStatus {
  return value === "pending" || value === "approved" || value === "rejected"
    || value === "cancelled" || value === "expired";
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
  if (!isStatus(item.status)) return;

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

  const result: AgentApproval = { id: item.id, title: item.title, description: item.description, status: item.status };
  if (commandPreview !== undefined) result.commandPreview = commandPreview;
  if (expiresAt !== undefined) result.expiresAt = expiresAt;
  if (options !== undefined) result.options = options;
  return result;
}

/** Validate host-owned plan review payloads. */
export function readAgentPlanApproval(value: unknown): AgentPlanApproval | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const item = value as Record<string, unknown>;
  if (item.schema !== undefined && item.schema !== AGENT_APPROVAL_SCHEMA) return;
  if (!boundedText(item.id, AGENT_APPROVAL_LIMITS.id, true)
    || !boundedText(item.title, AGENT_APPROVAL_LIMITS.title, true)
    || !boundedText(item.plan, AGENT_APPROVAL_LIMITS.planText)) return;
  if (!isStatus(item.status)) return;
  let steps: string[] | undefined;
  if (item.steps !== undefined) {
    if (!Array.isArray(item.steps) || item.steps.length > 128) return;
    steps = [];
    for (const step of item.steps) {
      if (!boundedText(step, AGENT_APPROVAL_LIMITS.title, true)) return;
      steps.push(step);
    }
  }
  return { id: item.id, title: item.title, plan: item.plan, ...(steps ? { steps } : {}), status: item.status };
}

/** Validate host-owned paginated question payloads. */
export function readAgentQuestionRequest(value: unknown): AgentQuestionRequest | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const item = value as Record<string, unknown>;
  if (item.schema !== undefined && item.schema !== AGENT_APPROVAL_SCHEMA) return;
  if (!boundedText(item.id, AGENT_APPROVAL_LIMITS.id, true)
    || !boundedText(item.title, AGENT_APPROVAL_LIMITS.title, true)) return;
  if (item.description !== undefined && !boundedText(item.description, AGENT_APPROVAL_LIMITS.description)) return;
  if (!isStatus(item.status)) return;
  if (!Array.isArray(item.questions) || item.questions.length === 0 || item.questions.length > AGENT_APPROVAL_LIMITS.questions) return;
  const questions: AgentQuestionItem[] = [];
  const seen = new Set<string>();
  for (const raw of item.questions) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
    const q = raw as Record<string, unknown>;
    if (!boundedText(q.id, AGENT_APPROVAL_LIMITS.id, true) || seen.has(q.id)) return;
    if (!boundedText(q.prompt, AGENT_APPROVAL_LIMITS.title, true)) return;
    if (q.description !== undefined && !boundedText(q.description, AGENT_APPROVAL_LIMITS.description)) return;
    if (!Array.isArray(q.options) || q.options.length > AGENT_APPROVAL_LIMITS.options) return;
    const options: AgentQuestionOption[] = [];
    for (const optRaw of q.options) {
      if (!optRaw || typeof optRaw !== "object" || Array.isArray(optRaw)) return;
      const opt = optRaw as Record<string, unknown>;
      if (!boundedText(opt.label, AGENT_APPROVAL_LIMITS.optionLabel, true)) return;
      if (opt.description !== undefined && !boundedText(opt.description, AGENT_APPROVAL_LIMITS.optionDetail)) return;
      options.push({ label: opt.label, ...(opt.description !== undefined ? { description: opt.description } : {}) });
    }
    seen.add(q.id);
    questions.push({
      id: q.id,
      prompt: q.prompt,
      ...(q.description !== undefined ? { description: q.description } : {}),
      options,
      ...(typeof q.multiple === "boolean" ? { multiple: q.multiple } : {}),
      ...(typeof q.allowCustom === "boolean" ? { allowCustom: q.allowCustom } : {}),
      ...(boundedText(q.customPlaceholder, AGENT_APPROVAL_LIMITS.optionLabel) ? { customPlaceholder: q.customPlaceholder } : {}),
    });
  }
  return {
    id: item.id,
    title: item.title,
    ...(item.description !== undefined ? { description: item.description } : {}),
    questions,
    status: item.status,
  };
}
