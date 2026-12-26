"use client";

import { useId, useState, type KeyboardEvent } from "react";
import {
  AGENT_APPROVAL_LIMITS,
  readAgentPlanApproval,
  readAgentQuestionRequest,
  type AgentApprovalStatus,
  type AgentPlanApproval,
  type AgentPlanDecision,
  type AgentQuestionAnswer,
  type AgentQuestionDraft,
  type AgentQuestionRequest,
  type AgentQuestionSubmission,
} from "./approval-model.js";

function isImeConfirm(event: KeyboardEvent<HTMLInputElement>): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

const defaultStatusLabels: Record<AgentApprovalStatus, string> = {
  pending: "Awaiting review",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
  expired: "Expired",
};

export interface AgentPlanApprovalLabels {
  pending: string;
  approved: string;
  rejected: string;
  cancelled: string;
  expired: string;
  submitting: string;
  approve: string;
  approveAcceptEdits: string;
  requestChanges: string;
  feedbackPlaceholder: string;
  feedbackLabel: string;
  sendFeedback: string;
  back: string;
}

const defaultPlanLabels: AgentPlanApprovalLabels = {
  ...defaultStatusLabels,
  submitting: "Submitting…",
  approve: "Approve",
  approveAcceptEdits: "Approve & accept edits",
  requestChanges: "Request changes",
  feedbackPlaceholder: "What should change? (optional)",
  feedbackLabel: "Plan feedback",
  sendFeedback: "Send feedback",
  back: "Back",
};

export interface AgentPlanApprovalCardProps {
  approval: AgentPlanApproval;
  onDecide?: (decision: AgentPlanDecision) => void;
  submitting?: boolean;
  error?: string;
  disabled?: boolean;
  labels?: Partial<AgentPlanApprovalLabels>;
  className?: string;
}

/** Controlled plan-review card supporting approve, accept-edits, and inline revision feedback. */
export function AgentPlanApprovalCard({
  approval, onDecide, submitting = false, error, disabled = false,
  labels: overrides, className,
}: AgentPlanApprovalCardProps) {
  const titleId = useId();
  const errorId = useId();
  const [revising, setRevising] = useState(false);
  const [feedback, setFeedback] = useState("");
  const request = readAgentPlanApproval(approval);
  if (!request) return null;

  const labels = { ...defaultPlanLabels, ...overrides };
  const pending = request.status === "pending";
  const busy = pending && submitting;
  const message = pending ? error : undefined;
  const canDecide = pending && !busy && !disabled && !!onDecide;

  function submitRevision() {
    if (!canDecide || !request) return;
    const trimmed = feedback.trim();
    onDecide?.(trimmed
      ? { approvalId: request.id, decision: "revise", feedback: trimmed.slice(0, AGENT_APPROVAL_LIMITS.feedback) }
      : { approvalId: request.id, decision: "revise" });
    setRevising(false);
  }

  return <article className={["av-agent-approval", "av-agent-plan-card", className].filter(Boolean).join(" ")}
    data-approval-id={request.id} data-status={request.status} aria-labelledby={titleId}
    aria-describedby={message ? errorId : undefined} aria-busy={busy}>
    <header className="av-agent-approval-header">
      <h3 id={titleId}>{request.title}</h3>
      <span className="av-agent-approval-status" role="status">
        {busy ? labels.submitting : labels[request.status]}
      </span>
    </header>
    {request.plan && <div className="av-agent-plan-body">{request.plan}</div>}
    {request.steps && request.steps.length > 0 && (
      <ol className="av-agent-plan-steps">
        {request.steps.map((step, index) => <li key={index}>{step}</li>)}
      </ol>
    )}
    {message && <p className="av-agent-approval-error" role="alert" id={errorId}>{message}</p>}
    {pending && onDecide && (revising ? (
      <div className="av-agent-plan-feedback">
        <input type="text" aria-label={labels.feedbackLabel} placeholder={labels.feedbackPlaceholder}
          value={feedback} disabled={!canDecide} maxLength={AGENT_APPROVAL_LIMITS.feedback}
          onChange={(event) => setFeedback(event.target.value)}
          onInput={(event) => setFeedback(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !isImeConfirm(event)) {
              event.preventDefault();
              submitRevision();
            } else if (event.key === "Escape") {
              event.preventDefault();
              setRevising(false);
            }
          }} />
        <button type="button" disabled={!canDecide} onClick={() => setRevising(false)}>{labels.back}</button>
        <button type="button" data-primary="true" disabled={!canDecide} onClick={submitRevision}>
          {labels.sendFeedback}
        </button>
      </div>
    ) : (
      <div className="av-agent-approval-actions">
        <button type="button" data-action="revise" disabled={!canDecide} onClick={() => setRevising(true)}>
          {labels.requestChanges}
        </button>
        <button type="button" data-action="accept-edits" disabled={!canDecide}
          onClick={() => canDecide && onDecide({ approvalId: request.id, decision: "approve", acceptEdits: true })}>
          {labels.approveAcceptEdits}
        </button>
        <button type="button" data-primary="true" disabled={!canDecide}
          onClick={() => canDecide && onDecide({ approvalId: request.id, decision: "approve", acceptEdits: false })}>
          {labels.approve}
        </button>
      </div>
    ))}
  </article>;
}

