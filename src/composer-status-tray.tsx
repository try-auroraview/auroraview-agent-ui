"use client";

import { useEffect, useState } from "react";

export interface AgentStatusRateLimitWindow {
  label: string;
  /** Used percentage from 0 to 100. */
  usedPercent: number;
  /** Optional formatted reset label (e.g. `"Resets Dec 24"`). */
  resetLabel?: string;
  /** Optional fallback detail when no reset timestamp exists. */
  detail?: string;
}

export interface AgentComposerStatusLabels {
  title?: string;
  close?: string;
  sessionLabel?: string;
  draftSession?: string;
  copySessionId?: string;
  copiedSessionId?: string;
  contextLabel?: string;
  formatContextRemaining?: (pct: number, used: string, total: string) => string;
  contextFallback?: string;
  weeklyLimitLabel?: string;
  rateLimitIdleHint?: string;
  formatRemainingPct?: (pct: number) => string;
  fastLabel?: string;
  fastActiveLabel?: string;
  persistentLabel?: string;
  persistentActiveLabel?: string;
  compactLabel?: string;
}

export interface AgentComposerStatusTrayProps {
  open: boolean;
  sessionId?: string | null;
  isDraftSession?: boolean;
  /** Token usage inside the active context window. */
  contextUsed?: number | null;
  contextWindow?: number | null;
  contextUsedPercent?: number | null;
  /** Optional rate-limit quota windows (e.g. weekly or 5-hour limits). */
  rateLimits?: readonly AgentStatusRateLimitWindow[];
  fastMode?: boolean;
  persistentMode?: boolean;
  compacting?: boolean;
  savedTokens?: number | null;
  onClose: () => void;
  onCopySessionId?: (sessionId: string) => void | Promise<void>;
  onToggleFast?: () => void;
  onTogglePersistent?: () => void;
  onCompact?: () => void;
  labels?: AgentComposerStatusLabels;
  className?: string;
}

function formatWindowUpper(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  return `${Math.round(count / 1_000)}K`;
}

function formatCompactCount(count: number): string {
  const safe = Math.max(0, Number.isFinite(count) ? count : 0);
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1)}M`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1)}K`;
  return `${Math.round(safe)}`;
}

/**
 * Host-agnostic tucked inline Status Card anchored directly above any composer.
 * Displays copyable session ID, remaining context budget, rate-limit remaining bars,
 * and optional quick-toggle pills for Fast, Persistent, and Context Compaction.
 */
