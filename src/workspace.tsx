"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Group, Panel, Separator, SeparatorOverlay, useGroupRef, type Layout } from "react-resizable-panels";
import { useWorkspacePreview, type AgentLivePreviewOptions } from "./live-layout.js";

export type AgentWorkspacePanel = "history" | "conversation" | "preview";
export type AgentWorkspacePreset = "desktop" | "dcc";
export type AgentWorkspaceDockPosition = "left" | "right" | "bottom" | "floating";
export type AgentWorkspaceResizeMode = "live" | "deferred";
export type AgentWorkspaceDepth = "normal" | "short" | "flat";

export interface AgentWorkspaceLayout {
  compactBelow: number;
  historyPercent: number;
  previewPercent: number;
  /** Optional primary work surface width as a percentage of the whole workspace. */
  primaryPercent?: number;
}

export interface AgentWorkspaceRoom {
  readonly compact: boolean;
  readonly slim: boolean;
  readonly depth: AgentWorkspaceDepth;
}

export type AgentWorkspaceSlot = ReactNode | ((room: AgentWorkspaceRoom) => ReactNode);

const presets: Record<AgentWorkspacePreset, AgentWorkspaceLayout> = {
  desktop: { compactBelow: 760, historyPercent: 22, previewPercent: 27 },
  dcc: { compactBelow: 920, historyPercent: 23, previewPercent: 28 },
};

/** Only breakpoints enter React state so pixel drags do not re-render embedded DCC docks. */
export function workspaceLayout(width: number, height: number, compactBelow: number): AgentWorkspaceRoom {
  return {
    compact: width < compactBelow,
    slim: width < 270,
    depth: height < 224 ? "flat" : height < 340 ? "short" : "normal",
  };
}

/** Determine which primary panes are currently visible under compact vs split mode. */
export function visiblePanes(compact: boolean, selected: AgentWorkspacePanel) {
  return {
    conversation: !compact || selected === "conversation",
    history: !compact || selected === "history",
  };
}

export interface AgentWorkspaceProps {
  history?: AgentWorkspaceSlot;
  children: AgentWorkspaceSlot;
  preview?: ReactNode;
  previewVisible?: boolean;
  /** Opt an existing inspector into shared promotion, pinning, docking and restore controls. */
  livePreview?: AgentLivePreviewOptions;
  /** Logical order relative to the conversation. History always stays first. */
  previewPosition?: "before" | "after";
  /** Ordinary previews keep the original 45% cap. Promoted surfaces share the remaining room with chat. */
  previewSizing?: "secondary" | "equal" | "primary";
  className?: string;
  surfaceProps?: { style?: CSSProperties; [key: `data-${string}`]: string | undefined };
  labels?: Partial<Record<AgentWorkspacePanel, string>>;
  resizeLabels?: Partial<Record<"history" | "preview", string>>;
  selectedPanel?: AgentWorkspacePanel;
  onPanelChange?: (panel: AgentWorkspacePanel) => void;
  preset?: AgentWorkspacePreset;
  layout?: Partial<AgentWorkspaceLayout>;
  layoutKey?: string;
  /** Position of the compact-mode panel switcher ("top" by default, "bottom" for mobile/narrow docks). */
  compactNavigation?: "top" | "bottom";
  /** Optional compact toggle button when history is the only alternate pane inside an embedded DCC dock. */
  compactConversation?: boolean;
  /** Optional slim workbench header rendered above the resizable panels. */
  header?: AgentWorkspaceSlot;
  /** Optional slim toolbar rendered beside compact panel navigation (embedded DCC hosts). */
  toolbar?: AgentWorkspaceSlot;
  /** Optional host notice strip rendered between the header/toolbar and panels. */
  notices?: ReactNode;
  /** Optional slim workbench footer rendered below the resizable panels. */
  footer?: ReactNode;
  /** Optional host dock position hint exposed via data-dcc-dock. */
  dockPosition?: AgentWorkspaceDockPosition;
  /** Resize panes in real time (`"live"`, default) or show a divider preview until release (`"deferred"`). */
  resizeMode?: AgentWorkspaceResizeMode;
  /** Optional host scale observer (e.g. Qt high-DPI scale watcher in Maya/Houdini docks). */
  observeScale?: (element: HTMLElement, onMeasure: () => void) => () => void;
}

