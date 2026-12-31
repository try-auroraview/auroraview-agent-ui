"use client";

import { useMemo, useState, type ReactNode } from "react";
import { SurfaceGlyph } from "./icon-vector.js";
import { AgentIconButton, AgentSurfaceActionPill, AgentSurfaceToolbar } from "./surface-controls.js";
import {
  applyAgentLiveWorkspaceEvent, createAgentLiveWorkspaceState,
  type AgentLibrarySaveState, type AgentLiveSurfaceModel, type AgentLiveWorkspaceEvent,
  type AgentLiveWorkspaceReceipt, type AgentLiveWorkspaceState,
} from "./live-workspace-model.js";
import type { AgentWorkspacePanel, AgentWorkspaceProps } from "./workspace.js";
import { useOverlayOcclusion } from "./overlay-context.js";

export function liveEventId(prefix: string): string {
  return prefix + ":" + (globalThis.crypto?.randomUUID?.() ?? Date.now() + ":" + Math.random().toString(36).slice(2));
}

export interface AgentLiveWorkspaceLabels {
  launch?: string;
  pin: string;
  unpin: string;
  dockLeft: string;
  dockRight: string;
  restoreChat: string;
  saveSnapshot: string;
  conversation: string;
  surface: string;
  preview?: string;
  history: string;
  unsupportedPlugin: string;
  deniedPlugin?: string;
  saveStates?: Partial<Record<AgentLibrarySaveState, string>>;
  noSurface: string;
  revision: string;
  split?: string;
  focus?: string;
  more?: string;
}

const defaults = {
  pin: "Pin layout", unpin: "Unpin layout", dockLeft: "Dock left", dockRight: "Dock right",
  restoreChat: "Restore chat", saveSnapshot: "Save snapshot", conversation: "Chat",
  surface: "Workbench", history: "History", unsupportedPlugin: "Unsupported surface plugin",
  noSurface: "No active surface", revision: "rev", split: "Split equally", focus: "Focus workbench", more: "More actions",
};

export interface AgentLiveSurfaceHeaderProps {
  state: AgentLiveWorkspaceState;
  surface: AgentLiveSurfaceModel;
  onEvent: (event: AgentLiveWorkspaceEvent) => void;
  onPersistArtifact?: (surface: AgentLiveSurfaceModel) => void;
  labels?: Partial<AgentLiveWorkspaceLabels>;
  actions?: ReactNode;
}

export interface LiveLayoutProps extends
  Pick<AgentLiveSurfaceHeaderProps, "state" | "onEvent" | "onPersistArtifact" | "labels">,
  Omit<AgentWorkspaceProps, "labels" | "previewPosition" | "previewSizing" | "livePreview"> {
  /** Extra host actions, kept with the secondary controls on a narrow surface. */
  surfaceActions?: (surface: AgentLiveSurfaceModel) => ReactNode;
  /** A registered surface ID that promotes the existing visible preview in place. */
  previewSurfaceId?: string;
}

export interface AgentLiveSurfaceLauncherProps {
  state: AgentLiveWorkspaceState;
  surfaceId: string;
  onEvent: (event: AgentLiveWorkspaceEvent) => void;
  mode?: "surface-focus" | "split";
  label?: string;
}

/** A host may place a launch action in an existing message, command strip or artifact card. */
export function AgentLiveSurfaceLauncher({
  state, surfaceId, onEvent, mode = "surface-focus", label = "Show workbench",
}: AgentLiveSurfaceLauncherProps) {
  if (!state.capabilities["layout.promote"] || !Object.hasOwn(state.surfaces, surfaceId)) return null;
  const surface = state.surfaces[surfaceId];
  return <AgentSurfaceActionPill label={label} icon={<SurfaceGlyph name="split-grid" />} variant="primary"
    onClick={() => onEvent({ type: "layout.propose", eventId: liveEventId("show"), source: "user",
      surfaceId, mode, baseRevision: surface.revision })} />;
}

export interface AgentLivePreviewOptions {
  surfaceId: string;
  sessionId: string;
  /** An opaque local identity that changes when a session reconnects to a different host. */
  scopeKey?: string;
  enabled?: boolean;
  labels?: Partial<AgentLiveWorkspaceLabels>;
}

