"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export type AgentHudEdge = "top" | "left" | "right" | "bottom";
export type AgentHudGlowTone = "neutral" | "active" | "warning" | "error";

export interface AgentHudBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AgentHudDockProps {
  edge?: AgentHudEdge;
  mode: "strip" | "expanded";
  onModeChange?: (mode: "strip" | "expanded") => void;
  onEdgeChange?: (edge: AgentHudEdge) => void;
  glowTone?: AgentHudGlowTone;
  breathing?: boolean;
  reducedMotion?: boolean;
  /** Reports dock bounding box for host click-through / hit-region sync. */
  onBoundsChange?: (rect: AgentHudBounds) => void;
  leadingEnd?: ReactNode;
  trailingEnd?: ReactNode;
  strip: ReactNode;
  panel?: ReactNode;
  dockLabel?: string;
  className?: string;
}

/** Edge-dockable compact HUD container with pure CSS breathing glow and bounds reporting. */
export function AgentHudDock({
  edge = "top", mode, onModeChange, onEdgeChange, glowTone = "neutral",
  breathing = false, reducedMotion = false, onBoundsChange, leadingEnd, trailingEnd,
  strip, panel, dockLabel = "Agent HUD", className,
}: AgentHudDockProps) {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const panelId = useId();
  const onBoundsChangeRef = useRef(onBoundsChange);
  onBoundsChangeRef.current = onBoundsChange;
  const lastBoundsRef = useRef<AgentHudBounds | null>(null);
  const hasBoundsCallback = Boolean(onBoundsChange);

  useEffect(() => {
    if (!node || !hasBoundsCallback) {
      lastBoundsRef.current = null;
      return;
    }
    const emit = () => {
      const rect = node.getBoundingClientRect();
      const next: AgentHudBounds = {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
      const prev = lastBoundsRef.current;
      if (prev && prev.x === next.x && prev.y === next.y
        && prev.width === next.width && prev.height === next.height) {
        return;
      }
      lastBoundsRef.current = next;
      onBoundsChangeRef.current?.(next);
    };
    emit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(emit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, hasBoundsCallback, mode, edge]);

  const edges: AgentHudEdge[] = ["top", "left", "right", "bottom"];
  const cycleEdge = () => {
    if (!onEdgeChange) return;
    const next = edges[(edges.indexOf(edge) + 1) % edges.length];
    onEdgeChange(next);
  };

  return <aside ref={setNode} className={["av-agent-hud", className].filter(Boolean).join(" ")}
    aria-label={dockLabel} data-edge={edge} data-mode={mode} data-tone={glowTone}
    data-breathing={breathing && !reducedMotion ? "true" : "false"}>
    <div className="av-agent-hud-frame">
      <div className="av-agent-hud-glow" aria-hidden="true" />
      <div className="av-agent-hud-strip">
        {leadingEnd && <div className="av-agent-hud-end">{leadingEnd}</div>}
        <div className="av-agent-hud-strip-body">{strip}</div>
        {trailingEnd && <div className="av-agent-hud-end">{trailingEnd}</div>}
        {onModeChange && (
          <button type="button" className="av-agent-hud-toggle"
            aria-expanded={mode === "expanded"} aria-controls={panel ? panelId : undefined}
            aria-label={mode === "expanded" ? "Collapse HUD" : "Expand HUD"}
            onClick={() => onModeChange(mode === "expanded" ? "strip" : "expanded")}>
            <svg viewBox="0 0 14 14" width="12" height="12" fill="none" aria-hidden="true"
              className="av-agent-chevron" data-open={mode === "expanded" ? "true" : "false"}>
              <path d="M3.25 5.25 7 9l3.75-3.75" stroke="currentColor" strokeWidth="1.5"
                strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </div>
      {mode === "expanded" && panel && (
        <div id={panelId} className="av-agent-hud-panel">
          {panel}
          {onEdgeChange && (
            <div className="av-agent-hud-footer">
              <button type="button" className="av-agent-hud-edge-btn" onClick={cycleEdge}>
                Dock edge: {edge}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  </aside>;
}

export interface AgentHudAlertBannerProps {
  tone?: AgentHudGlowTone;
  title: string;
  detail?: string;
  badge?: string;
  primaryAction?: { label: string; onClick: () => void };
  onDismiss?: () => void;
  className?: string;
}

/** Non-blocking completion or attention banner with optional jump-back action. */
export function AgentHudAlertBanner({
  tone = "active", title, detail, badge, primaryAction, onDismiss, className,
}: AgentHudAlertBannerProps) {
  return <div className={["av-agent-hud-alert", className].filter(Boolean).join(" ")}
    role="status" data-tone={tone}>
    <div className="av-agent-hud-alert-body">
      <div className="av-agent-hud-alert-head">
        <strong>{title}</strong>
        {badge && <span className="av-agent-hud-badge">{badge}</span>}
      </div>
      {detail && <p>{detail}</p>}
    </div>
    <div className="av-agent-hud-alert-actions">
      {primaryAction && (
        <button type="button" data-primary="true" onClick={primaryAction.onClick}>
          {primaryAction.label}
        </button>
      )}
      {onDismiss && (
        <button type="button" className="av-agent-icon-btn" aria-label="Dismiss alert" onClick={onDismiss}>
          <svg viewBox="0 0 14 14" width="12" height="12" fill="none" aria-hidden="true">
            <path d="M4 4l6 6M10 4l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
  </div>;
}

export interface AgentHudHeldQueueProps<T> {
  items: readonly T[];
  getKey: (item: T) => string;
  expanded?: boolean;
  onToggle?: () => void;
  renderItem: (item: T) => ReactNode;
  label?: string;
  className?: string;
}

/** Collapsible queue showing concurrent held approvals or pending requests inside a HUD. */
export function AgentHudHeldQueue<T>({
  items, getKey, expanded: controlledExpanded, onToggle, renderItem,
  label = "Pending requests", className,
}: AgentHudHeldQueueProps<T>) {
  const [internalExpanded, setInternalExpanded] = useState(false);
  const listId = useId();
  if (items.length === 0) return null;
  const expanded = controlledExpanded ?? internalExpanded;
  const toggle = onToggle ?? (() => setInternalExpanded((value) => !value));

  return <section className={["av-agent-hud-queue", className].filter(Boolean).join(" ")}>
    <button type="button" className="av-agent-hud-queue-toggle" aria-expanded={expanded} aria-controls={listId}
      onClick={toggle}>
      <span>{label}</span>
      <span className="av-agent-hud-badge">{items.length}</span>
      <svg viewBox="0 0 14 14" width="12" height="12" fill="none" aria-hidden="true"
        className="av-agent-chevron" data-open={expanded ? "true" : "false"}>
        <path d="M5.25 3.25 9 7l-3.75 3.75" stroke="currentColor" strokeWidth="1.5"
          strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
    {expanded && (
      <div id={listId} className="av-agent-hud-queue-list">
        {items.map((item) => <div key={getKey(item)} className="av-agent-hud-queue-item">{renderItem(item)}</div>)}
      </div>
    )}
  </section>;
}
