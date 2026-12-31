"use client";

import { memo, type MouseEvent, type ReactNode } from "react";
import { AgentButton, type AgentButtonProps } from "./ui-primitives.js";
import { SurfaceGlyph } from "./icon-vector.js";

export { AgentIconButton, type AgentIconButtonProps } from "./collapsible.js";
export { ActionRow as AgentSurfaceToolbar, type ActionRowProps as AgentSurfaceToolbarProps } from "./action-row.js";

export interface AgentSurfaceActionPillProps extends Omit<AgentButtonProps, "children" | "leftIcon" | "rightIcon"> {
  label: ReactNode;
  icon?: ReactNode;
  trailing?: ReactNode;
  /** Omit for an action. Only toggles should advertise a pressed state. */
  active?: boolean;
}

export const AgentSurfaceActionPill = memo(function AgentSurfaceActionPill({
  label, icon, trailing, active, className, ...rest
}: AgentSurfaceActionPillProps) {
  return <AgentButton variant="outline" size="sm" aria-pressed={active} {...rest}
    className={["av-surface-pill", className].filter(Boolean).join(" ")}
    leftIcon={icon} rightIcon={trailing}>{label}</AgentButton>;
});

export interface AgentFileReferenceChipProps {
  /** Opaque, host-scoped handle. Never used as an href or asset URL. */
  referenceId: string;
  label: string;
  badge?: string;
  title?: string;
  icon?: ReactNode;
  className?: string;
  onOpen?: (referenceId: string) => void;
  onContextMenu?: (event: MouseEvent<HTMLButtonElement>, referenceId: string) => void;
}

/** Desktop-style document, folder, or media reference with an optional line/version badge. */
export const AgentFileReferenceChip = memo(function AgentFileReferenceChip({
  referenceId, label, badge, title, icon, className, onOpen, onContextMenu,
}: AgentFileReferenceChipProps) {
  const attrs = {
    title: title ?? label,
    className: ["av-reference-chip", className].filter(Boolean).join(" "),
  };
  const content = <>
    <span aria-hidden="true">{icon ?? <SurfaceGlyph name="document" />}</span>
    <span className="av-reference-label">{label}</span>
    {badge && <small>{badge}</small>}
  </>;
  if (!onOpen) return <span {...attrs}>{content}</span>;
  return <button type="button" {...attrs} onClick={() => onOpen(referenceId)}
    onContextMenu={onContextMenu && (event => onContextMenu(event, referenceId))}>{content}</button>;
});
