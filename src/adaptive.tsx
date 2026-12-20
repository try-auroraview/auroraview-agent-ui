"use client";

import { ActionRow, type ActionRowProps } from "./action-row.js";

export { AgentIconButton, type AgentIconButtonProps } from "./collapsible.js";

export interface AgentPaneLayoutInput {
  /** Measured content box of the entire workbench, in CSS pixels. */
  width: number;
  railWidth?: number;
  /** Requested open widths. Zero or omitted means closed. */
  sidebarWidth?: number;
  rightWidth?: number;
  profileWidth?: number;
  centerMin?: number;
  sidebarMin?: number;
  rightMin?: number;
  splitterWidth?: number;
}

export interface AgentPaneLayout {
  sidebarWidth: number;
  centerWidth: number;
  rightWidth: number;
  maxRightWidth: number;
  profileWidth: number;
  sidebarOverlay: boolean;
  rightOverlay: boolean;
  profileOverlay: boolean;
}

function px(value = 0) {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

/** Preserve chat first, then preview, sidebar and inspector. Never mutate saved open states. */
export function resolveAgentPaneLayout(input: AgentPaneLayoutInput): AgentPaneLayout {
  const width = px(input.width);
  const room = Math.max(0, width - px(input.railWidth));
  const center = px(input.centerMin ?? 360);
  const splitter = px(input.splitterWidth ?? 7);
  const sidebar = px(input.sidebarWidth);
  const right = px(input.rightWidth);
  const profile = px(input.profileWidth);
  const minLeft = sidebar ? px(input.sidebarMin ?? 198) : 0;
  const minRight = right ? px(input.rightMin ?? 300) : 0;
  const rightOverlay = !!right && (width < 1024 || room < center + minRight + splitter);
  const separator = right && !rightOverlay ? splitter : 0;
  const budget = room - center - separator - (rightOverlay ? 0 : minRight);
  const sidebarOverlay = !!sidebar && (width < 720 || budget < minLeft);
  const profileOverlay = !!profile && (width < 1024 || budget < profile + (sidebarOverlay ? 0 : minLeft));
  const profileWidth = Math.min(room, profile);
  const dockProfile = profileOverlay ? 0 : profileWidth;
  const sidebarWidth = sidebarOverlay ? Math.min(room, sidebar)
    : sidebar ? Math.min(Math.max(sidebar, minLeft), budget - dockProfile) : 0;
  const dockLeft = sidebarOverlay ? 0 : sidebarWidth;
  const available = room - dockLeft - dockProfile - separator;
  const maxRightWidth = rightOverlay ? room : Math.max(0, available - center);
  const rightWidth = right ? Math.min(maxRightWidth, Math.max(right, minRight)) : 0;
  return {
    sidebarWidth, rightWidth, profileWidth, maxRightWidth,
    centerWidth: available - (rightOverlay ? 0 : rightWidth),
    sidebarOverlay, rightOverlay, profileOverlay,
  };
}

export type AgentAdaptiveComposerFooterProps = ActionRowProps;

export function AgentAdaptiveComposerFooter({ className, ...props }: AgentAdaptiveComposerFooterProps) {
  return <div className={["av-adaptive-composer", className].filter(Boolean).join(" ")} data-dcc-slot="toolbar">
    <ActionRow {...props} />
  </div>;
}
