"use client";

import { useId, type ReactNode } from "react";

export type AgentQuotaPauseTaskKind = "background" | "queued" | "scheduled";

export type AgentQuotaPauseStatus =
  | "paused_for_quota"
  | "paused"
  | "waiting_approval"
  | "blocked"
  | "failed";

export type AgentQuotaPauseIntent =
  | "view_usage"
  | "resume_anyway"
  | "keep_paused";

export interface AgentQuotaPauseItem {
  id: string;
  taskLabel: string;
  /** Optional host-supplied kind for background, queued, or scheduled work. */
  taskKind?: AgentQuotaPauseTaskKind;
  /** Defaults to "paused_for_quota". Hosts may pass peer states for uniform list rendering. */
  status?: AgentQuotaPauseStatus;
  /** Optional short explanation supplied by the host. */
  detail?: string;
  /** Optional host-supplied quota window label (e.g. "5-hour limit" or "Weekly limit"). */
  quotaWindowLabel?: string;
  /** Optional used percentage from 0 to 100 for the supplied quota window. */
  quotaUsedPercent?: number | null;
  /** Optional host-formatted reset label (e.g. "Resets at 18:00"). */
  resetLabel?: string;
  /** Optional host-formatted expected resume label (e.g. "Expected resume 18:05"). */
  resumeAtLabel?: string;
  /** Optional host-supplied status badge text override. */
  statusLabel?: string;
  icon?: ReactNode;
  busy?: boolean;
  disabled?: boolean;
}

export interface AgentQuotaPauseCardLabels {
  statusPausedForQuota?: string;
  statusPaused?: string;
  statusWaitingApproval?: string;
  statusBlocked?: string;
  statusFailed?: string;
  taskKindBackground?: string;
  taskKindQueued?: string;
  taskKindScheduled?: string;
  quotaWindowPrefix?: string;
  resetPrefix?: string;
  resumeAtPrefix?: string;
  formatUsedPct?: (pct: number) => string;
  viewUsage?: string;
  resumeAnyway?: string;
  keepPaused?: string;
}

export interface AgentQuotaPauseCardProps {
  item: AgentQuotaPauseItem;
  onIntent?: (intent: AgentQuotaPauseIntent, item: AgentQuotaPauseItem) => void;
  onViewUsage?: (item: AgentQuotaPauseItem) => void;
  onResumeAnyway?: (item: AgentQuotaPauseItem) => void;
  onKeepPaused?: (item: AgentQuotaPauseItem) => void;
  compact?: boolean;
  labels?: AgentQuotaPauseCardLabels;
  className?: string;
}

export interface AgentQuotaPauseListLabels extends AgentQuotaPauseCardLabels {
  regionLabel?: string;
  empty?: string;
}

export interface AgentQuotaPauseListProps {
  items: readonly AgentQuotaPauseItem[];
  onIntent?: (intent: AgentQuotaPauseIntent, item: AgentQuotaPauseItem) => void;
  onViewUsage?: (item: AgentQuotaPauseItem) => void;
  onResumeAnyway?: (item: AgentQuotaPauseItem) => void;
  onKeepPaused?: (item: AgentQuotaPauseItem) => void;
  compact?: boolean;
  emptyState?: ReactNode;
  labels?: AgentQuotaPauseListLabels;
  className?: string;
}

const DEFAULT_STATUS_LABELS: Record<AgentQuotaPauseStatus, string> = {
  paused_for_quota: "Paused for quota",
  paused: "Paused",
  waiting_approval: "Waiting for approval",
  blocked: "Blocked",
  failed: "Failed",
};

const DEFAULT_TASK_KIND_LABELS: Record<AgentQuotaPauseTaskKind, string> = {
  background: "Background task",
  queued: "Queued run",
  scheduled: "Scheduled job",
};

function nonEmpty(value?: string | null): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function resolveStatusLabel(
  status: AgentQuotaPauseStatus,
  override?: string,
  labels?: AgentQuotaPauseCardLabels,
): string {
  const custom = nonEmpty(override);
  if (custom) return custom;
  switch (status) {
    case "paused_for_quota":
      return labels?.statusPausedForQuota ?? DEFAULT_STATUS_LABELS.paused_for_quota;
    case "paused":
      return labels?.statusPaused ?? DEFAULT_STATUS_LABELS.paused;
    case "waiting_approval":
      return labels?.statusWaitingApproval ?? DEFAULT_STATUS_LABELS.waiting_approval;
    case "blocked":
      return labels?.statusBlocked ?? DEFAULT_STATUS_LABELS.blocked;
    case "failed":
      return labels?.statusFailed ?? DEFAULT_STATUS_LABELS.failed;
  }
}

function resolveTaskKindLabel(
  kind: AgentQuotaPauseTaskKind,
  labels?: AgentQuotaPauseCardLabels,
): string {
  switch (kind) {
    case "background":
      return labels?.taskKindBackground ?? DEFAULT_TASK_KIND_LABELS.background;
    case "queued":
      return labels?.taskKindQueued ?? DEFAULT_TASK_KIND_LABELS.queued;
    case "scheduled":
      return labels?.taskKindScheduled ?? DEFAULT_TASK_KIND_LABELS.scheduled;
  }
}

