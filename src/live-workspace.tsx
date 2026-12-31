"use client";

import type { ReactNode } from "react";
import { AgentArtifactSurface } from "./artifact-surface.js";
import { AgentDataTable } from "./data-widgets.js";
import { AgentParameterForm, type AgentParameterValue } from "./interactive-cards.js";
import { AgentImageGallery, type AgentGalleryImage } from "./media-gallery.js";
import {
  type AgentLiveComponentNode,
  type AgentLiveSurfaceModel,
  type AgentLiveTableRow,
  type AgentLiveWorkspaceDockSide,
  type AgentLiveWorkspaceEvent,
  type AgentLiveWorkspaceReceipt,
  type AgentLiveWorkspaceState,
} from "./live-workspace-model.js";
import {
  AgentWorkspace,
  type AgentWorkspaceDockPosition,
  type AgentWorkspaceLayout,
  type AgentWorkspacePanel,
  type AgentWorkspacePreset,
  type AgentWorkspaceRoom,
  type AgentWorkspaceSlot,
} from "./workspace.js";

export type AgentLiveSurfacePluginRenderer = (context: {
  node: Extract<AgentLiveComponentNode, { kind: "plugin" }>;
  surface: AgentLiveSurfaceModel;
  onEvent: (event: AgentLiveWorkspaceEvent) => void;
}) => ReactNode;

export type AgentLiveSurfaceRegistry = Readonly<Record<string, AgentLiveSurfacePluginRenderer>>;

export interface AgentLiveWorkspaceLabels {
  pin: string;
  unpin: string;
  dockLeft: string;
  dockRight: string;
  restoreChat: string;
  saveSnapshot: string;
  conversation: string;
  surface: string;
  history: string;
  unsupportedPlugin: string;
  noSurface: string;
  revision: string;
}

const DEFAULT_LABELS: AgentLiveWorkspaceLabels = {
  pin: "Pin layout",
  unpin: "Unpin layout",
  dockLeft: "Dock left",
  dockRight: "Dock right",
  restoreChat: "Restore chat",
  saveSnapshot: "Save snapshot",
  conversation: "Chat",
  surface: "Workbench",
  history: "History",
  unsupportedPlugin: "Unsupported surface plugin",
  noSurface: "No active surface",
  revision: "rev",
};

export interface AgentLiveWorkspaceProps {
  state: AgentLiveWorkspaceState;
  onEvent: (event: AgentLiveWorkspaceEvent) => void;
  /** Host-owned persistence hook matching CueMesh Library / ArtifactRef semantics. */
  onPersistArtifact?: (surface: AgentLiveSurfaceModel) => void;
  /** Optional third-party declarative plugin renderers keyed by `pluginType`. */
  registry?: AgentLiveSurfaceRegistry;
  /** Optional callback when user selects an image inside a gallery node. */
  onSelectImage?: (surfaceId: string, nodeId: string, image: AgentGalleryImage, index: number) => void;
  /** Optional callback when user submits a parameter form node. */
  onSubmitForm?: (surfaceId: string, nodeId: string, values: Record<string, AgentParameterValue>) => void;
  /** Active conversation slot. Stays mounted across layout mode changes. */
  children: AgentWorkspaceSlot;
  history?: AgentWorkspaceSlot;
  header?: AgentWorkspaceSlot;
  toolbar?: AgentWorkspaceSlot;
  notices?: ReactNode;
  footer?: ReactNode;
  preset?: AgentWorkspacePreset;
  layout?: Partial<AgentWorkspaceLayout>;
  layoutKey?: string;
  compactNavigation?: "top" | "bottom";
  labels?: Partial<AgentLiveWorkspaceLabels>;
  className?: string;
}