/** Optional, local layout management for an existing preview. No data, edit or save authority. */
export function useWorkspacePreview({ livePreview, ...props }: AgentWorkspaceProps): AgentWorkspaceProps {
  const { surfaceId, sessionId, scopeKey, enabled = true, labels } = livePreview ?? {};
  const available = !!props.preview && props.previewVisible !== false;
  const title = props.labels?.preview ?? labels?.surface ?? defaults.surface;
  const seed = useMemo(() => {
    if (!surfaceId?.trim() || !sessionId?.trim() || !available) return;
    return createAgentLiveWorkspaceState({
      capabilities: { "layout.promote": enabled, "surface.edit": false, "surface.patch": false, "artifact.persist": false },
      surfaces: [{ id: surfaceId, sessionId, title, revision: 0, nodes: [] }],
    });
  }, [surfaceId, sessionId, scopeKey, available, enabled, title]);
  const [current, setCurrent] = useState<{ seed: AgentLiveWorkspaceState; state: AgentLiveWorkspaceState }>();
  if (!seed || !surfaceId) return props;
  const state = current?.seed === seed ? current.state : seed;
  const onEvent = (event: AgentLiveWorkspaceEvent) => setCurrent(previous => ({
    seed, state: applyAgentLiveWorkspaceEvent(previous?.seed === seed ? previous.state : seed, event).state,
  }));
  const launcher = enabled && <div className="av-live-launch">
    <AgentLiveSurfaceLauncher state={state} onEvent={onEvent} surfaceId={surfaceId} label={labels?.launch} />
  </div>;
  return projectLiveLayout({ ...props, state, onEvent, previewSurfaceId: surfaceId, labels: { ...props.labels, ...labels } },
    undefined, launcher);
}

export function AgentLiveSurfaceHeader({ surface, state, onEvent, onPersistArtifact, labels: overrides, actions }: AgentLiveSurfaceHeaderProps) {
  const labels = { ...defaults, ...overrides };
  const { layout, capabilities, surfaces } = state;
  const left = layout.dockSide === "left";
  const pinned = layout.pinned;
  const focus = layout.mode === "surface-focus";
  const candidates = Object.values(surfaces).filter(candidate => candidate.sessionId === surface.sessionId);
  const title = <div className="av-live-surface-title-group">
    {capabilities["layout.promote"] && candidates.length > 1
      ? <select className="av-live-surface-title" aria-label={labels.surface} value={surface.id}
          onChange={event => onEvent({
            eventId: liveEventId("select"), type: "layout.apply", source: "user",
            surfaceId: event.currentTarget.value, mode: layout.mode === "split" ? "split" : "surface-focus",
          })}>
          {candidates.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.title}</option>)}
        </select>
      : <h3 className="av-live-surface-title" title={surface.title}>{surface.title}</h3>}
    {surface.revision > 0 && <span className="av-live-badge" data-badge="revision">{labels.revision} {surface.revision}</span>}
    {surface.artifactRef && <span className="av-live-badge" data-badge="artifact-version"
      title={surface.artifactRef.version}>{surface.artifactRef.version}</span>}
    {surface.saveState && surface.saveState !== "idle" &&
      <span className="av-live-badge" data-save-state={surface.saveState} role="status">
        {overrides?.saveStates?.[surface.saveState] ?? surface.saveState}
      </span>}
  </div>;

  return <header className="av-live-surface-header">
    <AgentSurfaceToolbar className="av-live-surface-actions" controls={title} moreLabel={labels.more}
      secondary={<>
        {actions}
        <AgentIconButton label={pinned ? labels.unpin : labels.pin} icon={<SurfaceGlyph name="pin" />}
          active={pinned} aria-pressed={pinned} onClick={() => onEvent({
            eventId: liveEventId("pin"), source: "user", type: pinned ? "layout.unpin" : "layout.pin",
          })} />
        {capabilities["layout.dock"] && <AgentIconButton label={left ? labels.dockRight : labels.dockLeft}
          icon={<SurfaceGlyph name={left ? "dock-right" : "dock-left"} />} onClick={() => onEvent({
            eventId: liveEventId("dock"), source: "user", type: "layout.apply", mode: layout.mode,
            surfaceId: surface.id, dockSide: left ? "right" : "left", compactPane: layout.compactPane,
          })} />}
        {capabilities["layout.promote"] && <AgentIconButton label={focus ? labels.split : labels.focus}
          icon={<SurfaceGlyph name={focus ? "split-grid" : "fit-view"} />} onClick={() => onEvent({
            eventId: liveEventId("focus"), source: "user", type: "layout.apply", surfaceId: surface.id,
            mode: focus ? "split" : "surface-focus", compactPane: layout.compactPane,
          })} />}
      </>}>
      {onPersistArtifact && capabilities["artifact.persist"] &&
        <AgentSurfaceActionPill label={labels.saveSnapshot} aria-label={labels.saveSnapshot} title={labels.saveSnapshot}
          icon={<SurfaceGlyph name="save" />} disabled={surface.saveState === "saving"} onClick={() => onPersistArtifact(surface)} />}
      {capabilities["layout.restore"] &&
        <AgentIconButton label={labels.restoreChat} icon={<SurfaceGlyph name="chat" />} onClick={() =>
          onEvent({ eventId: liveEventId("restore"), source: "user", type: "layout.restore" })} />}
    </AgentSurfaceToolbar>
  </header>;
}