function StatusGlyph({ status }: { status: AgentQuotaPauseStatus }) {
  switch (status) {
    case "paused_for_quota":
      // Gauge with pause indicator: visually distinct from generic pause bars, approval clock, block, or error.
      return (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
          <path
            d="M2.5 11.25a6 6 0 1 1 11 0"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path d="M6.5 7.25v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M9.5 7.25v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "paused":
      return (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.4" />
          <path d="M6.5 5.75v4.5M9.5 5.75v4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "waiting_approval":
      return (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
          <path
            d="M8 2.25 13 4.2v3.95c0 2.95-2.05 5.05-5 5.95-2.95-.9-5-3-5-5.95V4.2L8 2.25Z"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M8 5.75V8.5M8 10.75h.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "blocked":
      return (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.4" />
          <path d="M4.2 11.8 11.8 4.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case "failed":
      return (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.4" />
          <path d="m5.75 5.75 4.5 4.5m0-4.5-4.5 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
  }
}

/**
 * Controlled notice card for background tasks, queued runs, or scheduled jobs
 * held because usage reached a host-defined quota threshold. The host owns
 * thresholds, reset formatting, scheduling, and policy; actions only emit intents.
 */
export function AgentQuotaPauseCard({
  item,
  onIntent,
  onViewUsage,
  onResumeAnyway,
  onKeepPaused,
  compact = false,
  labels,
  className,
}: AgentQuotaPauseCardProps) {
  const titleId = useId();
  const detailId = useId();
  const metaId = useId();

  const status: AgentQuotaPauseStatus = item.status ?? "paused_for_quota";
  const isQuotaHold = status === "paused_for_quota";
  const isDisabled = Boolean(item.disabled || item.busy);

  const detail = nonEmpty(item.detail);
  const quotaWindowLabel = nonEmpty(item.quotaWindowLabel);
  const resetLabel = nonEmpty(item.resetLabel);
  const resumeAtLabel = nonEmpty(item.resumeAtLabel);
  const hasUsedPercent =
    typeof item.quotaUsedPercent === "number" && Number.isFinite(item.quotaUsedPercent);
  const clampedUsedPct = hasUsedPercent
    ? Math.max(0, Math.min(100, Math.round(item.quotaUsedPercent!)))
    : undefined;

  const statusLabel = resolveStatusLabel(status, item.statusLabel, labels);
  const taskKindLabel = item.taskKind ? resolveTaskKindLabel(item.taskKind, labels) : undefined;
  const quotaWindowPrefix = labels?.quotaWindowPrefix ?? "Quota window";
  const resetPrefix = labels?.resetPrefix ?? "Reset";
  const resumeAtPrefix = labels?.resumeAtPrefix ?? "Resume";
  const formatUsedPct = labels?.formatUsedPct ?? ((pct: number) => `${pct}% used`);

  const viewUsageLabel = labels?.viewUsage ?? "View usage";
  const resumeAnywayLabel = labels?.resumeAnyway ?? "Resume anyway";
  const keepPausedLabel = labels?.keepPaused ?? "Keep paused";

  const canViewUsage = Boolean(onViewUsage || onIntent);
  const canResumeAnyway = Boolean(onResumeAnyway || onIntent) && isQuotaHold;
  const canKeepPaused = Boolean(onKeepPaused || onIntent) && isQuotaHold;
  const showActions = canViewUsage || canResumeAnyway || canKeepPaused;

  const hasQuotaMeta = Boolean(quotaWindowLabel || resetLabel || resumeAtLabel || hasUsedPercent);
  const describedBy = [detail ? detailId : "", hasQuotaMeta ? metaId : ""].filter(Boolean).join(" ") || undefined;

  const emit = (intent: AgentQuotaPauseIntent) => {
    if (isDisabled) return;
    if (intent === "view_usage") onViewUsage?.(item);
    else if (intent === "resume_anyway") onResumeAnyway?.(item);
    else if (intent === "keep_paused") onKeepPaused?.(item);
    onIntent?.(intent, item);
  };

  const classes = [
    "av-agent-quota-pause-card",
    compact ? "av-agent-quota-pause-card--compact" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <article
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      data-slot="quota-pause-card"
      data-task-id={item.id}
      data-task-kind={item.taskKind}
      data-status={status}
      data-quota-hold={isQuotaHold ? "true" : "false"}
      data-compact={compact ? "true" : "false"}
      className={classes}
    >
      <div className="av-agent-quota-pause-header">
        <div className="av-agent-quota-pause-heading">
          <span className="av-agent-quota-pause-icon" aria-hidden="true">
            {item.icon ?? <StatusGlyph status={status} />}
          </span>
          <div className="av-agent-quota-pause-title-group">
            <h3 id={titleId} className="av-agent-quota-pause-title" data-slot="quota-pause-task">
              {item.taskLabel}
            </h3>
            {taskKindLabel ? (
              <span className="av-agent-quota-pause-kind" data-slot="quota-pause-kind">
                {taskKindLabel}
              </span>
            ) : null}
          </div>
        </div>
        <span
          className="av-agent-quota-pause-status"
          data-slot="quota-pause-status"
          data-status={status}
        >
          {statusLabel}
        </span>
      </div>

      {detail ? (
        <p id={detailId} className="av-agent-quota-pause-detail" data-slot="quota-pause-detail">
          {detail}
        </p>
      ) : null}

      {hasQuotaMeta ? (
        <div id={metaId} className="av-agent-quota-pause-meta" data-slot="quota-pause-meta">
          {quotaWindowLabel ? (
            <span className="av-agent-quota-pause-meta-item" data-slot="quota-pause-window">
              <span className="av-agent-quota-pause-meta-label">{quotaWindowPrefix}:</span>{" "}
              <span className="av-agent-quota-pause-meta-value">{quotaWindowLabel}</span>
            </span>
          ) : null}

          {resetLabel ? (
            <span className="av-agent-quota-pause-meta-item" data-slot="quota-pause-reset">
              <span className="av-agent-quota-pause-meta-label">{resetPrefix}:</span>{" "}
              <span className="av-agent-quota-pause-meta-value">{resetLabel}</span>
            </span>
          ) : null}

          {resumeAtLabel ? (
            <span className="av-agent-quota-pause-meta-item" data-slot="quota-pause-resume-at">
              <span className="av-agent-quota-pause-meta-label">{resumeAtPrefix}:</span>{" "}
              <span className="av-agent-quota-pause-meta-value">{resumeAtLabel}</span>
            </span>
          ) : null}

          {clampedUsedPct !== undefined ? (
            <div className="av-agent-quota-pause-meter" data-slot="quota-pause-meter">
              <div className="av-agent-quota-pause-meter-meta">
                <span>{quotaWindowLabel ?? quotaWindowPrefix}</span>
                <span className="av-agent-quota-pause-meter-pct">{formatUsedPct(clampedUsedPct)}</span>
              </div>
              <div
                role="progressbar"
                aria-label={quotaWindowLabel ?? quotaWindowPrefix}
                aria-valuenow={clampedUsedPct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="av-agent-quota-pause-track"
              >
                <div
                  className="av-agent-quota-pause-fill"
                  style={{ width: `${Math.max(2, clampedUsedPct)}%` }}
                />
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {showActions ? (
        <div className="av-agent-quota-pause-actions" data-slot="quota-pause-actions">
          {canViewUsage ? (
            <button
              type="button"
              data-slot="quota-pause-action-view-usage"
              data-intent="view_usage"
              aria-label={`${viewUsageLabel}: ${item.taskLabel}`}
              disabled={isDisabled}
              onClick={() => emit("view_usage")}
              className="av-agent-quota-pause-btn av-agent-quota-pause-btn--primary"
            >
              {viewUsageLabel}
            </button>
          ) : null}

          {canResumeAnyway ? (
            <button
              type="button"
              data-slot="quota-pause-action-resume-anyway"
              data-intent="resume_anyway"
              aria-label={`${resumeAnywayLabel}: ${item.taskLabel}`}
              disabled={isDisabled}
              onClick={() => emit("resume_anyway")}
              className="av-agent-quota-pause-btn av-agent-quota-pause-btn--secondary"
            >
              {resumeAnywayLabel}
            </button>
          ) : null}

          {canKeepPaused ? (
            <button
              type="button"
              data-slot="quota-pause-action-keep-paused"
              data-intent="keep_paused"
              aria-label={`${keepPausedLabel}: ${item.taskLabel}`}
              disabled={isDisabled}
              onClick={() => emit("keep_paused")}
              className="av-agent-quota-pause-btn av-agent-quota-pause-btn--ghost"
            >
              {keepPausedLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/**
 * Compact vertical list of controlled quota-pause cards suited for sidebars,
 * HUD drawers, or desktop panels without imposing a scheduling shell.
 */
export function AgentQuotaPauseList({
  items,
  onIntent,
  onViewUsage,
  onResumeAnyway,
  onKeepPaused,
  compact = true,
  emptyState,
  labels,
  className,
}: AgentQuotaPauseListProps) {
  const classes = [
    "av-agent-quota-pause-list",
    compact ? "av-agent-quota-pause-list--compact" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  if (items.length === 0) {
    return (
      <section
        aria-label={labels?.regionLabel ?? "Quota-paused tasks"}
        data-slot="quota-pause-list"
        data-empty="true"
        className={classes}
      >
        {emptyState ?? (
          <p className="av-agent-quota-pause-empty" data-slot="quota-pause-empty">
            {labels?.empty ?? "No tasks paused for quota."}
          </p>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label={labels?.regionLabel ?? "Quota-paused tasks"}
      data-slot="quota-pause-list"
      data-empty="false"
      className={classes}
    >
      {items.map((item) => (
        <AgentQuotaPauseCard
          key={item.id}
          item={item}
          compact={compact}
          labels={labels}
          onIntent={onIntent}
          onViewUsage={onViewUsage}
          onResumeAnyway={onResumeAnyway}
          onKeepPaused={onKeepPaused}
        />
      ))}
    </section>
  );
}
