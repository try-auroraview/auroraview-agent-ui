"use client";

import { useState, type ReactNode } from "react";

export type AgentProactiveNudgeTone = "default" | "accent" | "success" | "warning";

export interface AgentProactiveNudgeChip {
  id: string;
  label: string;
  detail?: string;
}

export interface AgentProactiveNudgeAction {
  id: string;
  label: string;
  variant?: "primary" | "secondary" | "ghost";
  disabled?: boolean;
  busy?: boolean;
  onClick: () => void;
}

export interface AgentProactiveNudgeItem {
  id: string;
  badge: string;
  tag?: string;
  tone?: AgentProactiveNudgeTone;
  icon?: ReactNode;
  message: string;
  chips?: readonly AgentProactiveNudgeChip[];
  actions: readonly AgentProactiveNudgeAction[];
  onDismiss?: () => void;
}

export interface AgentProactiveNudgeCardLabels {
  regionLabel?: string;
  dismiss?: string;
  previous?: string;
  next?: string;
}

export interface AgentProactiveNudgeCardProps {
  items: readonly AgentProactiveNudgeItem[];
  labels?: AgentProactiveNudgeCardLabels;
  className?: string;
}

/**
 * Host-agnostic proactive Personal Agent nudge card strip.
 * Renders a single calm, consent-gated suggestion above the composer with
 * optional multi-nudge paging so embedded DCC docks and desktop workbenches
 * never feel cluttered.
 */
export function AgentProactiveNudgeCard({
  items,
  labels,
  className,
}: AgentProactiveNudgeCardProps) {
  const [cursor, setCursor] = useState(0);

  if (items.length === 0) return null;

  const safeIndex = Math.min(cursor, items.length - 1);
  const active = items[safeIndex];
  const tone = active.tone ?? "default";

  return (
    <section
      aria-label={labels?.regionLabel ?? "Proactive agent suggestions"}
      data-slot="proactive-nudge-card"
      data-tone={tone}
      className={className ? `av-agent-proactive-card ${className}` : "av-agent-proactive-card"}
    >
      <div className="av-agent-proactive-header">
        <div className="av-agent-proactive-title-row">
          {active.icon ? (
            <span className="av-agent-proactive-icon" aria-hidden="true">
              {active.icon}
            </span>
          ) : null}
          <span className="av-agent-proactive-badge">{active.badge}</span>
          {active.tag ? <span className="av-agent-proactive-tag">{active.tag}</span> : null}
        </div>

        <div className="av-agent-proactive-controls">
          {items.length > 1 ? (
            <div className="av-agent-proactive-pager">
              <button
                type="button"
                data-slot="proactive-prev"
                aria-label={labels?.previous ?? "Previous suggestion"}
                onClick={() => setCursor((idx) => (idx - 1 + items.length) % items.length)}
                className="av-agent-proactive-pager-btn"
              >
                ‹
              </button>
              <span className="av-agent-proactive-pager-count">
                {safeIndex + 1}/{items.length}
              </span>
              <button
                type="button"
                data-slot="proactive-next"
                aria-label={labels?.next ?? "Next suggestion"}
                onClick={() => setCursor((idx) => (idx + 1) % items.length)}
                className="av-agent-proactive-pager-btn"
              >
                ›
              </button>
            </div>
          ) : null}

          {active.onDismiss ? (
            <button
              type="button"
              data-slot="proactive-dismiss"
              aria-label={labels?.dismiss ?? "Dismiss suggestion"}
              onClick={active.onDismiss}
              className="av-agent-proactive-dismiss"
            >
              ×
            </button>
          ) : null}
        </div>
      </div>

      <p className="av-agent-proactive-message">{active.message}</p>

      {active.chips && active.chips.length > 0 ? (
        <div className="av-agent-proactive-chips">
          {active.chips.map((chip) => (
            <span key={chip.id} className="av-agent-proactive-chip">
              <strong className="av-agent-proactive-chip-label">{chip.label}</strong>
              {chip.detail ? <span className="av-agent-proactive-chip-detail">{chip.detail}</span> : null}
            </span>
          ))}
        </div>
      ) : null}

      <div className="av-agent-proactive-actions">
        {active.actions.map((action) => (
          <button
            key={action.id}
            type="button"
            data-slot={`proactive-action-${action.id}`}
            disabled={action.disabled || action.busy}
            onClick={action.onClick}
            className={`av-agent-proactive-btn av-agent-proactive-btn--${action.variant ?? "secondary"}`}
          >
            {action.label}
          </button>
        ))}
      </div>
    </section>
  );
}

export interface AgentQuietUpdateCornerProps {
  title: string;
  hint: string;
  versionSummary: string;
  actionLabel: string;
  busy?: boolean;
  highlighted?: boolean;
  onAction: () => void;
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
}

/**
 * Orca-style quiet sidebar Update Corner card reassuring users that active
 * terminal and conversation sessions remain uninterrupted during updates.
 */
export function AgentQuietUpdateCorner({
  title,
  hint,
  versionSummary,
  actionLabel,
  busy = false,
  highlighted = false,
  onAction,
  onDismiss,
  dismissLabel = "Dismiss update notice",
  className,
}: AgentQuietUpdateCornerProps) {
  return (
    <div
      data-slot="quiet-update-corner"
      data-highlighted={highlighted ? "true" : "false"}
      className={className ? `av-agent-update-corner ${className}` : "av-agent-update-corner"}
    >
      <div className="av-agent-update-corner-top">
        <span className="av-agent-update-corner-title">{title}</span>
        {onDismiss && !busy ? (
          <button
            type="button"
            data-slot="update-corner-dismiss"
            aria-label={dismissLabel}
            onClick={onDismiss}
            className="av-agent-proactive-dismiss"
          >
            ×
          </button>
        ) : null}
      </div>
      <p className="av-agent-update-corner-hint">{hint}</p>
      <div className="av-agent-update-corner-footer">
        <span className="av-agent-update-corner-version">{versionSummary}</span>
        <button
          type="button"
          data-slot="update-corner-action"
          disabled={busy}
          onClick={onAction}
          className="av-agent-proactive-btn av-agent-proactive-btn--primary"
        >
          {actionLabel}
        </button>
      </div>
    </div>
  );
}