function loadLayout(key: string | undefined, panelIds: string[]): Layout | undefined {
  if (!key) return;
  try {
    const sizes: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
    if (Array.isArray(sizes) && sizes.length === panelIds.length &&
      sizes.every((size) => typeof size === "number" && size > 0 && size <= 100) &&
      Math.abs(sizes.reduce((total, size) => total + size, 0) - 100) < 0.01) {
      return Object.fromEntries(panelIds.map((id, index) => [id, sizes[index]]));
    }
  } catch { /* Storage may be unavailable in an embedded surface. */ }
}

export function AgentWorkspace(props: AgentWorkspaceProps) {
  const panels = useWorkspacePreview(props);
  return <WorkspacePanels {...panels} />;
}

function WorkspacePanels({
  history, children, preview, previewVisible = true, className, surfaceProps, labels, resizeLabels,
  previewPosition = "after", previewSizing = "secondary",
  selectedPanel, onPanelChange, preset = "desktop", layout, layoutKey,
  compactNavigation = "top", compactConversation = false, header, toolbar, notices, footer,
  dockPosition, resizeMode = "live", observeScale,
}: AgentWorkspaceProps) {
  const [active, setActive] = useState<AgentWorkspacePanel>("conversation");
  const [room, setRoom] = useState<AgentWorkspaceRoom>({
    compact: preset === "dcc",
    slim: false,
    depth: "normal",
  });
  const { compact } = room;
  const root = useRef<HTMLDivElement>(null);
  const group = useGroupRef();
  const previousSizing = useRef<AgentWorkspaceProps["previewSizing"]>("secondary");
  const id = useId();
  const { compactBelow, historyPercent } = { ...presets[preset], ...layout };
  const hasHistory = Boolean(history);
  const hasPreview = Boolean(preview) && previewVisible;
  const resized = useMemo(() => new Map<string, Layout>(), [layoutKey, hasHistory]);
  const promoted = hasPreview && previewSizing !== "secondary";
  const availablePercent = 100 - (hasHistory ? historyPercent : 0);
  const previewPercent = previewSizing === "primary" ? layout?.primaryPercent ?? availablePercent * 0.64
    : previewSizing === "equal" ? availablePercent * 0.5 : layout?.previewPercent ?? presets[preset].previewPercent;
  const selected = selectedPanel ?? active;
  const panel = (selected === "preview" && !hasPreview) || (selected === "history" && !hasHistory)
    ? "conversation" : selected;
  const switchTo = (key: AgentWorkspacePanel) => { setActive(key); onPanelChange?.(key); };
  const alternate: AgentWorkspacePanel = panel === "history" ? "conversation" : "history";
  const alternateLabel = alternate === "history" ? labels?.history ?? "History" : labels?.conversation ?? "Chat";
  const buttons: [AgentWorkspacePanel, string][] = [];
  if (hasHistory) buttons.push(["history", labels?.history ?? "History"]);
  buttons.push(["conversation", labels?.conversation ?? "Chat"]);
  if (hasPreview) buttons.push(["preview", labels?.preview ?? "Preview"]);

  const panelIds = useMemo(() => [
    ...(hasHistory ? [`${id}-history`] : []),
    `${id}-conversation`,
    ...(hasPreview ? [`${id}-preview`] : []),
  ], [id, hasHistory, hasPreview]);
  const storageKey = layoutKey
    ? `auroraview:agent-layout:v1:${layoutKey}:${Number(hasHistory)}${Number(hasPreview)}${promoted ? ":" + previewSizing : ""}`
    : undefined;
  const savedLayout = useMemo(() => loadLayout(storageKey, panelIds), [storageKey, panelIds]);

  // The panel library remembers sizes by panel ID. Switch proportions only when
  // the requested sizing mode changes, never on a stream update or a dock swap.
  useEffect(() => {
    if (!hasPreview || compact || !root.current?.clientWidth) return;
    const restoring = previousSizing.current !== "secondary" && !promoted;
    previousSizing.current = previewSizing;
    if (!promoted && !restoring) return;
    group.current?.setLayout(resized.get(previewSizing) ?? savedLayout ?? {
      ...(hasHistory ? { [`${id}-history`]: historyPercent } : {}),
      [`${id}-conversation`]: availablePercent - previewPercent,
      [`${id}-preview`]: previewPercent,
    });
  }, [group, id, promoted, compact, previewSizing, hasHistory, historyPercent, availablePercent, previewPercent,
    savedLayout, resized, hasPreview]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = (width = element.clientWidth, height = element.clientHeight) => {
      const next = workspaceLayout(width, height || 600, compactBelow);
      if (height > 0) {
        element.style.setProperty("--av-agent-workspace-height", `${height}px`);
      }
      setRoom((prev) =>
        prev.compact === next.compact && prev.slim === next.slim && prev.depth === next.depth
          ? prev
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(([entry]) => {
      const w = entry?.contentRect?.width ?? element.clientWidth;
      const h = entry?.contentRect?.height ?? element.clientHeight;
      measure(w, h);
    });
    observer.observe(element);
    const stopScale = observeScale ? observeScale(element, () => measure()) : undefined;
    return () => {
      stopScale?.();
      observer.disconnect();
    };
  }, [compactBelow, observeScale]);

  const navigation = compact && compactConversation && hasHistory && !hasPreview ? (
    <button
      type="button"
      className="av-agent-history-toggle"
      aria-label={alternateLabel}
      title={alternateLabel}
      aria-controls={`${id}-${alternate}`}
      onClick={() => switchTo(alternate)}
    >
      {alternate === "history" ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M9 3v18" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="m12 19-7-7 7-7" />
          <path d="M19 12H5" />
        </svg>
      )}
    </button>
  ) : buttons.length > 1 ? (
    <nav className="av-agent-navigation" data-position={compactNavigation} aria-label={labels?.conversation ?? "Conversation panels"}>
      {buttons.map(([key, label]) => <button type="button" key={key}
        aria-controls={`${id}-${key}`} aria-pressed={panel === key}
        onClick={() => switchTo(key)}>{label}</button>)}
    </nav>
  ) : null;

  const renderedHeader = typeof header === "function" ? header(room) : header;
  const renderedToolbar = typeof toolbar === "function" ? toolbar(room) : toolbar;
  const renderedHistory = typeof history === "function" ? history(room) : history;
  const renderedChildren = typeof children === "function" ? children(room) : children;
  const previewPanel = hasPreview && <Panel key="preview" id={`${id}-preview`} className="av-agent-preview"
    data-pane="preview" data-active={panel === "preview"} defaultSize={`${previewPercent}%`}
    minSize={compact ? 0 : 200} maxSize={compact || promoted ? "100%" : "45%"} style={{ overflow: "hidden" }}>{preview}</Panel>;
  const previewSeparator = hasPreview && <Separator key="preview-separator" className="av-agent-separator"
    aria-label={resizeLabels?.preview ?? "Resize preview pane"} />;

  return <div {...surfaceProps} ref={root} className={`av-agent-workspace ${className ?? ""}`}
    data-compact={compact} data-slim={room.slim} data-depth={room.depth} data-notice={Boolean(notices)}
    data-compact-nav={compactNavigation} data-dcc-dock={dockPosition} data-resize-mode={resizeMode}>
    {renderedHeader && <header className="av-agent-workspace-header">{renderedHeader}</header>}
    {renderedToolbar ? (
      <header className="av-agent-workspace-toolbar">
        {compactNavigation === "top" && navigation}
        {renderedToolbar}
      </header>
    ) : (
      compactNavigation === "top" && navigation
    )}
    {notices}
    <Group groupRef={group} className="av-agent-panels" orientation="horizontal" disabled={compact}
      resizePreviewMode={resizeMode === "deferred" ? "separator" : "panel"}
      defaultLayout={savedLayout}
      onLayoutChanged={(sizes, { isUserInteraction }) => {
        if (!isUserInteraction || compact) return;
        if (hasPreview) resized.set(previewSizing, sizes);
        if (!storageKey) return;
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(panelIds.map((id) => sizes[id])));
        } catch { /* Resizing remains available without persistence. */ }
      }}>
      {resizeMode === "deferred" && <SeparatorOverlay className="av-agent-resize-guide" />}
      {hasHistory && <Panel key="history" id={`${id}-history`} className="av-agent-history"
        data-pane="history" data-active={panel === "history"} defaultSize={`${historyPercent}%`}
        minSize={compact ? 0 : 160} maxSize={compact ? "100%" : "40%"} style={{ overflow: "hidden" }}>{renderedHistory}</Panel>}
      {hasHistory && <Separator key="history-separator" className="av-agent-separator"
        aria-label={resizeLabels?.history ?? "Resize history pane"} />}
      {previewPosition === "before" && previewPanel}
      {previewPosition === "before" && previewSeparator}
      <Panel key="conversation" id={`${id}-conversation`} className="av-agent-conversation"
        data-pane="conversation" data-active={panel === "conversation"}
        minSize={compact ? 0 : 320} style={{ overflow: "hidden" }}>{renderedChildren}</Panel>
      {previewPosition === "after" && previewSeparator}
      {previewPosition === "after" && previewPanel}
    </Group>
    {compactNavigation === "bottom" && navigation}
    {footer && <footer className="av-agent-workspace-footer">{footer}</footer>}
  </div>;
}
