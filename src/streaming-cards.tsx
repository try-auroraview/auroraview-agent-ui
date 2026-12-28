"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AgentToolIcon, type AgentToolIconName } from "./icons.js";
import {
  formatElapsedDuration,
  useActivityClock,
  useSmoothStreamedText,
} from "./input-boundary.js";

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** Schemes that can execute script or access host files; never forwarded to host callbacks. */
const BLOCKED_SOURCE_URL = /^(?:javascript|vbscript|data|file):/i;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/u;

function isSafeSourceUrl(url: string | undefined): boolean {
  if (url === undefined) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (CONTROL_CHARS.test(trimmed)) return false;
  const compact = trimmed.replace(/\s+/gu, "");
  return !BLOCKED_SOURCE_URL.test(compact);
}

function resolveSourceHost(source: AgentSourceItem): string | undefined {
  if (source.host?.trim()) return source.host.trim();
  if (!source.url || !isSafeSourceUrl(source.url)) return undefined;
  try {
    const parsed = new URL(source.url.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.hostname.replace(/^www\./i, "");
    }
  } catch {
    // Non-HTTP or relative URL; omit fallback hostname.
  }
  return undefined;
}

function formatDurationTemplate(template: string, duration: string): string {
  return template.includes("{duration}")
    ? template.replaceAll("{duration}", duration)
    : `${template} ${duration}`;
}

function formatCheckpointTimestamp(timestamp: Date | string): { text: string; dateTime?: string } | undefined {
  const formatter = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  if (timestamp instanceof Date) {
    if (Number.isNaN(timestamp.getTime())) return undefined;
    return { text: formatter.format(timestamp), dateTime: timestamp.toISOString() };
  }
  const trimmed = timestamp.trim();
  if (!trimmed) return undefined;
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime()) && /\d{4}-\d{2}-\d{2}|GMT|UTC/i.test(trimmed)) {
    return { text: formatter.format(parsed), dateTime: parsed.toISOString() };
  }
  return { text: trimmed };
}

/* -------------------------------------------------------------------------- */
/* 1. AgentActivityDots                                                       */
/* -------------------------------------------------------------------------- */

export type AgentActivityDotsVariant = "compact" | "regular" | "typing";

export interface AgentActivityDotsProps {
  variant?: AgentActivityDotsVariant;
  label?: string;
  className?: string;
}

/** Calm 3-dot staggered pulse indicator (prefers-reduced-motion safe). */
export function AgentActivityDots({
  variant = "regular",
  label,
  className,
}: AgentActivityDotsProps) {
  const trimmedLabel = label?.trim();
  return (
    <span
      className={cx("av-agent-dots", className)}
      data-variant={variant}
      role={trimmedLabel ? "status" : undefined}
      aria-label={trimmedLabel || undefined}
      aria-live={trimmedLabel ? "polite" : undefined}
      aria-hidden={trimmedLabel ? undefined : true}
    >
      <span className="av-agent-dot" aria-hidden="true" />
      <span className="av-agent-dot" aria-hidden="true" />
      <span className="av-agent-dot" aria-hidden="true" />
    </span>
  );
}

/** Host-normalized public activity phase. Never infer one from tool names or prose. */
export type AgentActivityPhase =
  | "idle" | "thinking" | "reading" | "searching" | "executing" | "files"
  | "streaming" | "approval" | "paused" | "cancelled" | "error" | "done";

export interface AgentActivityIndicatorProps {
  phase: AgentActivityPhase;
  /** Optional localized status label. Omit when adjacent text already labels the icon. */
  label?: string;
  className?: string;
}

const activityIcons: Partial<Record<AgentActivityPhase, AgentToolIconName>> = {
  idle: "quota-ring", thinking: "quota-ring", reading: "element-picker",
  searching: "zoom-in", executing: "plan-steps", files: "diff-code",
  streaming: "live-stream", approval: "profile-lock", paused: "pause-stream",
  done: "approval-check",
};

/** Compact activity glyph: only active, visible phases animate. Terminal and approval states are static. */
export function AgentActivityIndicator({ phase, label, className }: AgentActivityIndicatorProps) {
  const active = phase === "thinking" || phase === "reading" || phase === "searching"
    || phase === "executing" || phase === "files" || phase === "streaming";
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!active || typeof document === "undefined") return;
    const update = () => setVisible(!document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [active]);
  const icon = activityIcons[phase];
  return <span className={cx("av-agent-activity-indicator", className)}
    data-phase={phase} data-animated={active && visible}
    role={label ? "status" : undefined} aria-label={label || undefined}
    aria-hidden={label ? undefined : true}>
    {icon ? <AgentToolIcon name={icon} size={16} decorative />
      : <span aria-hidden="true">{phase === "error" ? "!" : phase === "cancelled" ? "×" : "·"}</span>}
  </span>;
}

/* -------------------------------------------------------------------------- */
/* 2. AgentStreamingCard                                                      */
/* -------------------------------------------------------------------------- */

export type AgentStreamingStatus =
  | "idle"
  | "thinking"
  | "streaming"
  | "running"
  | "done"
  | "error"
  | "paused";

export type AgentStreamingCardVariant = "card" | "inline" | "borderless";

export interface AgentStreamingCardLabels {
  idle: string;
  thinking: string;
  streaming: string;
  running: string;
  done: string;
  error: string;
  paused: string;
  expand: string;
  collapse: string;
  progress: string;
}

const englishStreamingCardLabels: AgentStreamingCardLabels = {
  idle: "Idle",
  thinking: "Thinking…",
  streaming: "Streaming…",
  running: "Running…",
  done: "Done",
  error: "Error",
  paused: "Paused",
  expand: "Expand",
  collapse: "Collapse",
  progress: "Progress",
};

