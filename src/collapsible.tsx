"use client";

import { useId, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

export type AgentBadgeTone = "neutral" | "info" | "success" | "warn" | "danger" | "accent";

export type AgentCornerPosition =
  | "inline"
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export interface AgentStatusDotProps {
  tone?: AgentBadgeTone;
  pulse?: boolean;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}

/** Minimal visual status indicator dot with optional pulse and tooltip. */
export function AgentStatusDot({
  tone = "neutral",
  pulse = false,
  label,
  size = "sm",
  className,
}: AgentStatusDotProps) {
  return (
    <span
      className={`av-agent-status-dot${className ? ` ${className}` : ""}`}
      data-tone={tone}
      data-pulse={pulse ? "true" : undefined}
      data-size={size}
      title={label}
      aria-label={label}
      role={label ? "status" : undefined}
      aria-hidden={label ? undefined : true}
    />
  );
}

export interface AgentCornerBadgeProps {
  icon?: ReactNode;
  value?: ReactNode;
  tone?: AgentBadgeTone;
  position?: AgentCornerPosition;
  title?: string;
  srLabel?: string;
  className?: string;
}

/** Frosted micro-badge for card corners, icon overlays, or inline tabular counters. */
export function AgentCornerBadge({
  icon,
  value,
  tone = "neutral",
  position = "inline",
  title,
  srLabel,
  className,
}: AgentCornerBadgeProps) {
  if (!icon && (value === undefined || value === null || value === "")) return null;
  return (
    <span
      className={`av-agent-corner-badge${className ? ` ${className}` : ""}`}
      data-tone={tone}
      data-position={position}
      title={title ?? srLabel}
    >
      {icon && (
        <span className="av-agent-corner-badge-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      {value !== undefined && value !== null && value !== "" && (
        <span className="av-agent-corner-badge-val">{value}</span>
      )}
      {srLabel && <span className="av-sr-only">{srLabel}</span>}
    </span>
  );
}

export interface AgentIconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label"> {
  icon?: ReactNode;
  children?: ReactNode;
  ref?: import("react").Ref<HTMLButtonElement>;
  label: string;
  /** Render the short text label visually beside the icon instead of icon-only mode. */
  showLabel?: boolean;
  active?: boolean;
  size?: "xs" | "sm" | "md";
  variant?: "ghost" | "subtle" | "solid" | "danger";
  badgeCount?: number;
  dotTone?: AgentBadgeTone;
}

/** Accessible icon-first button with optional corner count/dot micro-badge and hover tooltip. */
export function AgentIconButton({
  icon,
  children,
  label,
  showLabel = false,
  active = false,
  size = "sm",
  variant = "ghost",
  badgeCount,
  dotTone,
  className,
  title,
  ...rest
}: AgentIconButtonProps) {
  const cappedCount =
    typeof badgeCount === "number" && badgeCount > 0
      ? badgeCount > 99
        ? "99+"
        : String(badgeCount)
      : null;

  return (
    <button
      type="button"
      {...rest}
      aria-label={label}
      title={title ?? label}
      data-active={active ? "true" : undefined}
      data-size={size}
      data-variant={variant}
      data-icon-only={showLabel ? undefined : "true"}
      className={`av-agent-icon-btn${className ? ` ${className}` : ""}`}
    >
      <span className="av-agent-icon-btn-glyph" aria-hidden="true">
        {icon ?? children}
      </span>
      <span className={showLabel ? "av-agent-icon-btn-label" : "av-sr-only"}>{label}</span>
      {cappedCount && (
        <span className="av-agent-icon-btn-badge" aria-hidden="true">
          {cappedCount}
        </span>
      )}
      {!cappedCount && dotTone && (
        <span className="av-agent-icon-btn-dot" data-tone={dotTone} aria-hidden="true" />
      )}
    </button>
  );
}

export interface AgentCollapsibleSectionProps {
  title: ReactNode;
  icon?: ReactNode;
  count?: number | string;
  badge?: ReactNode;
  statusTone?: AgentBadgeTone;
  actions?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Defer mounting heavy child subtrees until the section is opened. */
  lazy?: boolean;
  compact?: boolean;
  className?: string;
  testId?: string;
  children: ReactNode;
}

/**
 * Progressive-disclosure collapsible panel with icon-led header, tabular count
 * badge, smooth CSS grid-row transition, and optional lazy subtree mounting.
 */
export function AgentCollapsibleSection({
  title,
  icon,
  count,
  badge,
  statusTone,
  actions,
  defaultOpen = true,
  open: controlledOpen,
  onOpenChange,
  lazy = false,
  compact = false,
  className,
  testId,
  children,
}: AgentCollapsibleSectionProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const [everOpened, setEverOpened] = useState(controlledOpen ?? defaultOpen);
  const panelId = useId();
  const isOpen = controlledOpen ?? uncontrolledOpen;

  const toggle = () => {
    const next = !isOpen;
    if (next && !everOpened) setEverOpened(true);
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  };

  const shouldRenderBody = !lazy || isOpen || everOpened;

  return (
    <section
      data-testid={testId}
      data-open={isOpen ? "true" : "false"}
      data-compact={compact ? "true" : undefined}
      className={`av-agent-collapsible${className ? ` ${className}` : ""}`}
    >
      <div className="av-agent-collapsible-head">
        <button
          type="button"
          className="av-agent-collapsible-trigger"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={toggle}
        >
          <svg
            className="av-agent-collapsible-chevron"
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
          {icon && (
            <span className="av-agent-collapsible-icon" aria-hidden="true">
              {icon}
            </span>
          )}
          {statusTone && <AgentStatusDot tone={statusTone} size="sm" />}
          <span className="av-agent-collapsible-title">{title}</span>
          {count !== undefined && count !== "" && (
            <span className="av-agent-collapsible-count">{count}</span>
          )}
          {badge}
        </button>
        {actions && <div className="av-agent-collapsible-actions">{actions}</div>}
      </div>

      <div id={panelId} className="av-agent-collapsible-collapse" hidden={!isOpen}>
        <div className="av-agent-collapsible-inner">
          {shouldRenderBody ? children : null}
        </div>
      </div>
    </section>
  );
}
