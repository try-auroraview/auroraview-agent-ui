import type { AgentArtifactReviewStatus, AgentArtifactVersion } from "./artifact-surface.js";
import type { AgentChangedFile, AgentParameterField, AgentParameterValue } from "./interactive-cards.js";
import type { AgentGalleryImage } from "./media-gallery.js";

export const AGENT_LIVE_WORKSPACE_SCHEMA = "auroraview.live-workspace/v1" as const;

export type AgentLiveWorkspaceMode = "chat-first" | "surface-focus" | "split";
export type AgentLiveWorkspaceDockSide = "left" | "right";
export type AgentLiveWorkspaceCompactPane = "history" | "conversation" | "surface";

export type AgentLiveWorkspaceCapability =
  | "layout.promote"
  | "layout.dock"
  | "layout.restore"
  | "surface.patch"
  | "surface.edit"
  | "artifact.persist"
  | "surface.open-external";

export type AgentLiveWorkspaceReceiptStatus =
  | "applied"
  | "rejected"
  | "denied"
  | "unsupported"
  | "conflict"
  | "duplicate"
  | "noop";

export type AgentLibrarySaveState =
  | "idle"
  | "saving"
  | "saved"
  | "conflict"
  | "denied"
  | "error";

/**
 * Host-agnostic reference matching CueMesh ArtifactRef/version/digest semantics.
 * Persistence itself always stays owned by the host or CueMesh Library store.
 */
export interface AgentArtifactRef {
  id: string;
  version: string;
  digest?: string;
  source?: string;
  taskId?: string;
  sessionId?: string;
  label?: string;
}

export interface AgentLiveWorkspaceReceipt {
  id: string;
  eventId?: string;
  operation: string;
  surfaceId?: string;
  nodeId?: string;
  revision?: number;
  status: AgentLiveWorkspaceReceiptStatus;
  reason?: string;
  timestamp?: string;
}

export interface AgentLiveWorkspaceLayoutState {
  mode: AgentLiveWorkspaceMode;
  promotedSurfaceId: string | null;
  dockSide: AgentLiveWorkspaceDockSide;
  pinned: boolean;
  compactPane: AgentLiveWorkspaceCompactPane;
}

export type AgentLiveTableCell = string | number | boolean | null;

export interface AgentLiveTableColumn {
  id: string;
  label: string;
  /** Opt in to editing a scalar. Row identity is always immutable. */
  editor?: "text" | "number";
}

export interface AgentLiveTableRow {
  id: string;
  [field: string]: AgentLiveTableCell | undefined;
}

export interface AgentLiveGalleryNode {
  id: string;
  kind: "image-gallery";
  title?: string;
  images: readonly AgentGalleryImage[];
  layout?: "grid" | "filmstrip";
  columns?: 1 | 2 | 3;
}

export interface AgentLiveTableNode {
  id: string;
  kind: "data-table";
  title?: string;
  columns: readonly AgentLiveTableColumn[];
  rows: readonly AgentLiveTableRow[];
  selectedRowId?: string;
  searchable?: boolean;
}

export interface AgentLiveFormNode {
  id: string;
  kind: "parameter-form";
  title?: string;
  description?: string;
  fields: readonly AgentParameterField[];
  values: Readonly<Record<string, AgentParameterValue>>;
  submitting?: boolean;
  disabled?: boolean;
}

export interface AgentLiveArtifactNode {
  id: string;
  kind: "artifact";
  title?: string;
  description?: string;
  html?: string;
  sourceCode?: string;
  sourceLanguage?: string;
  srcUrl?: string;
  allowedOrigins?: readonly string[];
  versions?: readonly AgentArtifactVersion[];
  activeVersionId?: string;
  reviewStatus?: AgentArtifactReviewStatus;
}

export interface AgentLivePluginNode {
  id: string;
  kind: "plugin";
  pluginType: string;
  title?: string;
  props: Readonly<Record<string, unknown>>;
}

/** Host-resolved references. The renderer never opens a path or navigates a URL. */
export interface AgentLiveReferenceNode {
  id: string;
  kind: "references";
  title?: string;
  items: readonly AgentLiveReference[];
}

export interface AgentLiveReference {
  id: string;
  label: string;
  badge?: string;
  app?: string;
}

export interface AgentLiveChangesNode {
  id: string;
  kind: "changed-files";
  title?: string;
  files: readonly AgentChangedFile[];
}

export type AgentLiveComponentNode =
  | AgentLiveGalleryNode
  | AgentLiveTableNode
  | AgentLiveFormNode
  | AgentLiveArtifactNode
  | AgentLiveReferenceNode
  | AgentLiveChangesNode
  | AgentLivePluginNode;