export function AgentComposerStatusTray({
  open,
  sessionId,
  isDraftSession = false,
  contextUsed,
  contextWindow,
  contextUsedPercent,
  rateLimits,
  fastMode = false,
  persistentMode = false,
  compacting = false,
  savedTokens,
  onClose,
  onCopySessionId,
  onToggleFast,
  onTogglePersistent,
  onCompact,
  labels,
  className,
}: AgentComposerStatusTrayProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isRealSession = Boolean(sessionId && !isDraftSession);
  const hasRealBudget =
    typeof contextWindow === "number" && Number.isFinite(contextWindow) && contextWindow > 0;
  const safeUsed = hasRealBudget ? Math.max(0, contextUsed ?? 0) : 0;
  const computedUsedPct = hasRealBudget
    ? Math.max(
        0,
        Math.min(
          100,
          typeof contextUsedPercent === "number" && Number.isFinite(contextUsedPercent)
            ? Math.round(contextUsedPercent)
            : Math.round((safeUsed / Math.max(1, contextWindow!)) * 100),
        ),
      )
    : 0;
  const remainingContextPct = Math.max(0, 100 - computedUsedPct);

  const title = labels?.title ?? "Status";
  const closeText = labels?.close ?? "Close";
  const sessionLabel = labels?.sessionLabel ?? "Session / Chat:";
  const draftText = labels?.draftSession ?? "Draft thread (ID assigned on first message)";
  const contextLabel = labels?.contextLabel ?? "Context:";
  const formatCtx =
    labels?.formatContextRemaining ??
    ((pct: number, used: string, total: string) => `${pct}% left (${used} / ${total} used)`);
  const contextFallback = labels?.contextFallback ?? "Awaiting token usage";
  const formatRemPct = labels?.formatRemainingPct ?? ((pct: number) => `${pct}% left`);
  const weeklyLimitLabel = labels?.weeklyLimitLabel ?? "Weekly limit:";
  const rateLimitIdleHint = labels?.rateLimitIdleHint ?? "No active rate limit";
  const limits = rateLimits ?? [];

  const handleCopy = async () => {
    if (!sessionId || !isRealSession) return;
    if (onCopySessionId) {
      await onCopySessionId(sessionId);
    } else if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(sessionId).catch(() => undefined);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const hasActions = Boolean(onToggleFast || onTogglePersistent || (onCompact && isRealSession));

  return (
    <section
      data-slot="composer-status-tray"
      aria-label={title}
      className={className ? `av-agent-status-tray ${className}` : "av-agent-status-tray"}
    >
      <div className="av-agent-status-header">
        <span className="av-agent-status-title">{title}</span>
        <button
          type="button"
          data-slot="status-close"
          onClick={onClose}
          className="av-agent-status-close"
        >
          {closeText}
        </button>
      </div>

      <div className="av-agent-status-grid">
        <div className="av-agent-status-row">
          <span className="av-agent-status-label">{sessionLabel}</span>
          <div className="av-agent-status-value-row">
            <span
              data-slot="status-session-id"
              title={sessionId || ""}
              className="av-agent-status-mono"
            >
              {isRealSession ? sessionId : draftText}
            </span>
            {isRealSession ? (
              <button
                type="button"
                data-slot="status-copy-id"
                onClick={() => void handleCopy()}
                aria-label={
                  copied
                    ? (labels?.copiedSessionId ?? "Copied session ID")
                    : (labels?.copySessionId ?? "Copy session ID")
                }
                title={labels?.copySessionId ?? "Copy session ID"}
                className="av-agent-status-copy"
              >
                {copied ? "✓" : "⧉"}
              </button>
            ) : null}
          </div>
        </div>

        <div className="av-agent-status-row">
          <span className="av-agent-status-label">{contextLabel}</span>
          <span data-slot="status-context" className="av-agent-status-mono">
            {hasRealBudget
              ? formatCtx(
                  remainingContextPct,
                  safeUsed.toLocaleString("en-US"),
                  formatWindowUpper(contextWindow!),
                )
              : contextFallback}
          </span>
        </div>

        {limits.length > 0 ? (
          limits.slice(0, 2).map((lim) => {
            const remPct = Math.max(0, Math.min(100, Math.round(100 - lim.usedPercent)));
            return (
              <div key={lim.label} className="av-agent-status-row av-agent-status-row-top">
                <span className="av-agent-status-label">{lim.label}:</span>
                <div className="av-agent-status-meter-col">
                  <div className="av-agent-status-meter-meta">
                    <span className="av-agent-status-muted">
                      {lim.resetLabel || lim.detail || ""}
                    </span>
                    <span className="av-agent-status-rem">{formatRemPct(remPct)}</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={lim.label}
                    aria-valuenow={remPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="av-agent-status-track"
                  >
                    <div
                      className="av-agent-status-fill"
                      style={{ width: `${Math.max(2, remPct)}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="av-agent-status-row av-agent-status-row-top">
            <span className="av-agent-status-label">{weeklyLimitLabel}</span>
            <div className="av-agent-status-meter-col">
              <div className="av-agent-status-meter-meta">
                <span className="av-agent-status-muted">{rateLimitIdleHint}</span>
                <span className="av-agent-status-rem">{formatRemPct(100)}</span>
              </div>
              <div
                role="progressbar"
                aria-label={weeklyLimitLabel}
                aria-valuenow={100}
                aria-valuemin={0}
                aria-valuemax={100}
                className="av-agent-status-track"
              >
                <div className="av-agent-status-fill" style={{ width: "100%" }} />
              </div>
            </div>
          </div>
        )}
      </div>

      {hasActions ? (
        <div className="av-agent-status-footer">
          <div className="av-agent-status-chips">
            {onToggleFast ? (
              <button
                type="button"
                data-slot="status-fast-toggle"
                aria-pressed={fastMode}
                data-active={fastMode ? "true" : undefined}
                onClick={onToggleFast}
                className="av-agent-status-chip"
              >
                <span aria-hidden="true">⚡</span>
                <span>
                  {fastMode
                    ? (labels?.fastActiveLabel ?? "Fast active")
                    : (labels?.fastLabel ?? "Fast")}
                </span>
              </button>
            ) : null}

            {onTogglePersistent ? (
              <button
                type="button"
                data-slot="status-persistent-toggle"
                aria-pressed={persistentMode}
                data-active={persistentMode ? "true" : undefined}
                onClick={onTogglePersistent}
                className="av-agent-status-chip"
              >
                <span aria-hidden="true">∞</span>
                <span>
                  {persistentMode
                    ? (labels?.persistentActiveLabel ?? "Persistent active")
                    : (labels?.persistentLabel ?? "Persistent Mode")}
                </span>
              </button>
            ) : null}
          </div>

          {onCompact && isRealSession ? (
            <button
              type="button"
              data-slot="status-compact-btn"
              disabled={compacting}
              onClick={onCompact}
              className="av-agent-status-chip"
            >
              <span>
                {savedTokens && savedTokens > 0
                  ? `${labels?.compactLabel ?? "Compact"} (-${formatCompactCount(savedTokens)})`
                  : (labels?.compactLabel ?? "Compact")}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