function createEventId(prefix: string): string {
  return `${prefix}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
}

function isNoticeReceipt(receipt: AgentLiveWorkspaceReceipt | undefined): boolean {
  if (!receipt) return false;
  return (
    receipt.status === "conflict" ||
    receipt.status === "denied" ||
    receipt.status === "unsupported" ||
    receipt.status === "rejected"
  );
}

export function AgentLiveWorkspace({
  state,
  onEvent,
  onPersistArtifact,
  registry,
  onSelectImage,
  onSubmitForm,
  children,
  history,
  header,
  toolbar,
  notices,
  footer,
  preset = "desktop",
  layout,
  layoutKey,
  compactNavigation = "top",
  labels: labelOverrides,
  className,
}: AgentLiveWorkspaceProps) {
  const labels = { ...DEFAULT_LABELS, ...labelOverrides };
  const { layout: liveLayout, surfaces, capabilities } = state;
  const isPromoted = liveLayout.mode !== "chat-first" && Boolean(liveLayout.promotedSurfaceId);
  const activeSurface = isPromoted && liveLayout.promotedSurfaceId
    ? surfaces[liveLayout.promotedSurfaceId]
    : undefined;
  const lastReceipt = state.receipts[state.receipts.length - 1];

  const selectedPanel: AgentWorkspacePanel =
    liveLayout.compactPane === "history" && history
      ? "history"
      : liveLayout.compactPane === "surface" && activeSurface
        ? "preview"
        : "conversation";

  const handlePanelChange = (panel: AgentWorkspacePanel) => {
    onEvent({
      eventId: createEventId("compact"),
      source: "user",
      type: "layout.apply",
      mode: liveLayout.mode,
      surfaceId: liveLayout.promotedSurfaceId,
      compactPane: panel === "history" ? "history" : panel === "preview" ? "surface" : "conversation",
    });
  };

  const renderNode = (surface: AgentLiveSurfaceModel, node: AgentLiveComponentNode): ReactNode => {
    switch (node.kind) {
      case "image-gallery":
        return (
          <AgentImageGallery
            key={node.id}
            title={node.title}
            images={node.images}
            layout={node.layout}
            columns={node.columns}
            onSelect={
              onSelectImage
                ? (image, index) => onSelectImage(surface.id, node.id, image, index)
                : undefined
            }
          />
        );

      case "data-table":
        return (
          <AgentDataTable<AgentLiveTableRow>
            key={node.id}
            title={node.title}
            columns={node.columns}
            rows={node.rows}
            getRowId={(row) => row.id}
            selectedRowId={node.selectedRowId}
          />
        );

      case "parameter-form":
        return (
          <AgentParameterForm
            key={node.id}
            title={node.title}
            description={node.description}
            fields={node.fields}
            values={node.values}
            submitting={node.submitting}
            disabled={node.disabled || !capabilities["surface.edit"]}
            onChange={(fieldId, value) =>
              onEvent({
                eventId: createEventId("edit"),
                source: "user",
                type: "surface.set-value",
                surfaceId: surface.id,
                nodeId: node.id,
                baseRevision: surface.revision,
                fieldId,
                value,
              })
            }
            onSubmit={
              onSubmitForm
                ? (values) => onSubmitForm(surface.id, node.id, values)
                : undefined
            }
          />
        );

      case "artifact":
        return (
          <AgentArtifactSurface
            key={node.id}
            title={node.title}
            description={node.description}
            html={node.html}
            sourceCode={node.sourceCode}
            sourceLanguage={node.sourceLanguage}
            srcUrl={node.srcUrl}
            allowedOrigins={node.allowedOrigins}
            versions={node.versions}
            activeVersionId={node.activeVersionId}
            reviewStatus={node.reviewStatus}
          />
        );

      case "plugin": {
        const renderer = registry?.[node.pluginType];
        if (!renderer) {
          return (
            <div key={node.id} className="av-live-node-unsupported" role="status">
              {labels.unsupportedPlugin}: <code>{node.pluginType}</code>
            </div>
          );
        }
        return <div key={node.id}>{renderer({ node, surface, onEvent })}</div>;
      }
    }
  };

  const toggleDockSide = () => {
    const nextSide: AgentLiveWorkspaceDockSide = liveLayout.dockSide === "left" ? "right" : "left";
    onEvent({
      eventId: createEventId("dock"),
      source: "user",
      type: "layout.apply",
      mode: liveLayout.mode,
      surfaceId: liveLayout.promotedSurfaceId,
      dockSide: nextSide,
    });
  };

  const previewNode = activeSurface ? (
    <section
      className="av-live-surface"
      data-surface-id={activeSurface.id}
      data-revision={activeSurface.revision}
      aria-label={activeSurface.title}
    >
      <header className="av-live-surface-header">
        <div className="av-live-surface-title-group">
          <h3 className="av-live-surface-title" title={activeSurface.title}>
            {activeSurface.title}
          </h3>
          <span className="av-live-badge" data-badge="revision">
            {labels.revision} {activeSurface.revision}
          </span>
          {activeSurface.artifactRef && (
            <span className="av-live-badge" data-badge="artifact-version">
              {activeSurface.artifactRef.version}
            </span>
          )}
          {activeSurface.saveState && activeSurface.saveState !== "idle" && (
            <span
              className="av-live-badge"
              data-save-state={activeSurface.saveState}
              role="status"
            >
              {activeSurface.saveState}
            </span>
          )}
        </div>

        <div className="av-live-surface-actions">
          <button
            type="button"
            aria-pressed={liveLayout.pinned}
            onClick={() =>
              onEvent({
                eventId: createEventId(liveLayout.pinned ? "unpin" : "pin"),
                source: "user",
                type: liveLayout.pinned ? "layout.unpin" : "layout.pin",
              })
            }
          >
            {liveLayout.pinned ? labels.unpin : labels.pin}
          </button>

          {capabilities["layout.dock"] && (
            <button type="button" onClick={toggleDockSide}>
              {liveLayout.dockSide === "left" ? labels.dockRight : labels.dockLeft}
            </button>
          )}

          {onPersistArtifact && capabilities["artifact.persist"] && (
            <button type="button" onClick={() => onPersistArtifact(activeSurface)}>
              {labels.saveSnapshot}
            </button>
          )}

          {capabilities["layout.restore"] && (
            <button
              type="button"
              onClick={() =>
                onEvent({
                  eventId: createEventId("restore"),
                  source: "user",
                  type: "layout.restore",
                })
              }
            >
              {labels.restoreChat}
            </button>
          )}
        </div>
      </header>

      <div className="av-live-surface-body">
        {activeSurface.nodes.length > 0 ? (
          activeSurface.nodes.map((node) => renderNode(activeSurface, node))
        ) : (
          <div className="av-live-node-unsupported">{labels.noSurface}</div>
        )}
      </div>
    </section>
  ) : undefined;

  const receiptNotice = isNoticeReceipt(lastReceipt) ? (
    <div className="av-live-receipt-banner" role="alert" data-receipt-status={lastReceipt.status}>
      <strong>{lastReceipt.status}</strong>
      <span>{lastReceipt.reason ?? lastReceipt.operation}</span>
    </div>
  ) : null;

  const combinedNotices = receiptNotice || notices ? (
    <>
      {receiptNotice}
      {notices}
    </>
  ) : undefined;

  const dockPosition: AgentWorkspaceDockPosition | undefined = isPromoted
    ? liveLayout.dockSide
    : undefined;

  const renderConversation = (room: AgentWorkspaceRoom) =>
    typeof children === "function" ? children(room) : children;

  return (
    <AgentWorkspace
      className={["av-live-workspace", className].filter(Boolean).join(" ")}
      surfaceProps={{
        "data-live-mode": liveLayout.mode,
        "data-dock-side": liveLayout.dockSide,
        "data-pinned": String(liveLayout.pinned),
      }}
      history={history}
      preview={previewNode}
      previewVisible={Boolean(activeSurface)}
      selectedPanel={selectedPanel}
      onPanelChange={handlePanelChange}
      labels={{
        history: labels.history,
        conversation: labels.conversation,
        preview: activeSurface?.title ?? labels.surface,
      }}
      header={header}
      toolbar={toolbar}
      notices={combinedNotices}
      footer={footer}
      preset={preset}
      layout={layout}
      layoutKey={layoutKey}
      compactNavigation={compactNavigation}
      dockPosition={dockPosition}
    >
      {renderConversation}
    </AgentWorkspace>
  );
}
