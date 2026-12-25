"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { readAgentApproval, type AgentApproval, type AgentApprovalDecision } from "./approval-model.js";

export interface AgentApprovalLabels {
  pending: string;
  approved: string;
  rejected: string;
  cancelled: string;
  expired: string;
  submitting: string;
  approve: string;
  approveSession: string;
  reject: string;
}

const englishLabels: AgentApprovalLabels = {
  pending: "Awaiting approval",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
  expired: "Expired",
  submitting: "Submitting decision…",
  approve: "Approve",
  approveSession: "Allow session",
  reject: "Reject",
};

export interface AgentApprovalCardProps {
  approval: AgentApproval;
  /** Omit on read-only surfaces. The host handles errors and publishes the next snapshot. */
  onDecide?: (decision: AgentApprovalDecision) => void;
  /** Multi-option decision intent handler when `approval.options` is provided. */
  onSelectOption?: (selection: { approvalId: string; optionId: string }) => void;
  /** Remains true until the host confirms the result or reports an error. */
  submitting?: boolean;
  error?: string;
  disabled?: boolean;
  /** When true, exposes a session-scoped allow action alongside one-time approval. */
  allowSession?: boolean;
  /** Compact inline diff preview rendered safely as escaped text lines. */
  diff?: { removed?: string; added?: string };
  labels?: Partial<AgentApprovalLabels>;
  className?: string;
  /** Host-rendered details, such as a command or diff preview. */
  children?: ReactNode;
  /** Optional custom action controls for host-specific multi-option approval flows. */
  actions?: ReactNode;
}

function formatCountdown(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem === 0 ? `${minutes}m` : `${minutes}m ${rem}s`;
}

function splitLines(value: string | undefined): string[] {
  if (!value) return [];
  return value.split(/\r?\n/);
}

/** Controlled approval view: clicks emit intent; only props can resolve the request. */
export function AgentApprovalCard({
  approval, onDecide, onSelectOption, submitting = false, error, disabled = false,
  allowSession = false, diff, labels: overrides, className, children, actions,
}: AgentApprovalCardProps) {
  const titleId = useId();
  const descriptionId = useId();
  const errorId = useId();
  const request = readAgentApproval(approval);

  const expiresMs = request?.status === "pending" && request.expiresAt
    ? Date.parse(request.expiresAt)
    : Number.NaN;
  const hasCountdown = Number.isFinite(expiresMs);

  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    hasCountdown ? Math.max(0, Math.ceil((expiresMs - Date.now()) / 1000)) : 0,
  );

  useEffect(() => {
    if (!hasCountdown) {
      setRemainingSeconds(0);
      return;
    }
    const compute = () => Math.max(0, Math.ceil((expiresMs - Date.now()) / 1000));
    const initial = compute();
    setRemainingSeconds(initial);
    if (initial <= 0) return;
    const timer = setInterval(() => {
      const next = compute();
      setRemainingSeconds(next);
      if (next <= 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [hasCountdown, expiresMs]);

  if (!request) return null;
  const labels = { ...englishLabels, ...overrides };
  const pending = request.status === "pending";
  const busy = pending && submitting;
  const message = pending ? error : undefined;
  const hasOptions = Boolean(request.options?.length) && Boolean(onSelectOption);
  const canDecide = pending && !busy && !disabled && !!onDecide;
  const canSelectOption = pending && !busy && !disabled && hasOptions;
  const approvalId = request.id;
  const describedBy = [request.description && descriptionId, message && errorId].filter(Boolean).join(" ") || undefined;
  const removedLines = splitLines(diff?.removed);
  const addedLines = splitLines(diff?.added);
  const hasDiff = removedLines.length > 0 || addedLines.length > 0;

  function decide(decision: AgentApprovalDecision["decision"], scope?: AgentApprovalDecision["scope"]) {
    if (!canDecide) return;
    onDecide?.(scope ? { approvalId, decision, scope } : { approvalId, decision });
  }

  return <article className={["av-agent-approval", className].filter(Boolean).join(" ")}
    data-approval-id={request.id} data-status={request.status} aria-labelledby={titleId}
    aria-describedby={describedBy} aria-busy={busy}>
    <header className="av-agent-approval-header">
      <h3 id={titleId}>{request.title}</h3>
      <span className="av-agent-approval-status" role="status">
        {busy ? labels.submitting : labels[request.status]}
      </span>
      {pending && hasCountdown && remainingSeconds > 0 && (
        <span className="av-agent-approval-countdown" data-countdown="true">
          {formatCountdown(remainingSeconds)}
        </span>
      )}
    </header>
    {request.description && <p className="av-agent-approval-description" id={descriptionId}>{request.description}</p>}
    {request.commandPreview && <pre className="av-agent-approval-command">{request.commandPreview}</pre>}
    {hasDiff && <div className="av-agent-approval-diff" role="region" aria-label="Change preview">
      {removedLines.map((line, index) => (
        <div key={`r-${index}`} className="av-agent-approval-diff-line" data-diff="remove">
          <span aria-hidden="true">−</span><span>{line}</span>
        </div>
      ))}
      {addedLines.map((line, index) => (
        <div key={`a-${index}`} className="av-agent-approval-diff-line" data-diff="add">
          <span aria-hidden="true">+</span><span>{line}</span>
        </div>
      ))}
    </div>}
    {children && <div className="av-agent-approval-details">{children}</div>}
    {message && <p className="av-agent-approval-error" role="alert" id={errorId}>{message}</p>}
    {pending && actions ? (
      <div className="av-agent-approval-actions">{actions}</div>
    ) : pending && hasOptions ? (
      <div className="av-agent-approval-actions">
        {request.options!.map((option) => (
          <button
            key={option.id}
            type="button"
            data-option-id={option.id}
            data-tone={option.tone ?? "default"}
            data-primary={option.tone === "primary" ? "true" : undefined}
            data-danger={option.tone === "danger" ? "true" : undefined}
            title={option.description}
            disabled={!canSelectOption}
            onClick={() => {
              if (canSelectOption) onSelectOption?.({ approvalId, optionId: option.id });
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
    ) : pending && onDecide && (
      <div className="av-agent-approval-actions">
        <button type="button" disabled={!canDecide} onClick={() => decide("reject")}>{labels.reject}</button>
        {allowSession && (
          <button type="button" data-scope="session" disabled={!canDecide} onClick={() => decide("approve", "session")}>
            {labels.approveSession}
          </button>
        )}
        <button type="button" data-primary="true" disabled={!canDecide} onClick={() => decide("approve", allowSession ? "once" : undefined)}>
          {labels.approve}
        </button>
      </div>
    )}
  </article>;
}