export interface AgentLiveSurfaceModel {
  id: string;
  title: string;
  sessionId: string;
  taskId?: string;
  revision: number;
  artifactRef?: AgentArtifactRef;
  saveState?: AgentLibrarySaveState;
  nodes: readonly AgentLiveComponentNode[];
  metadata?: Readonly<Record<string, AgentLiveTableCell>>;
}

export interface AgentLiveSurfacePluginDescriptor {
  pluginType: string;
  displayName: string;
  version: string;
  capabilities?: readonly AgentLiveWorkspaceCapability[];
}

export type AgentLiveWorkspaceEventSource = "user" | "agent" | "host";

interface BaseLiveWorkspaceEvent {
  eventId: string;
  source: AgentLiveWorkspaceEventSource;
  surfaceId?: string | null;
  baseRevision?: number;
  timestamp?: string;
}

export interface RegisterSurfaceEvent extends BaseLiveWorkspaceEvent {
  type: "surface.register";
  surface: AgentLiveSurfaceModel;
}

export interface PatchNodeEvent extends BaseLiveWorkspaceEvent {
  type: "surface.patch-node";
  surfaceId: string;
  nodeId: string;
  patch: Partial<AgentLiveComponentNode>;
}

export interface SetFormValueEvent extends BaseLiveWorkspaceEvent {
  type: "surface.set-value";
  surfaceId: string;
  nodeId: string;
  fieldId: string;
  value: AgentParameterValue;
}

export interface SetTableCellEvent extends BaseLiveWorkspaceEvent {
  type: "surface.set-cell";
  surfaceId: string;
  nodeId: string;
  rowId: string;
  columnId: string;
  value: AgentLiveTableCell;
}

export interface LayoutProposeEvent extends BaseLiveWorkspaceEvent {
  type: "layout.propose";
  surfaceId: string;
  mode?: Exclude<AgentLiveWorkspaceMode, "chat-first">;
  dockSide?: AgentLiveWorkspaceDockSide;
}

export interface LayoutApplyEvent extends BaseLiveWorkspaceEvent {
  type: "layout.apply";
  mode: AgentLiveWorkspaceMode;
  surfaceId?: string | null;
  dockSide?: AgentLiveWorkspaceDockSide;
  compactPane?: AgentLiveWorkspaceCompactPane;
}

export interface LayoutPinEvent extends BaseLiveWorkspaceEvent {
  type: "layout.pin" | "layout.unpin";
}

export interface LayoutRestoreEvent extends BaseLiveWorkspaceEvent {
  type: "layout.restore";
}

export interface ArtifactReceiptEvent extends BaseLiveWorkspaceEvent {
  type: "artifact.receipt";
  surfaceId: string;
  saveState: AgentLibrarySaveState;
  artifactRef?: AgentArtifactRef;
  reason?: string;
}

export type AgentLiveWorkspaceEvent =
  | RegisterSurfaceEvent
  | PatchNodeEvent
  | SetFormValueEvent
  | SetTableCellEvent
  | LayoutProposeEvent
  | LayoutApplyEvent
  | LayoutPinEvent
  | LayoutRestoreEvent
  | ArtifactReceiptEvent;

export interface AgentLiveWorkspaceState {
  schema: typeof AGENT_LIVE_WORKSPACE_SCHEMA;
  capabilities: Readonly<Record<AgentLiveWorkspaceCapability, boolean>>;
  layout: AgentLiveWorkspaceLayoutState;
  surfaces: Readonly<Record<string, AgentLiveSurfaceModel>>;
  processedEventIds: readonly string[];
  receipts: readonly AgentLiveWorkspaceReceipt[];
  lastReadbackRevision: number;
}

export interface AgentLiveWorkspaceApplyResult {
  state: AgentLiveWorkspaceState;
  receipt: AgentLiveWorkspaceReceipt;
}

export interface AgentLiveWorkspaceSnapshot {
  schema: typeof AGENT_LIVE_WORKSPACE_SCHEMA;
  mode: AgentLiveWorkspaceMode;
  promotedSurfaceId: string | null;
  dockSide: AgentLiveWorkspaceDockSide;
  pinned: boolean;
  compactPane: AgentLiveWorkspaceCompactPane;
  capabilities: AgentLiveWorkspaceState["capabilities"];
  surfaceIds: string[];
  revisions: Record<string, number>;
  lastReadbackRevision: number;
  lastReceipt?: AgentLiveWorkspaceReceipt;
}