export interface AgentStreamingCardProps {
  title: string;
  subtitle?: string;
  badge?: string;
  icon?: ReactNode;
  status: AgentStreamingStatus;
  /** More specific public phase, supplied by a host only while status is running. */
  activityPhase?: Extract<AgentActivityPhase, "reading" | "searching" | "executing" | "files">;
  activityLabels?: Partial<Record<AgentActivityPhase, string>>;
  streamingText?: string;
  smooth?: boolean;
  children?: ReactNode;
  elapsedMs?: number;
  liveClock?: boolean;
  clockKey?: string;
  progress?: number;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  variant?: AgentStreamingCardVariant;
  headerActions?: ReactNode;
  footer?: ReactNode;
  labels?: Partial<AgentStreamingCardLabels>;
  className?: string;
}

/** Reusable live streaming card primitive with smooth text reveal, live clock, and progress bar. */
export function AgentStreamingCard({
  title,
  subtitle,
  badge,
  icon,
  status,
  activityPhase,
  activityLabels,
  streamingText,
  smooth = true,
  children,
  elapsedMs,
  liveClock = false,
  clockKey,
  progress,
  collapsible = false,
  defaultExpanded = true,
  expanded: controlledExpanded,
  onExpandedChange,
  variant = "card",
  headerActions,
  footer,
  labels: overrides,
  className,
}: AgentStreamingCardProps) {
  const titleId = useId();
  const bodyId = useId();
  const [internalExpanded, setInternalExpanded] = useState(defaultExpanded);

  const isActive = status === "thinking" || status === "streaming" || status === "running";
  const shouldTick = liveClock && isActive && elapsedMs === undefined;
  const liveMs = useActivityClock(shouldTick, clockKey);

  const rawText = streamingText ?? "";
  const smoothText = useSmoothStreamedText(rawText, smooth && status === "streaming" && rawText.length > 0);
  const shownText = smooth ? smoothText : rawText;

  const isControlled = controlledExpanded !== undefined;
  const isExpanded = collapsible ? (isControlled ? controlledExpanded : internalExpanded) : true;
  const labels = { ...englishStreamingCardLabels, ...overrides };

  const resolvedElapsedMs =
    elapsedMs !== undefined && Number.isFinite(elapsedMs)
      ? Math.max(0, elapsedMs)
      : liveClock && (isActive || liveMs > 0)
        ? liveMs
        : undefined;

  const clampedProgress =
    typeof progress === "number" && Number.isFinite(progress)
      ? Math.max(0, Math.min(100, progress))
      : undefined;

  const hasBody = shownText.length > 0 || children !== undefined && children !== null && children !== false;

  function toggleExpanded() {
    if (!collapsible) return;
    const next = !isExpanded;
    if (!isControlled) setInternalExpanded(next);
    onExpandedChange?.(next);
  }

  const phase: AgentActivityPhase = status === "running" ? activityPhase ?? "thinking" : status;
  const phaseLabel = phase === "reading" ? "Reading…" : phase === "searching" ? "Searching…"
    : phase === "files" ? "Working on files…" : labels[status];
  const statusIndicator = <AgentActivityIndicator phase={phase} />;

  const headingContent = (
    <>
      {icon && <span className="av-agent-streaming-icon" aria-hidden="true">{icon}</span>}
      <span className="av-agent-streaming-titles">
        <span className="av-agent-streaming-title-row">
          <span id={titleId} className="av-agent-streaming-title">{title}</span>
          {badge && <span className="av-agent-streaming-badge">{badge}</span>}
        </span>
        {subtitle && <span className="av-agent-streaming-subtitle">{subtitle}</span>}
      </span>
      <span className="av-agent-streaming-meta">
        <span className="av-agent-streaming-status" role="status" aria-live="polite">
          {statusIndicator}
          <span>{activityLabels?.[phase] ?? phaseLabel}</span>
        </span>
        {resolvedElapsedMs !== undefined && (
          <span className="av-agent-streaming-elapsed">
            {formatElapsedDuration(resolvedElapsedMs)}
          </span>
        )}
        {collapsible && (
          <span className="av-agent-streaming-chevron" aria-hidden="true">
            {isExpanded ? "⌄" : "›"}
          </span>
        )}
      </span>
    </>
  );

  return (
    <article
      className={cx("av-agent-streaming-card", className)}
      data-status={status}
      data-variant={variant}
      data-active={isActive}
      aria-labelledby={titleId}
      aria-busy={isActive || undefined}
    >
      {clampedProgress !== undefined && (
        <div
          className="av-agent-streaming-progress"
          role="progressbar"
          aria-label={labels.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(clampedProgress)}
        >
          <div
            className="av-agent-streaming-progress-fill"
            style={{ width: `${clampedProgress}%` }}
          />
        </div>
      )}

      <header className="av-agent-streaming-header">
        {collapsible ? (
          <button
            type="button"
            className="av-agent-streaming-toggle"
            aria-expanded={isExpanded}
            aria-controls={bodyId}
            title={isExpanded ? labels.collapse : labels.expand}
            onClick={toggleExpanded}
          >
            {headingContent}
          </button>
        ) : (
          <div className="av-agent-streaming-heading">{headingContent}</div>
        )}
        {headerActions && <div className="av-agent-streaming-header-actions">{headerActions}</div>}
      </header>

      {isExpanded && hasBody && (
        <div id={bodyId} className="av-agent-streaming-body">
          {shownText.length > 0 && (
            <div className="av-agent-streaming-text">
              {shownText}
              {status === "streaming" && <span className="av-agent-streaming-caret" aria-hidden="true" />}
            </div>
          )}
          {children}
        </div>
      )}

      {isExpanded && footer && (
        <footer className="av-agent-streaming-footer">{footer}</footer>
      )}
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentReasoningCard                                                      */
/* -------------------------------------------------------------------------- */

export type AgentReasoningStepKind = "search" | "read" | "command" | "think" | "context" | "tool";

export type AgentReasoningStepStatus = "pending" | "running" | "completed" | "failed";

export interface AgentReasoningStep {
  id: string;
  kind?: AgentReasoningStepKind;
  label: string;
  detail?: string;
  status?: AgentReasoningStepStatus;
  durationMs?: number;
  filePath?: string;
}

export type AgentReasoningDisplayMode = "minimal" | "steps_only" | "expanded" | "hidden";

export interface AgentReasoningLabels {
  thinking: string;
  thoughtFor: string;
  thoughtProcess: string;
  showReasoning: string;
  hideReasoning: string;
  step: string;
  steps: string;
  tokens: string;
  openFile: string;
}

const englishReasoningLabels: AgentReasoningLabels = {
  thinking: "Thinking…",
  thoughtFor: "Thought for {duration}",
  thoughtProcess: "Thought process",
  showReasoning: "Show reasoning",
  hideReasoning: "Hide reasoning",
  step: "step",
  steps: "steps",
  tokens: "tokens",
  openFile: "Open file",
};

export interface AgentReasoningCardProps {
  content?: string;
  steps?: readonly AgentReasoningStep[];
  streaming?: boolean;
  durationMs?: number;
  clockKey?: string;
  tokenCount?: number;
  displayMode?: AgentReasoningDisplayMode;
  defaultExpanded?: boolean;
  summary?: string;
  onOpenFile?: (filePath: string, step: AgentReasoningStep) => void;
  labels?: Partial<AgentReasoningLabels>;
  className?: string;
}

const reasoningKindGlyph: Record<AgentReasoningStepKind, string> = {
  search: "⌕",
  read: "≡",
  command: "$",
  think: "◦",
  context: "◈",
  tool: "◇",
};

const reasoningStatusGlyph: Record<AgentReasoningStepStatus, string> = {
  pending: "○",
  running: "◌",
  completed: "✓",
  failed: "!",
};

/** Borderless chain-of-thought disclosure card with monochrome steps and live elapsed clock. */
export function AgentReasoningCard({
  content,
  steps,
  streaming = false,
  durationMs,
  clockKey,
  tokenCount,
  displayMode = "minimal",
  defaultExpanded,
  summary,
  onOpenFile,
  labels: overrides,
  className,
}: AgentReasoningCardProps) {
  const detailsId = useId();
  const [expanded, setExpanded] = useState(
    () => defaultExpanded ?? (displayMode === "expanded" || displayMode === "steps_only"),
  );
  const prevModeRef = useRef<AgentReasoningDisplayMode>(displayMode);

  useEffect(() => {
    if (prevModeRef.current !== displayMode) {
      prevModeRef.current = displayMode;
      if (displayMode === "expanded" || displayMode === "steps_only") {
        setExpanded(true);
      } else if (displayMode === "minimal" && defaultExpanded === undefined) {
        setExpanded(false);
      }
    }
  }, [displayMode, defaultExpanded]);

  const liveMs = useActivityClock(streaming && durationMs === undefined, clockKey);
  const rawContent = content ?? "";
  const smoothedContent = useSmoothStreamedText(rawContent, streaming && rawContent.length > 0);

  if (displayMode === "hidden") return null;

  const labels = { ...englishReasoningLabels, ...overrides };
  const validSteps = (steps ?? []).filter(
    (s) => s && typeof s.id === "string" && s.id.trim() && typeof s.label === "string" && s.label.trim(),
  );
  const showProse = displayMode !== "steps_only" && smoothedContent.trim().length > 0;
  const hasDetails = validSteps.length > 0 || showProse;

  const resolvedDurationMs =
    durationMs !== undefined && Number.isFinite(durationMs)
      ? Math.max(0, durationMs)
      : liveMs > 0
        ? liveMs
        : undefined;

  if (!streaming && !hasDetails && !summary?.trim() && resolvedDurationMs === undefined) {
    return null;
  }

  const formattedDuration =
    resolvedDurationMs !== undefined ? formatElapsedDuration(resolvedDurationMs) : undefined;

  const customSummary = summary?.trim();
  const headline = customSummary
    ? customSummary
    : streaming
      ? labels.thinking
      : formattedDuration
        ? formatDurationTemplate(labels.thoughtFor, formattedDuration)
        : labels.thoughtProcess;

  const showSeparateDuration = Boolean(formattedDuration && (streaming || customSummary));
  const hasFailedStep = validSteps.some((s) => s.status === "failed");

  return (
    <section
      className={cx("av-agent-reasoning", className)}
      data-mode={displayMode}
      data-streaming={streaming}
      data-failed={hasFailedStep || undefined}
      aria-busy={streaming || undefined}
    >
      <button
        type="button"
        className="av-agent-reasoning-summary"
        aria-expanded={hasDetails ? expanded : undefined}
        aria-controls={hasDetails ? detailsId : undefined}
        disabled={!hasDetails}
        title={expanded ? labels.hideReasoning : labels.showReasoning}
        onClick={() => {
          if (hasDetails) setExpanded((v) => !v);
        }}
      >
        <span className="av-agent-reasoning-indicator" aria-hidden="true">
          {streaming ? (
            <span className="av-agent-reasoning-spinner" />
          ) : (
            <span className="av-agent-reasoning-dot" />
          )}
        </span>
        <span className="av-agent-reasoning-headline" role="status" aria-live="polite">
          {headline}
        </span>
        {showSeparateDuration && (
          <span className="av-agent-reasoning-duration">{formattedDuration}</span>
        )}
        {validSteps.length > 0 && (
          <span className="av-agent-reasoning-count">
            {validSteps.length} {validSteps.length === 1 ? labels.step : labels.steps}
          </span>
        )}
        {typeof tokenCount === "number" && Number.isFinite(tokenCount) && tokenCount >= 0 && (
          <span className="av-agent-reasoning-tokens">
            {tokenCount.toLocaleString()} {labels.tokens}
          </span>
        )}
        {hasDetails && (
          <span className="av-agent-reasoning-chevron" aria-hidden="true">
            {expanded ? "⌄" : "›"}
          </span>
        )}
      </button>

      {hasDetails && expanded && (
        <div id={detailsId} className="av-agent-reasoning-body">
          {validSteps.length > 0 && (
            <ol className="av-agent-reasoning-steps">
              {validSteps.map((step) => {
                const status = step.status ?? "completed";
                const glyph = step.kind ? reasoningKindGlyph[step.kind] : reasoningStatusGlyph[status];
                const filePath = step.filePath?.trim();
                return (
                  <li
                    key={step.id}
                    className="av-agent-reasoning-step"
                    data-status={status}
                    data-kind={step.kind}
                  >
                    <span className="av-agent-reasoning-step-glyph" aria-hidden="true">
                      {status === "running" ? (
                        <span className="av-agent-reasoning-step-spinner" />
                      ) : (
                        glyph
                      )}
                    </span>
                    <span className="av-agent-reasoning-step-main">
                      <span className="av-agent-reasoning-step-line">
                        <span className="av-agent-reasoning-step-label">{step.label}</span>
                        {filePath &&
                          (onOpenFile ? (
                            <button
                              type="button"
                              className="av-agent-reasoning-file"
                              title={`${labels.openFile}: ${filePath}`}
                              aria-label={`${labels.openFile}: ${filePath}`}
                              onClick={() => onOpenFile(filePath, step)}
                            >
                              {filePath}
                            </button>
                          ) : (
                            <span className="av-agent-reasoning-file" title={filePath}>
                              {filePath}
                            </span>
                          ))}
                      </span>
                      {step.detail && (
                        <span className="av-agent-reasoning-step-detail">{step.detail}</span>
                      )}
                    </span>
                    {typeof step.durationMs === "number" && Number.isFinite(step.durationMs) && (
                      <span className="av-agent-reasoning-step-duration">
                        {formatElapsedDuration(step.durationMs)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {showProse && (
            <div className="av-agent-reasoning-prose">
              {smoothedContent}
              {streaming && <span className="av-agent-streaming-caret" aria-hidden="true" />}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. AgentPlanCard                                                           */
/* -------------------------------------------------------------------------- */

export type AgentPlanStepStatus = "pending" | "in_progress" | "done" | "skipped" | "failed";

export interface AgentPlanStep {
  id: string;
  title: string;
  detail?: string;
  status: AgentPlanStepStatus;
  badge?: string;
}

export type AgentPlanStatus = "draft" | "awaiting_approval" | "running" | "completed" | "failed";

export interface AgentPlanLabels {
  heading: string;
  draft: string;
  awaitingApproval: string;
  running: string;
  completed: string;
  failed: string;
  approve: string;
  reject: string;
  edit: string;
  submitting: string;
  progress: string;
  expand: string;
  collapse: string;
  stepPending: string;
  stepInProgress: string;
  stepDone: string;
  stepSkipped: string;
  stepFailed: string;
}

const englishPlanLabels: AgentPlanLabels = {
  heading: "Plan",
  draft: "Draft",
  awaitingApproval: "Awaiting approval",
  running: "In progress",
  completed: "Completed",
  failed: "Failed",
  approve: "Approve plan",
  reject: "Reject",
  edit: "Edit",
  submitting: "Submitting…",
  progress: "Plan progress",
  expand: "Expand plan",
  collapse: "Collapse plan",
  stepPending: "Pending",
  stepInProgress: "In progress",
  stepDone: "Done",
  stepSkipped: "Skipped",
  stepFailed: "Failed",
};

export interface AgentPlanCardProps {
  title?: string;
  summary?: string;
  steps: readonly AgentPlanStep[];
  status?: AgentPlanStatus;
  collapsible?: boolean;
  defaultExpanded?: boolean;
  onApprovePlan?: () => void;
  onRejectPlan?: () => void;
  onEditPlan?: () => void;
  onSelectStep?: (step: AgentPlanStep) => void;
  submitting?: boolean;
  labels?: Partial<AgentPlanLabels>;
  className?: string;
}

function planStatusLabel(status: AgentPlanStatus, labels: AgentPlanLabels): string {
  if (status === "awaiting_approval") return labels.awaitingApproval;
  return labels[status];
}

function planStepStatusLabel(status: AgentPlanStepStatus, labels: AgentPlanLabels): string {
  switch (status) {
    case "pending":
      return labels.stepPending;
    case "in_progress":
      return labels.stepInProgress;
    case "done":
      return labels.stepDone;
    case "skipped":
      return labels.stepSkipped;
    case "failed":
      return labels.stepFailed;
  }
}

function renderPlanStepGlyph(status: AgentPlanStepStatus): ReactNode {
  switch (status) {
    case "pending":
      return "○";
    case "in_progress":
      return <span className="av-agent-plan-ring" />;
    case "done":
      return "✓";
    case "skipped":
      return "–";
    case "failed":
      return "!";
  }
}

/** Dynamic multi-step plan & checklist card with progress tracking and approval actions. */
export function AgentPlanCard({
  title,
  summary,
  steps,
  status,
  collapsible = false,
  defaultExpanded = true,
  onApprovePlan,
  onRejectPlan,
  onEditPlan,
  onSelectStep,
  submitting = false,
  labels: overrides,
  className,
}: AgentPlanCardProps) {
  const titleId = useId();
  const bodyId = useId();
  const [expanded, setExpanded] = useState(defaultExpanded);

  const validSteps = steps.filter(
    (s) => s && typeof s.id === "string" && s.id.trim() && typeof s.title === "string" && s.title.trim(),
  );
  if (!validSteps.length && !title?.trim() && !summary?.trim()) return null;

  const labels = { ...englishPlanLabels, ...overrides };
  const totalCount = validSteps.length;
  const doneCount = validSteps.filter((s) => s.status === "done").length;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const resolvedStatus: AgentPlanStatus =
    status ??
    (validSteps.some((s) => s.status === "failed")
      ? "failed"
      : validSteps.some((s) => s.status === "in_progress")
        ? "running"
        : totalCount > 0 && validSteps.every((s) => s.status === "done" || s.status === "skipped")
          ? "completed"
          : "draft");

  const isExpanded = collapsible ? expanded : true;
  const hasActions = Boolean(onApprovePlan || onRejectPlan || onEditPlan);
  const showFooter = hasActions || resolvedStatus === "awaiting_approval";

  const headerContent = (
    <>
      <span className="av-agent-plan-title-group">
        <span id={titleId} className="av-agent-plan-title">
          {title?.trim() || labels.heading}
        </span>
        <span className="av-agent-plan-status" data-status={resolvedStatus} role="status">
          {planStatusLabel(resolvedStatus, labels)}
        </span>
      </span>
      <span className="av-agent-plan-meta">
        {totalCount > 0 && (
          <span className="av-agent-plan-counter" aria-label={`${doneCount} of ${totalCount}`}>
            {doneCount} / {totalCount}
          </span>
        )}
        {collapsible && (
          <span className="av-agent-plan-chevron" aria-hidden="true">
            {isExpanded ? "⌄" : "›"}
          </span>
        )}
      </span>
    </>
  );

  return (
    <section
      className={cx("av-agent-plan-card", className)}
      data-status={resolvedStatus}
      aria-labelledby={titleId}
      aria-busy={submitting || resolvedStatus === "running" || undefined}
    >
      <header className="av-agent-plan-header">
        {collapsible ? (
          <button
            type="button"
            className="av-agent-plan-toggle"
            aria-expanded={isExpanded}
            aria-controls={bodyId}
            title={isExpanded ? labels.collapse : labels.expand}
            onClick={() => setExpanded((v) => !v)}
          >
            {headerContent}
          </button>
        ) : (
          <div className="av-agent-plan-heading">{headerContent}</div>
        )}
      </header>

      {totalCount > 0 && (
        <div
          className="av-agent-plan-progress"
          role="progressbar"
          aria-label={labels.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPct}
        >
          <div className="av-agent-plan-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
      )}

      {isExpanded && (
        <div id={bodyId} className="av-agent-plan-body">
          {summary?.trim() && <p className="av-agent-plan-summary">{summary}</p>}
          {validSteps.length > 0 && (
            <ol className="av-agent-plan-steps">
              {validSteps.map((step) => {
                const statusText = planStepStatusLabel(step.status, labels);
                const inner = (
                  <>
                    <span
                      className="av-agent-plan-step-icon"
                      data-status={step.status}
                      aria-hidden="true"
                    >
                      {renderPlanStepGlyph(step.status)}
                    </span>
                    <span className="av-agent-plan-step-content">
                      <span className="av-agent-plan-step-head">
                        <span className="av-agent-plan-step-title">{step.title}</span>
                        {step.badge && (
                          <span className="av-agent-plan-step-badge">{step.badge}</span>
                        )}
                      </span>
                      {step.detail && (
                        <span className="av-agent-plan-step-detail">{step.detail}</span>
                      )}
                    </span>
                    <span className="av-agent-sr-only">{statusText}</span>
                  </>
                );

                return (
                  <li
                    key={step.id}
                    className="av-agent-plan-step"
                    data-status={step.status}
                  >
                    {onSelectStep ? (
                      <button
                        type="button"
                        className="av-agent-plan-step-btn"
                        onClick={() => onSelectStep(step)}
                      >
                        {inner}
                      </button>
                    ) : (
                      <div className="av-agent-plan-step-row">{inner}</div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}

      {isExpanded && showFooter && hasActions && (
        <footer className="av-agent-plan-actions">
          {onEditPlan && (
            <button
              type="button"
              className="av-agent-plan-btn"
              disabled={submitting}
              onClick={onEditPlan}
            >
              {labels.edit}
            </button>
          )}
          {onRejectPlan && (
            <button
              type="button"
              className="av-agent-plan-btn"
              disabled={submitting}
              onClick={onRejectPlan}
            >
              {labels.reject}
            </button>
          )}
          {onApprovePlan && (
            <button
              type="button"
              className="av-agent-plan-btn"
              data-primary="true"
              disabled={submitting}
              onClick={onApprovePlan}
            >
              {submitting ? labels.submitting : labels.approve}
            </button>
          )}
        </footer>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. AgentSubagentCard & AgentSubagentList                                   */
/* -------------------------------------------------------------------------- */

export type AgentSubagentStatus =
  | "queued"
  | "running"
  | "waiting"
  | "completed"
  | "failed"
  | "cancelled";

export type AgentRoleTone =
  | "lead"
  | "model"
  | "rig"
  | "skin"
  | "anim"
  | "param"
  | "lookdev"
  | "code";

export interface AgentSubagentItem {
  id: string;
  name: string;
  role?: string;
  roleTone?: AgentRoleTone;
  avatar?: ReactNode;
  status: AgentSubagentStatus;
  summary?: string;
  currentAction?: string;
  elapsedMs?: number;
  pendingApprovalCount?: number;
}

export interface AgentSubagentLabels {
  heading: string;
  queued: string;
  running: string;
  waiting: string;
  completed: string;
  failed: string;
  cancelled: string;
  inspect: string;
  cancel: string;
  returnToParent: string;
  pendingApprovals: string;
  active: string;
}

const englishSubagentLabels: AgentSubagentLabels = {
  heading: "Subagents",
  queued: "Queued",
  running: "Running",
  waiting: "Waiting",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
  inspect: "Inspect",
  cancel: "Cancel",
  returnToParent: "Return to parent",
  pendingApprovals: "pending approval",
  active: "active",
};

export interface AgentSubagentCardProps {
  item: AgentSubagentItem;
  compact?: boolean;
  onInspect?: (item: AgentSubagentItem) => void;
  onCancel?: (item: AgentSubagentItem) => void;
  labels?: Partial<AgentSubagentLabels>;
  className?: string;
}

/** Single subagent / specialist trace card with role tone indicator and controlled actions. */
export function AgentSubagentCard({
  item,
  compact = false,
  onInspect,
  onCancel,
  labels: overrides,
  className,
}: AgentSubagentCardProps) {
  if (!item || !item.id?.trim() || !item.name?.trim()) return null;
  const labels = { ...englishSubagentLabels, ...overrides };
  const isRunning = item.status === "running";
  const isCancellable =
    item.status === "queued" || item.status === "running" || item.status === "waiting";
  const hasPendingApprovals =
    typeof item.pendingApprovalCount === "number" && item.pendingApprovalCount > 0;

  return (
    <article
      className={cx("av-agent-subagent-card", className)}
      data-status={item.status}
      data-role-tone={item.roleTone}
      data-compact={compact || undefined}
      aria-busy={isRunning || undefined}
    >
      <div className="av-agent-subagent-main">
        <div className="av-agent-subagent-head">
          <span className="av-agent-subagent-identity">
            {item.avatar ? (
              <span className="av-agent-subagent-avatar">{item.avatar}</span>
            ) : (
              <span className="av-agent-subagent-tone-dot" aria-hidden="true" />
            )}
            <strong className="av-agent-subagent-name">{item.name}</strong>
            {item.role && <span className="av-agent-subagent-role">{item.role}</span>}
          </span>

          <span className="av-agent-subagent-badges">
            {hasPendingApprovals && (
              <span className="av-agent-subagent-approvals" role="status">
                {item.pendingApprovalCount} {labels.pendingApprovals}
              </span>
            )}
            <span className="av-agent-subagent-status" data-status={item.status} role="status">
              {isRunning ? (
                <AgentActivityDots variant="compact" />
              ) : (
                <span className="av-agent-subagent-status-dot" aria-hidden="true" />
              )}
              <span>{labels[item.status]}</span>
            </span>
            {typeof item.elapsedMs === "number" && Number.isFinite(item.elapsedMs) && (
              <span className="av-agent-subagent-elapsed">
                {formatElapsedDuration(item.elapsedMs)}
              </span>
            )}
          </span>
        </div>

        {item.currentAction && (
          <p className="av-agent-subagent-action-text">{item.currentAction}</p>
        )}
        {!compact && item.summary && (
          <p className="av-agent-subagent-summary">{item.summary}</p>
        )}
      </div>

      {(onInspect || (onCancel && isCancellable)) && (
        <div className="av-agent-subagent-actions">
          {onInspect && (
            <button
              type="button"
              className="av-agent-subagent-btn"
              onClick={() => onInspect(item)}
            >
              {labels.inspect}
            </button>
          )}
          {onCancel && isCancellable && (
            <button
              type="button"
              className="av-agent-subagent-btn"
              data-intent="cancel"
              onClick={() => onCancel(item)}
            >
              {labels.cancel}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

export interface AgentSubagentListProps {
  items: readonly AgentSubagentItem[];
  title?: string;
  compact?: boolean;
  onInspect?: (item: AgentSubagentItem) => void;
  onCancel?: (item: AgentSubagentItem) => void;
  onReturnToParent?: () => void;
  labels?: Partial<AgentSubagentLabels>;
  className?: string;
}

/** Multi-agent / swarm subagent trace list with optional parent navigation. */
export function AgentSubagentList({
  items,
  title,
  compact = false,
  onInspect,
  onCancel,
  onReturnToParent,
  labels: overrides,
  className,
}: AgentSubagentListProps) {
  const titleId = useId();
  const validItems = items.filter(
    (it) => it && typeof it.id === "string" && it.id.trim() && typeof it.name === "string" && it.name.trim(),
  );
  if (!validItems.length && !onReturnToParent) return null;

  const labels = { ...englishSubagentLabels, ...overrides };
  const activeCount = validItems.filter(
    (it) => it.status === "running" || it.status === "queued" || it.status === "waiting",
  ).length;

  return (
    <section
      className={cx("av-agent-subagents", className)}
      data-compact={compact || undefined}
      aria-labelledby={titleId}
    >
      <header className="av-agent-subagents-header">
        <span className="av-agent-subagents-title-group">
          <h4 id={titleId} className="av-agent-subagents-title">
            {title?.trim() || labels.heading}
          </h4>
          <span className="av-agent-subagents-count">
            {activeCount > 0 ? `${activeCount} ${labels.active} · ` : ""}
            {validItems.length}
          </span>
        </span>
        {onReturnToParent && (
          <button
            type="button"
            className="av-agent-subagents-return"
            onClick={onReturnToParent}
          >
            <span aria-hidden="true">←</span>
            <span>{labels.returnToParent}</span>
          </button>
        )}
      </header>
      {validItems.length > 0 && (
        <ul className="av-agent-subagents-list">
          {validItems.map((item) => (
            <li key={item.id} className="av-agent-subagents-item">
              <AgentSubagentCard
                item={item}
                compact={compact}
                onInspect={onInspect}
                onCancel={onCancel}
                labels={labels}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. AgentCitationPill & AgentSourcesCard                                    */
/* -------------------------------------------------------------------------- */

export interface AgentSourceItem {
  id: string;
  index?: number;
  title: string;
  host?: string;
  url?: string;
  snippet?: string;
  badge?: string;
}

export interface AgentCitationPillProps {
  index: number | string;
  title?: string;
  onClick?: () => void;
  className?: string;
}

/** Compact inline citation marker `[1]`; renders a `<button>` when interactive or inert `<span>`, never `<a href>`. */
export function AgentCitationPill({
  index,
  title,
  onClick,
  className,
}: AgentCitationPillProps) {
  const trimmedTitle = title?.trim();
  const label = trimmedTitle ? `[${index}] ${trimmedTitle}` : `[${index}]`;
  const classes = cx("av-agent-citation-pill", className);

  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        title={trimmedTitle || label}
        aria-label={label}
        onClick={onClick}
      >
        [{index}]
      </button>
    );
  }

  return (
    <span className={classes} title={trimmedTitle} aria-label={trimmedTitle ? label : undefined}>
      [{index}]
    </span>
  );
}

export interface AgentSourcesLabels {
  heading: string;
  showDetails: string;
  hideDetails: string;
  openSource: string;
  blockedUrl: string;
}

const englishSourcesLabels: AgentSourcesLabels = {
  heading: "Sources",
  showDetails: "Show source details",
  hideDetails: "Hide source details",
  openSource: "Open source",
  blockedUrl: "Blocked URL",
};

export interface AgentSourcesCardProps {
  sources: readonly AgentSourceItem[];
  title?: string;
  defaultExpanded?: boolean;
  onOpenSource?: (source: AgentSourceItem) => void;
  labels?: Partial<AgentSourcesLabels>;
  className?: string;
}

/** Host-safe grounding sources strip & expandable snippet list (zero `<a href>`, blocks unsafe URL schemes). */
export function AgentSourcesCard({
  sources,
  title,
  defaultExpanded = false,
  onOpenSource,
  labels: overrides,
  className,
}: AgentSourcesCardProps) {
  const detailsId = useId();
  const [expanded, setExpanded] = useState(defaultExpanded);

  const validSources = sources.filter(
    (s) => s && typeof s.id === "string" && s.id.trim() && typeof s.title === "string" && s.title.trim(),
  );
  if (!validSources.length) return null;

  const labels = { ...englishSourcesLabels, ...overrides };

  function handleOpen(source: AgentSourceItem) {
    if (!onOpenSource || !isSafeSourceUrl(source.url)) return;
    onOpenSource(source);
  }

  return (
    <section className={cx("av-agent-sources-card", className)}>
      <header className="av-agent-sources-header">
        <button
          type="button"
          className="av-agent-sources-toggle"
          aria-expanded={expanded}
          aria-controls={detailsId}
          title={expanded ? labels.hideDetails : labels.showDetails}
          onClick={() => setExpanded((v) => !v)}
        >
          <span className="av-agent-sources-title">{title?.trim() || labels.heading}</span>
          <span className="av-agent-sources-count">{validSources.length}</span>
          <span className="av-agent-sources-chevron" aria-hidden="true">
            {expanded ? "⌄" : "›"}
          </span>
        </button>
      </header>

      <div className="av-agent-sources-pills" role="list">
        {validSources.map((source, i) => {
          const displayIndex = source.index ?? i + 1;
          const safe = isSafeSourceUrl(source.url);
          const host = resolveSourceHost(source);
          const interactive = Boolean(onOpenSource) && safe;
          const pillLabel = host || source.title;

          return (
            <div key={source.id} className="av-agent-sources-pill-item" role="listitem">
              {interactive ? (
                <button
                  type="button"
                  className="av-agent-source-pill"
                  title={`${source.title}${host ? ` (${host})` : ""}`}
                  aria-label={`${labels.openSource}: [${displayIndex}] ${source.title}`}
                  onClick={() => handleOpen(source)}
                >
                  <span className="av-agent-source-pill-index">[{displayIndex}]</span>
                  <span className="av-agent-source-pill-label">{pillLabel}</span>
                </button>
              ) : (
                <span
                  className="av-agent-source-pill"
                  data-blocked={!safe || undefined}
                  title={!safe ? labels.blockedUrl : source.title}
                >
                  <span className="av-agent-source-pill-index">[{displayIndex}]</span>
                  <span className="av-agent-source-pill-label">{pillLabel}</span>
                </span>
              )}
            </div>
          );
        })}
      </div>

      {expanded && (
        <ul id={detailsId} className="av-agent-sources-list">
          {validSources.map((source, i) => {
            const displayIndex = source.index ?? i + 1;
            const safe = isSafeSourceUrl(source.url);
            const host = resolveSourceHost(source);
            const interactive = Boolean(onOpenSource) && safe;

            return (
              <li
                key={source.id}
                className="av-agent-source-entry"
                data-blocked={!safe || undefined}
              >
                <div className="av-agent-source-entry-head">
                  <AgentCitationPill
                    index={displayIndex}
                    title={source.title}
                    onClick={interactive ? () => handleOpen(source) : undefined}
                  />
                  <span className="av-agent-source-entry-title">{source.title}</span>
                  {source.badge && (
                    <span className="av-agent-source-entry-badge">{source.badge}</span>
                  )}
                  {!safe && (
                    <span className="av-agent-source-entry-blocked">{labels.blockedUrl}</span>
                  )}
                  {interactive && (
                    <button
                      type="button"
                      className="av-agent-source-open"
                      aria-label={`${labels.openSource}: ${source.title}`}
                      onClick={() => handleOpen(source)}
                    >
                      {labels.openSource}
                    </button>
                  )}
                </div>
                {host && <div className="av-agent-source-entry-host">{host}</div>}
                {source.snippet && <p className="av-agent-source-entry-snippet">{source.snippet}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. AgentCheckpointBar                                                      */
/* -------------------------------------------------------------------------- */

export interface AgentCheckpointLabels {
  checkpoint: string;
  compare: string;
  restore: string;
  restoring: string;
  file: string;
  files: string;
}

const englishCheckpointLabels: AgentCheckpointLabels = {
  checkpoint: "Checkpoint",
  compare: "Compare",
  restore: "Restore",
  restoring: "Restoring…",
  file: "file",
  files: "files",
};

export interface AgentCheckpointBarProps {
  id: string;
  label: string;
  timestamp?: Date | string;
  fileCount?: number;
  summary?: string;
  restoring?: boolean;
  onRestore?: (id: string) => void;
  onCompare?: (id: string) => void;
  labels?: Partial<AgentCheckpointLabels>;
  className?: string;
}

/** Subtle timeline checkpoint marker with file count, timestamp, and Compare / Restore actions. */
export function AgentCheckpointBar({
  id,
  label,
  timestamp,
  fileCount,
  summary,
  restoring = false,
  onRestore,
  onCompare,
  labels: overrides,
  className,
}: AgentCheckpointBarProps) {
  if (!id?.trim() || !label?.trim()) return null;
  const labels = { ...englishCheckpointLabels, ...overrides };
  const formattedTime = timestamp !== undefined ? formatCheckpointTimestamp(timestamp) : undefined;
  const hasFiles = typeof fileCount === "number" && Number.isFinite(fileCount) && fileCount >= 0;

  return (
    <div
      className={cx("av-agent-checkpoint", className)}
      role="region"
      aria-label={`${labels.checkpoint}: ${label}`}
      data-checkpoint-id={id}
      data-restoring={restoring || undefined}
      aria-busy={restoring || undefined}
    >
      <div className="av-agent-checkpoint-row">
        <span className="av-agent-checkpoint-line" aria-hidden="true" />
        <div className="av-agent-checkpoint-pill">
          <span className="av-agent-checkpoint-marker" aria-hidden="true">◆</span>
          <span className="av-agent-checkpoint-label">{label}</span>
          {hasFiles && (
            <span className="av-agent-checkpoint-files">
              {fileCount} {fileCount === 1 ? labels.file : labels.files}
            </span>
          )}
          {formattedTime && (
            <time className="av-agent-checkpoint-time" dateTime={formattedTime.dateTime}>
              {formattedTime.text}
            </time>
          )}
          {(onCompare || onRestore) && (
            <span className="av-agent-checkpoint-actions">
              {onCompare && (
                <button
                  type="button"
                  className="av-agent-checkpoint-btn"
                  disabled={restoring}
                  onClick={() => onCompare(id)}
                >
                  {labels.compare}
                </button>
              )}
              {onRestore && (
                <button
                  type="button"
                  className="av-agent-checkpoint-btn"
                  data-intent="restore"
                  disabled={restoring}
                  onClick={() => onRestore(id)}
                >
                  {restoring ? labels.restoring : labels.restore}
                </button>
              )}
            </span>
          )}
        </div>
        <span className="av-agent-checkpoint-line" aria-hidden="true" />
      </div>
      {summary?.trim() && <p className="av-agent-checkpoint-summary">{summary}</p>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. AgentTurnRecoveryCard                                                   */
/* -------------------------------------------------------------------------- */

export interface AgentTurnRecoveryLabels {
  heading: string;
  retry: string;
  retrying: string;
  startFresh: string;
  technicalDetails: string;
}

const englishRecoveryLabels: AgentTurnRecoveryLabels = {
  heading: "Turn interrupted",
  retry: "Retry",
  retrying: "Retrying…",
  startFresh: "Start fresh",
  technicalDetails: "Technical details",
};

export interface AgentTurnRecoveryCardProps {
  title?: string;
  reason: string;
  hint?: string;
  technicalDetails?: string;
  retrying?: boolean;
  onRetry?: () => void;
  onStartFresh?: () => void;
  labels?: Partial<AgentTurnRecoveryLabels>;
  className?: string;
}

/** Classified failed-turn recovery card with Retry / Start Fresh controls and raw log disclosure. */
export function AgentTurnRecoveryCard({
  title,
  reason,
  hint,
  technicalDetails,
  retrying = false,
  onRetry,
  onStartFresh,
  labels: overrides,
  className,
}: AgentTurnRecoveryCardProps) {
  const titleId = useId();
  if (!reason?.trim()) return null;
  const labels = { ...englishRecoveryLabels, ...overrides };

  return (
    <section
      className={cx("av-agent-recovery-card", className)}
      role="alert"
      aria-labelledby={titleId}
      aria-busy={retrying || undefined}
      data-retrying={retrying || undefined}
    >
      <header className="av-agent-recovery-header">
        <span className="av-agent-recovery-icon" aria-hidden="true">!</span>
        <h4 id={titleId} className="av-agent-recovery-title">
          {title?.trim() || labels.heading}
        </h4>
      </header>

      <p className="av-agent-recovery-reason">{reason}</p>
      {hint?.trim() && <p className="av-agent-recovery-hint">{hint}</p>}

      {technicalDetails?.trim() && (
        <details className="av-agent-recovery-details">
          <summary className="av-agent-recovery-details-summary">
            {labels.technicalDetails}
          </summary>
          <pre className="av-agent-recovery-log">{technicalDetails}</pre>
        </details>
      )}

      {(onRetry || onStartFresh) && (
        <footer className="av-agent-recovery-actions">
          {onStartFresh && (
            <button
              type="button"
              className="av-agent-recovery-btn"
              disabled={retrying}
              onClick={onStartFresh}
            >
              {labels.startFresh}
            </button>
          )}
          {onRetry && (
            <button
              type="button"
              className="av-agent-recovery-btn"
              data-primary="true"
              disabled={retrying}
              onClick={onRetry}
            >
              {retrying ? labels.retrying : labels.retry}
            </button>
          )}
        </footer>
      )}
    </section>
  );
}
