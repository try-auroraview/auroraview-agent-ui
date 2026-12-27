"use client";

import { useId, useState, type ReactNode } from "react";

export type AgentBackgroundRunOutcome = "changed" | "unchanged" | "suppressed";

export type AgentBackgroundRunIntent = "inspect" | "dismiss" | "open_details";

export interface AgentBackgroundRunResultItem {
  id: string;
  taskLabel: string;
  /** Host-determined outcome of the background or recurring run. */
  outcome: AgentBackgroundRunOutcome;
  /** Optional host-formatted timestamp (e.g. "Checked 2 min ago" or "09:42"). */
  lastCheckedLabel?: string;
  /** Optional short summary supplied by the host. */
  summary?: string;
  /** Optional plain-text details for the last run result shown when expanded. */
  lastResult?: string;
  /** Optional custom content rendered inside the expanded last-result region. */
  lastResultContent?: ReactNode;
  /** Optional host-supplied outcome badge text override. */
  outcomeLabel?: string;
  /** Optional icon override. */
  icon?: ReactNode;
  busy?: boolean;
  disabled?: boolean;
}

export interface AgentQuietRunResultLabels {
  outcomeChanged?: string;
  outcomeUnchanged?: string;
  outcomeSuppressed?: string;
  summaryChanged?: string;
  summaryUnchanged?: string;
  summarySuppressed?: string;
  lastResultHeading?: string;
  expandDetails?: string;
  collapseDetails?: string;
  inspect?: string;
  openDetails?: string;
  dismiss?: string;
}

export interface AgentQuietRunResultProps {
  item: AgentBackgroundRunResultItem;
  /** Controlled expanded state for the last-result details panel. */
  expanded?: boolean;
  /** Initial expanded state when uncontrolled. Defaults to false. */
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean, item: AgentBackgroundRunResultItem) => void;
  /** Optional host renderer used when `item.outcome === "changed"`. */
  renderChanged?: (item: AgentBackgroundRunResultItem) => ReactNode;
  onIntent?: (intent: AgentBackgroundRunIntent, item: AgentBackgroundRunResultItem) => void;
  onInspect?: (item: AgentBackgroundRunResultItem) => void;
  onOpenDetails?: (item: AgentBackgroundRunResultItem) => void;
  onDismiss?: (item: AgentBackgroundRunResultItem) => void;
  compact?: boolean;
  labels?: AgentQuietRunResultLabels;
  className?: string;
}

export interface AgentQuietRunResultListLabels extends AgentQuietRunResultLabels {
  regionLabel?: string;
  empty?: string;
}

export interface AgentQuietRunResultListProps {
  items: readonly AgentBackgroundRunResultItem[];
  expandedIds?: ReadonlySet<string> | readonly string[];
  onExpandedChange?: (expanded: boolean, item: AgentBackgroundRunResultItem) => void;
  renderChanged?: (item: AgentBackgroundRunResultItem) => ReactNode;
  onIntent?: (intent: AgentBackgroundRunIntent, item: AgentBackgroundRunResultItem) => void;
  onInspect?: (item: AgentBackgroundRunResultItem) => void;
  onOpenDetails?: (item: AgentBackgroundRunResultItem) => void;
  onDismiss?: (item: AgentBackgroundRunResultItem) => void;
  compact?: boolean;
  emptyState?: ReactNode;
  labels?: AgentQuietRunResultListLabels;
  className?: string;
}

const DEFAULT_OUTCOME_LABELS: Record<AgentBackgroundRunOutcome, string> = {
  changed: "Updated",
  unchanged: "No changes",
  suppressed: "Suppressed",
};

const DEFAULT_SUMMARIES: Record<AgentBackgroundRunOutcome, string> = {
  changed: "New result available",
  unchanged: "Nothing new",
  suppressed: "Quietly suppressed",
};