const persistedQuestionDrafts = new Map<string, AgentQuestionDraft>();

export interface AgentQuestionLabels {
  pending: string;
  approved: string;
  rejected: string;
  cancelled: string;
  expired: string;
  submitting: string;
  other: string;
  otherPlaceholder: string;
  previous: string;
  next: string;
  submit: string;
  stepOf: (current: number, total: number) => string;
}

const defaultQuestionLabels: AgentQuestionLabels = {
  ...defaultStatusLabels,
  pending: "Input needed",
  approved: "Submitted",
  submitting: "Submitting…",
  other: "Other",
  otherPlaceholder: "Type a custom answer…",
  previous: "Back",
  next: "Next",
  submit: "Submit",
  stepOf: (current, total) => `${current} / ${total}`,
};

export interface AgentQuestionCardProps {
  request: AgentQuestionRequest;
  draft?: AgentQuestionDraft;
  onDraftChange?: (draft: AgentQuestionDraft) => void;
  onSubmit?: (submission: AgentQuestionSubmission) => void;
  submitting?: boolean;
  error?: string;
  disabled?: boolean;
  labels?: Partial<AgentQuestionLabels>;
  className?: string;
}

function emptyDraft(): AgentQuestionDraft {
  return { page: 0, answers: {} };
}

/** Paginated single/multi-select question card with per-request draft persistence. */
export function AgentQuestionCard({
  request: rawRequest, draft: controlledDraft, onDraftChange, onSubmit,
  submitting = false, error, disabled = false, labels: overrides, className,
}: AgentQuestionCardProps) {
  const titleId = useId();
  const errorId = useId();
  const request = readAgentQuestionRequest(rawRequest);
  const [internalDraft, setInternalDraft] = useState<AgentQuestionDraft>(() => {
    if (!request) return emptyDraft();
    return persistedQuestionDrafts.get(request.id) ?? emptyDraft();
  });

  if (!request) return null;
  const labels = { ...defaultQuestionLabels, ...overrides };
  const draft = controlledDraft ?? persistedQuestionDrafts.get(request.id) ?? internalDraft;
  const total = request.questions.length;
  const page = Math.max(0, Math.min(total - 1, draft.page));
  const current = request.questions[page];
  const answer: AgentQuestionAnswer = draft.answers[current.id] ?? { selected: [] };
  const pending = request.status === "pending";
  const busy = pending && submitting;
  const message = pending ? error : undefined;
  const canInteract = pending && !busy && !disabled && !!onSubmit;

  function updateDraft(next: AgentQuestionDraft) {
    if (!request) return;
    if (!controlledDraft) {
      persistedQuestionDrafts.set(request.id, next);
      setInternalDraft(next);
    }
    onDraftChange?.(next);
  }

  function patchAnswer(questionId: string, patch: Partial<AgentQuestionAnswer>) {
    const previous = draft.answers[questionId] ?? { selected: [] };
    updateDraft({
      page,
      answers: {
        ...draft.answers,
        [questionId]: {
          ...previous,
          ...patch,
          selected: patch.selected ?? previous.selected,
        },
      },
    });
  }

  function toggleOption(optionLabel: string) {
    if (!canInteract) return;
    if (current.multiple) {
      const exists = answer.selected.includes(optionLabel);
      const selected = exists
        ? answer.selected.filter((item) => item !== optionLabel)
        : [...answer.selected, optionLabel];
      patchAnswer(current.id, { selected });
    } else {
      // Preserve custom text in draft while marking the preset option as active.
      patchAnswer(current.id, { selected: [optionLabel], own: false });
    }
  }

  function setCustomText(value: string) {
    if (!canInteract) return;
    patchAnswer(current.id, {
      customText: value.slice(0, AGENT_APPROVAL_LIMITS.answerText),
      own: value.trim().length > 0 ? true : false,
    });
  }

  function submitAll() {
    if (!canInteract || !request) return;
    const answers: AgentQuestionSubmission["answers"] = {};
    for (const q of request.questions) {
      const entry = draft.answers[q.id];
      if (!entry) {
        answers[q.id] = { selected: [] };
        continue;
      }
      const offered = q.options.map((opt) => opt.label);
      const selected = offered.filter((label) => entry.selected.includes(label));
      const trimmedCustom = entry.customText?.trim();
      const useCustom = Boolean(trimmedCustom && (entry.own || q.multiple || selected.length === 0));
      answers[q.id] = useCustom
        ? { selected: q.multiple ? selected : (entry.own ? [] : selected), customText: trimmedCustom }
        : { selected };
    }
    onSubmit?.({ requestId: request.id, answers });
  }

  return <article className={["av-agent-approval", "av-agent-question-card", className].filter(Boolean).join(" ")}
    data-question-request-id={request.id} data-status={request.status} aria-labelledby={titleId}
    aria-describedby={message ? errorId : undefined} aria-busy={busy}>
    <header className="av-agent-approval-header">
      <h3 id={titleId}>{request.title}</h3>
      <span className="av-agent-approval-status" role="status">
        {busy ? labels.submitting : labels[request.status]}
      </span>
    </header>
    {request.description && <p className="av-agent-approval-description">{request.description}</p>}
    <div className="av-agent-question-step">
      <div className="av-agent-question-meta">
        <strong>{current.prompt}</strong>
        {total > 1 && <span className="av-agent-question-pager">{labels.stepOf(page + 1, total)}</span>}
      </div>
      {current.description && <p className="av-agent-question-desc">{current.description}</p>}
      <div className="av-agent-question-options" role={current.multiple ? "group" : "radiogroup"} aria-label={current.prompt}>
        {current.options.map((option) => {
          const active = current.multiple
            ? answer.selected.includes(option.label)
            : !answer.own && answer.selected.includes(option.label);
          return <button key={option.label} type="button" className="av-agent-question-option"
            data-selected={active ? "true" : "false"} aria-pressed={active}
            disabled={!canInteract} onClick={() => toggleOption(option.label)}>
            <span className="av-agent-question-indicator" data-kind={current.multiple ? "check" : "radio"}
              data-selected={active ? "true" : "false"} aria-hidden="true">
              {current.multiple ? (active && (
                <svg viewBox="0 0 12 12" width="10" height="10" fill="none">
                  <path d="M2.5 6.3 5 8.8 9.5 3.6" stroke="currentColor" strokeWidth="1.7"
                    strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )) : (active && <span className="av-agent-question-radio-dot" />)}
            </span>
            <span className="av-agent-question-option-body">
              <strong>{option.label}</strong>
              {option.description && <small>{option.description}</small>}
            </span>
          </button>;
        })}
      </div>
      {current.allowCustom && (
        <label className="av-agent-question-custom" data-active={answer.own ? "true" : "false"}>
          <span>{labels.other}</span>
          <input type="text" value={answer.customText ?? ""}
            placeholder={current.customPlaceholder ?? labels.otherPlaceholder}
            disabled={!canInteract} maxLength={AGENT_APPROVAL_LIMITS.answerText}
            onChange={(event) => setCustomText(event.target.value)}
            onInput={(event) => setCustomText(event.currentTarget.value)}
            onFocus={() => {
              if (!canInteract) return;
              if ((answer.customText ?? "").trim().length > 0 && !answer.own) {
                patchAnswer(current.id, { own: true });
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !isImeConfirm(event)) {
                event.preventDefault();
                if (page < total - 1) updateDraft({ page: page + 1, answers: draft.answers });
                else submitAll();
              }
            }} />
        </label>
      )}
    </div>
    {message && <p className="av-agent-approval-error" role="alert" id={errorId}>{message}</p>}
    {pending && onSubmit && <div className="av-agent-approval-actions">
      {total > 1 && page > 0 && (
        <button type="button" data-action="prev" disabled={busy || disabled}
          onClick={() => updateDraft({ page: page - 1, answers: draft.answers })}>
          {labels.previous}
        </button>
      )}
      {page < total - 1 ? (
        <button type="button" data-primary="true" data-action="next" disabled={busy || disabled}
          onClick={() => updateDraft({ page: page + 1, answers: draft.answers })}>
          {labels.next}
        </button>
      ) : (
        <button type="button" data-primary="true" data-action="submit" disabled={!canInteract} onClick={submitAll}>
          {labels.submit}
        </button>
      )}
    </div>}
  </article>;
}