export interface AgentLiveReceiptNoticeProps {
  receipt?: AgentLiveWorkspaceReceipt;
}

function needsNotice(receipt?: AgentLiveWorkspaceReceipt): receipt is AgentLiveWorkspaceReceipt {
  return !!receipt && ["conflict", "denied", "unsupported", "rejected"].includes(receipt.status);
}

export function AgentLiveReceiptNotice({ receipt }: AgentLiveReceiptNoticeProps) {
  if (!needsNotice(receipt)) return null;
  return <div className="av-live-receipt-banner" role="alert" data-receipt-status={receipt.status}>
    <strong>{receipt.status}</strong><span>{receipt.reason ?? receipt.operation}</span>
  </div>;
}

function Inspector({ active, covered, label, controls, children }: {
  active?: AgentLiveSurfaceModel; covered: boolean; label?: string; controls?: ReactNode; children: ReactNode;
}) {
  useOverlayOcclusion(covered);
  return <section className={active ? "av-live-inspector av-live-surface" : "av-live-inspector"}
    hidden={covered} inert={covered} aria-label={active?.title ?? label}
    data-surface-id={active?.id} data-revision={active?.revision}>
    {controls}
    {children}
  </section>;
}

/** Project the controlled review onto the ordinary workspace slots. */
export function projectLiveLayout({
  state, onEvent, onPersistArtifact, surfaceActions, history, notices,
  preview: hostPreview, previewVisible = true, previewSurfaceId, selectedPanel: hostPanel, onPanelChange,
  surfaceProps, dockPosition, layout, labels: overrides, className, ...slots
}: LiveLayoutProps, render?: (surface: AgentLiveSurfaceModel, controls: ReactNode) => ReactNode,
  launcher?: ReactNode): AgentWorkspaceProps {
  const labels = { ...defaults, ...overrides };
  const { layout: live, surfaces } = state;
  const id = live.promotedSurfaceId;
  const active = live.mode !== "chat-first" && id && Object.hasOwn(surfaces, id) ? surfaces[id] : undefined;
  const hasInspector = !!hostPreview && previewVisible;
  const panelLayout = active && !hostPreview && layout?.previewPercent !== undefined
    ? { ...layout, primaryPercent: layout.primaryPercent ?? layout.previewPercent } : layout;
  const promotedInspector = hasInspector && !!active && active.id === previewSurfaceId;
  const covered = hasInspector && !!active && !promotedInspector;
  const selectedPanel: AgentWorkspacePanel = !active && hostPanel ? hostPanel
    : live.compactPane === "history" && history ? "history"
    : live.compactPane === "surface" && (active || hasInspector) ? "preview" : "conversation";
  const last = state.receipts.at(-1);
  const controls = active && <AgentLiveSurfaceHeader surface={active} state={state} onEvent={onEvent}
    onPersistArtifact={onPersistArtifact} labels={labels} actions={surfaceActions?.(active)} />;
  const review = active && !promotedInspector ? render?.(active, controls) : undefined;
  const preview = hasInspector ? <>
    <Inspector active={promotedInspector ? active : undefined} covered={covered} label={labels.preview}
      controls={promotedInspector ? controls : launcher}>{hostPreview}</Inspector>
    {!promotedInspector && review}
  </> : review;

  function switchPanel(panel: AgentWorkspacePanel) {
    if (!active) {
      onPanelChange?.(panel);
      if (hostPanel !== undefined) return;
    }
    onEvent({
      eventId: liveEventId("compact"), source: "user", type: "layout.apply", mode: live.mode, surfaceId: id,
      compactPane: panel === "preview" ? "surface" : panel,
    });
  }

  return {
    ...slots, history, preview, selectedPanel, onPanelChange: switchPanel,
    className: ["av-live-workspace", className].filter(Boolean).join(" "),
    surfaceProps: { ...surfaceProps, "data-live-mode": live.mode, "data-dock-side": live.dockSide, "data-pinned": String(live.pinned) },
    labels: { history: labels.history, conversation: labels.conversation, preview: active?.title ?? labels.preview ?? labels.surface },
    notices: needsNotice(last) ? <><AgentLiveReceiptNotice receipt={last} />{notices}</> : notices,
    layout: panelLayout,
    dockPosition: active ? live.dockSide : dockPosition,
    previewPosition: active && live.dockSide === "right" ? "before" : "after",
    previewSizing: active ? (live.mode === "split" ? "equal" : "primary") : undefined,
  };
}