function nonEmpty(value?: string | null): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function resolveOutcomeLabel(
  outcome: AgentBackgroundRunOutcome,
  override?: string,
  labels?: AgentQuietRunResultLabels,
): string {
  const custom = nonEmpty(override);
  if (custom) return custom;
  switch (outcome) {
    case "changed":
      return labels?.outcomeChanged ?? DEFAULT_OUTCOME_LABELS.changed;
    case "unchanged":
      return labels?.outcomeUnchanged ?? DEFAULT_OUTCOME_LABELS.unchanged;
    case "suppressed":
      return labels?.outcomeSuppressed ?? DEFAULT_OUTCOME_LABELS.suppressed;
  }
}

function resolveSummary(
  outcome: AgentBackgroundRunOutcome,
  override?: string,
  labels?: AgentQuietRunResultLabels,
): string {
  const custom = nonEmpty(override);
  if (custom) return custom;
  switch (outcome) {
    case "changed":
      return labels?.summaryChanged ?? DEFAULT_SUMMARIES.changed;
    case "unchanged":
      return labels?.summaryUnchanged ?? DEFAULT_SUMMARIES.unchanged;
    case "suppressed":
      return labels?.summarySuppressed ?? DEFAULT_SUMMARIES.suppressed;
  }
}

function OutcomeGlyph({ outcome }: { outcome: AgentBackgroundRunOutcome }) {
  switch (outcome) {
    case "unchanged":
      // Subtle check-circle indicating the run finished cleanly with nothing new.
      return (
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="5.75" stroke="currentColor" strokeWidth="1.35" />
          <path d="m5.5 8.1 1.65 1.65 3.35-3.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "suppressed":
      // Muted slash-circle indicating the host suppressed attention for this run.
      return (
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="5.75" stroke="currentColor" strokeWidth="1.35" />
          <path d="M5.25 10.75 10.75 5.25" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </svg>
      );
    case "changed":
      // Small dot ring indicating new output is ready for host attention surfaces.
      return (
        <svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="5.75" stroke="currentColor" strokeWidth="1.35" />
          <circle cx="8" cy="8" r="2.2" fill="currentColor" />
        </svg>
      );
  }
}

/**
 * Controlled inline presentation for a background or recurring agent run result.
 * Renders `unchanged` and `suppressed` outcomes quietly without raising banners,
 * toasts, or proactive nudges. Hosts own change detection, notification policy,
 * and scheduling; actions only emit intents.
 */
export function AgentQuietRunResult({
  item,
  expanded: controlledExpanded,
  defaultExpanded = false,
  onExpandedChange,
  renderChanged,
  onIntent,
  onInspect,
  onOpenDetails,
  onDismiss,
  compact = false,
  labels,
  className,
}: AgentQuietRunResultProps) {
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(defaultExpanded);
  const panelId = useId();
  const titleId = useId();

  if (item.outcome === "changed" && renderChanged) {
    return <>{renderChanged(item)}</>;
  }

  const isQuiet = item.outcome === "unchanged" || item.outcome === "suppressed";
  const isControlled = controlledExpanded !== undefined;
  const isExpanded = isControlled ? controlledExpanded : uncontrolledExpanded;
  const isDisabled = Boolean(item.disabled || item.busy);

  const outcomeLabel = resolveOutcomeLabel(item.outcome, item.outcomeLabel, labels);
  const summary = resolveSummary(item.outcome, item.summary, labels);
  const lastCheckedLabel = nonEmpty(item.lastCheckedLabel);
  const lastResult = nonEmpty(item.lastResult);
  const hasCustomResult =
    item.lastResultContent !== undefined &&
    item.lastResultContent !== null &&
    item.lastResultContent !== false;
  const hasLastResult = Boolean(lastResult || hasCustomResult);

  const canInspect = Boolean(onInspect || onIntent);
  const canOpenDetails = Boolean(onOpenDetails || onIntent);
  const canDismiss = Boolean(onDismiss || onIntent);
  const showActions = canInspect || canOpenDetails || canDismiss;

  const inspectLabel = labels?.inspect ?? "Inspect";
  const openDetailsLabel = labels?.openDetails ?? "Open details";
  const dismissLabel = labels?.dismiss ?? "Dismiss";
  const lastResultHeading = labels?.lastResultHeading ?? "Last result";
  const expandLabel = labels?.expandDetails ?? "Show last result";
  const collapseLabel = labels?.collapseDetails ?? "Hide last result";

  const accessibleName = lastCheckedLabel
    ? `${item.taskLabel} — ${outcomeLabel} (${lastCheckedLabel})`
    : `${item.taskLabel} — ${outcomeLabel}`;

  const toggleExpanded = () => {
    if (!hasLastResult || isDisabled) return;
    const next = !isExpanded;
    if (!isControlled) setUncontrolledExpanded(next);
    onExpandedChange?.(next, item);
  };

  const emit = (intent: AgentBackgroundRunIntent) => {
    if (isDisabled) return;
    if (intent === "inspect") onInspect?.(item);
    else if (intent === "open_details") onOpenDetails?.(item);
    else if (intent === "dismiss") onDismiss?.(item);
    onIntent?.(intent, item);
  };

  const classes = [
    "av-agent-quiet-run",
    compact ? "av-agent-quiet-run--compact" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const headerContent = (
    <>
      <span className="av-agent-quiet-run-icon" aria-hidden="true">
        {item.icon ?? <OutcomeGlyph outcome={item.outcome} />}
      </span>
      <span className="av-agent-quiet-run-main">
        <span id={titleId} className="av-agent-quiet-run-task" data-slot="quiet-run-task">
          {item.taskLabel}
        </span>
        <span className="av-agent-quiet-run-summary" data-slot="quiet-run-summary">
          {summary}
        </span>
      </span>
      <span className="av-agent-quiet-run-meta">
        {lastCheckedLabel ? (
          <span className="av-agent-quiet-run-checked" data-slot="quiet-run-checked">
            {lastCheckedLabel}
          </span>
        ) : null}
        <span
          className="av-agent-quiet-run-outcome"
          data-slot="quiet-run-outcome"
          data-outcome={item.outcome}
        >
          {outcomeLabel}
        </span>
        {hasLastResult ? (
          <span
            className="av-agent-quiet-run-chevron"
            aria-hidden="true"
            data-expanded={isExpanded ? "true" : "false"}
          >
            <svg viewBox="0 0 12 12" width="11" height="11" fill="none">
              <path
                d="M3 4.5 6 7.5 9 4.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        ) : null}
      </span>
    </>
  );

  return (
    <article
      aria-label={accessibleName}
      data-slot="quiet-run-result"
      data-run-id={item.id}
      data-outcome={item.outcome}
      data-quiet={isQuiet ? "true" : "false"}
      data-expanded={hasLastResult && isExpanded ? "true" : "false"}
      data-compact={compact ? "true" : "false"}
      className={classes}
    >
      <div className="av-agent-quiet-run-row">
        {hasLastResult ? (
          <button
            type="button"
            data-slot="quiet-run-toggle"
            aria-expanded={isExpanded}
            aria-controls={panelId}
            aria-label={`${accessibleName}. ${isExpanded ? collapseLabel : expandLabel}`}
            disabled={isDisabled}
            onClick={toggleExpanded}
            className="av-agent-quiet-run-toggle"
          >
            {headerContent}
          </button>
        ) : (
          <div className="av-agent-quiet-run-static">{headerContent}</div>
        )}
      </div>

      {hasLastResult ? (
        <div
          id={panelId}
          hidden={!isExpanded}
          data-slot="quiet-run-details"
          className="av-agent-quiet-run-details"
        >
          <p className="av-agent-quiet-run-details-heading">{lastResultHeading}</p>
          {hasCustomResult ? (
            <div className="av-agent-quiet-run-details-body">{item.lastResultContent}</div>
          ) : lastResult ? (
            <p className="av-agent-quiet-run-details-body">{lastResult}</p>
          ) : null}

          {showActions ? (
            <div className="av-agent-quiet-run-actions" data-slot="quiet-run-actions">
              {canInspect ? (
                <button
                  type="button"
                  data-slot="quiet-run-action-inspect"
                  data-intent="inspect"
                  aria-label={`${inspectLabel}: ${item.taskLabel}`}
                  disabled={isDisabled}
                  onClick={() => emit("inspect")}
                  className="av-agent-quiet-run-btn"
                >
                  {inspectLabel}
                </button>
              ) : null}
              {canOpenDetails ? (
                <button
                  type="button"
                  data-slot="quiet-run-action-open-details"
                  data-intent="open_details"
                  aria-label={`${openDetailsLabel}: ${item.taskLabel}`}
                  disabled={isDisabled}
                  onClick={() => emit("open_details")}
                  className="av-agent-quiet-run-btn"
                >
                  {openDetailsLabel}
                </button>
              ) : null}
              {canDismiss ? (
                <button
                  type="button"
                  data-slot="quiet-run-action-dismiss"
                  data-intent="dismiss"
                  aria-label={`${dismissLabel}: ${item.taskLabel}`}
                  disabled={isDisabled}
                  onClick={() => emit("dismiss")}
                  className="av-agent-quiet-run-btn av-agent-quiet-run-btn--ghost"
                >
                  {dismissLabel}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : showActions ? (
        <div className="av-agent-quiet-run-actions av-agent-quiet-run-actions--inline" data-slot="quiet-run-actions">
          {canInspect ? (
            <button
              type="button"
              data-slot="quiet-run-action-inspect"
              data-intent="inspect"
              aria-label={`${inspectLabel}: ${item.taskLabel}`}
              disabled={isDisabled}
              onClick={() => emit("inspect")}
              className="av-agent-quiet-run-btn"
            >
              {inspectLabel}
            </button>
          ) : null}
          {canOpenDetails ? (
            <button
              type="button"
              data-slot="quiet-run-action-open-details"
              data-intent="open_details"
              aria-label={`${openDetailsLabel}: ${item.taskLabel}`}
              disabled={isDisabled}
              onClick={() => emit("open_details")}
              className="av-agent-quiet-run-btn"
            >
              {openDetailsLabel}
            </button>
          ) : null}
          {canDismiss ? (
            <button
              type="button"
              data-slot="quiet-run-action-dismiss"
              data-intent="dismiss"
              aria-label={`${dismissLabel}: ${item.taskLabel}`}
              disabled={isDisabled}
              onClick={() => emit("dismiss")}
              className="av-agent-quiet-run-btn av-agent-quiet-run-btn--ghost"
            >
              {dismissLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/**
 * Compact vertical list of controlled background run result rows suited for
 * sidebars, activity feeds, or desktop panels.
 */
export function AgentQuietRunResultList({
  items,
  expandedIds,
  onExpandedChange,
  renderChanged,
  onIntent,
  onInspect,
  onOpenDetails,
  onDismiss,
  compact = true,
  emptyState,
  labels,
  className,
}: AgentQuietRunResultListProps) {
  const expandedSet = Array.isArray(expandedIds)
    ? new Set(expandedIds)
    : expandedIds && typeof (expandedIds as ReadonlySet<string>).has === "function"
      ? (expandedIds as ReadonlySet<string>)
      : undefined;

  const classes = [
    "av-agent-quiet-run-list",
    compact ? "av-agent-quiet-run-list--compact" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  if (items.length === 0) {
    return (
      <section
        aria-label={labels?.regionLabel ?? "Background run results"}
        data-slot="quiet-run-result-list"
        data-empty="true"
        className={classes}
      >
        {emptyState ?? (
          <p className="av-agent-quiet-run-empty" data-slot="quiet-run-empty">
            {labels?.empty ?? "No background run results yet."}
          </p>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label={labels?.regionLabel ?? "Background run results"}
      data-slot="quiet-run-result-list"
      data-empty="false"
      className={classes}
    >
      {items.map((item) => (
        <AgentQuietRunResult
          key={item.id}
          item={item}
          expanded={expandedSet ? expandedSet.has(item.id) : undefined}
          onExpandedChange={onExpandedChange}
          renderChanged={renderChanged}
          compact={compact}
          labels={labels}
          onIntent={onIntent}
          onInspect={onInspect}
          onOpenDetails={onOpenDetails}
          onDismiss={onDismiss}
        />
      ))}
    </section>
  );
}
