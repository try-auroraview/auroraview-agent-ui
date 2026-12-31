export * from "./live-workspace-types.js";
import {
  AGENT_LIVE_WORKSPACE_SCHEMA,
  type AgentLiveComponentNode,
  type AgentLiveFormNode,
  type AgentLiveSurfaceModel,
  type AgentLiveSurfacePluginDescriptor,
  type AgentLiveTableNode,
  type AgentLiveWorkspaceApplyResult,
  type AgentLiveWorkspaceCapability,
  type AgentLiveWorkspaceEvent,
  type AgentLiveWorkspaceLayoutState,
  type AgentLiveWorkspaceReceipt,
  type AgentLiveWorkspaceReceiptStatus,
  type AgentLiveWorkspaceSnapshot,
  type AgentLiveWorkspaceState,
} from "./live-workspace-types.js";

const DEFAULT_CAPABILITIES: Readonly<Record<AgentLiveWorkspaceCapability, boolean>> = {
  "layout.promote": true,
  "layout.dock": true,
  "layout.restore": true,
  "surface.patch": true,
  "surface.edit": true,
  "artifact.persist": true,
  "surface.open-external": false,
};

const MAX_PROCESSED_EVENTS = 256;
const MAX_RECEIPTS = 64;

export function createAgentLiveWorkspaceState(options?: {
  capabilities?: Partial<Record<AgentLiveWorkspaceCapability, boolean>>;
  initialLayout?: Partial<AgentLiveWorkspaceLayoutState>;
  surfaces?: readonly AgentLiveSurfaceModel[];
}): AgentLiveWorkspaceState {
  const surfaces: Record<string, AgentLiveSurfaceModel> = {};
  for (const surface of options?.surfaces ?? []) {
    surfaces[surface.id] = surface;
  }
  return {
    schema: AGENT_LIVE_WORKSPACE_SCHEMA,
    capabilities: { ...DEFAULT_CAPABILITIES, ...options?.capabilities },
    layout: {
      mode: "chat-first",
      promotedSurfaceId: null,
      dockSide: "right",
      pinned: false,
      compactPane: "conversation",
      ...options?.initialLayout,
    },
    surfaces,
    processedEventIds: [],
    receipts: [],
    lastReadbackRevision: 0,
  };
}

export function validatePluginSurfaceDescriptor(
  descriptor: AgentLiveSurfacePluginDescriptor,
): { ok: boolean; reason?: string } {
  const type = descriptor.pluginType?.trim();
  if (!type || !/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(type)) {
    return { ok: false, reason: "invalid-plugin-type" };
  }
  if (!descriptor.displayName?.trim()) {
    return { ok: false, reason: "missing-display-name" };
  }
  if (!descriptor.version?.trim()) {
    return { ok: false, reason: "missing-version" };
  }
  return { ok: true };
}

function makeReceipt(
  event: AgentLiveWorkspaceEvent,
  status: AgentLiveWorkspaceReceiptStatus,
  extra?: { revision?: number; nodeId?: string; reason?: string; surfaceId?: string },
): AgentLiveWorkspaceReceipt {
  return {
    id: `rcpt:${event.eventId}`,
    eventId: event.eventId,
    operation: event.type,
    surfaceId: extra?.surfaceId ?? event.surfaceId ?? undefined,
    nodeId: extra?.nodeId,
    revision: extra?.revision,
    status,
    reason: extra?.reason,
    timestamp: event.timestamp,
  };
}

function recordReceipt(
  state: AgentLiveWorkspaceState,
  event: AgentLiveWorkspaceEvent,
  receipt: AgentLiveWorkspaceReceipt,
  updates?: Partial<Pick<AgentLiveWorkspaceState, "layout" | "surfaces" | "lastReadbackRevision">>,
): AgentLiveWorkspaceApplyResult {
  const dedup = receipt.status === "duplicate"
    ? state.processedEventIds
    : [...state.processedEventIds, event.eventId].slice(-MAX_PROCESSED_EVENTS);
  const receipts = [...state.receipts, receipt].slice(-MAX_RECEIPTS);
  return {
    state: {
      ...state,
      ...updates,
      processedEventIds: dedup,
      receipts,
    },
    receipt,
  };
}

function checkRevision(surface: AgentLiveSurfaceModel, baseRevision: number | undefined): boolean {
  return baseRevision === undefined || baseRevision === surface.revision;
}

/**
 * Pure reducer for host-agnostic Live Workspace state transitions.
 * Enforces event deduplication, optimistic revision conflict checks,
 * explicit capability gates, user pin overrides, and targeted node patching.
 */
export function applyAgentLiveWorkspaceEvent(
  state: AgentLiveWorkspaceState,
  event: AgentLiveWorkspaceEvent,
): AgentLiveWorkspaceApplyResult {
  if (state.processedEventIds.includes(event.eventId)) {
    return recordReceipt(state, event, makeReceipt(event, "duplicate", { reason: "event-already-processed" }));
  }

  switch (event.type) {
    case "surface.register": {
      const surface = event.surface;
      if (!surface.id.trim()) {
        return recordReceipt(state, event, makeReceipt(event, "rejected", { reason: "missing-surface-id" }));
      }
      const nextReadback = Math.max(state.lastReadbackRevision, surface.revision);
      return recordReceipt(state, event, makeReceipt(event, "applied", { surfaceId: surface.id, revision: surface.revision }), {
        surfaces: { ...state.surfaces, [surface.id]: surface },
        lastReadbackRevision: nextReadback,
      });
    }

    case "surface.patch-node": {
      if (!state.capabilities["surface.patch"]) {
        return recordReceipt(state, event, makeReceipt(event, "denied", { reason: "capability-denied:surface.patch" }));
      }
      const surface = state.surfaces[event.surfaceId];
      if (!surface) {
        return recordReceipt(state, event, makeReceipt(event, "unsupported", { reason: "surface-not-found" }));
      }
      if (!checkRevision(surface, event.baseRevision)) {
        return recordReceipt(state, event, makeReceipt(event, "conflict", {
          revision: surface.revision,
          nodeId: event.nodeId,
          reason: `stale-revision:expected-${surface.revision}`,
        }));
      }
      const idx = surface.nodes.findIndex((n) => n.id === event.nodeId);
      if (idx < 0) {
        return recordReceipt(state, event, makeReceipt(event, "unsupported", { nodeId: event.nodeId, reason: "node-not-found" }));
      }
      const existing = surface.nodes[idx];
      if (event.patch.kind && event.patch.kind !== existing.kind) {
        return recordReceipt(state, event, makeReceipt(event, "rejected", { nodeId: event.nodeId, reason: "node-kind-immutable" }));
      }
      const updatedNode = { ...existing, ...event.patch, id: existing.id, kind: existing.kind } as AgentLiveComponentNode;
      const nextNodes = surface.nodes.map((node, i) => (i === idx ? updatedNode : node));
      const nextRevision = surface.revision + 1;
      const nextSurface: AgentLiveSurfaceModel = { ...surface, revision: nextRevision, nodes: nextNodes };
      return recordReceipt(state, event, makeReceipt(event, "applied", { nodeId: event.nodeId, revision: nextRevision }), {
        surfaces: { ...state.surfaces, [surface.id]: nextSurface },
        lastReadbackRevision: Math.max(state.lastReadbackRevision, nextRevision),
      });
    }

    case "surface.set-value": {
      if (!state.capabilities["surface.edit"]) {
        return recordReceipt(state, event, makeReceipt(event, "denied", { reason: "capability-denied:surface.edit" }));
      }
      const surface = state.surfaces[event.surfaceId];
      if (!surface) {
        return recordReceipt(state, event, makeReceipt(event, "unsupported", { reason: "surface-not-found" }));
      }
      if (!checkRevision(surface, event.baseRevision)) {
        return recordReceipt(state, event, makeReceipt(event, "conflict", {
          revision: surface.revision,
          nodeId: event.nodeId,
          reason: `stale-revision:expected-${surface.revision}`,
        }));
      }
      const idx = surface.nodes.findIndex((n) => n.id === event.nodeId);
      const target = idx >= 0 ? surface.nodes[idx] : undefined;
      if (!target || target.kind !== "parameter-form") {
        return recordReceipt(state, event, makeReceipt(event, "unsupported", { nodeId: event.nodeId, reason: "not-a-parameter-form" }));
      }
      const updatedNode: AgentLiveFormNode = {
        ...target,
        values: { ...target.values, [event.fieldId]: event.value },
      };
      const nextNodes = surface.nodes.map((node, i) => (i === idx ? updatedNode : node));
      const nextRevision = surface.revision + 1;
      const nextSurface: AgentLiveSurfaceModel = { ...surface, revision: nextRevision, nodes: nextNodes };
      return recordReceipt(state, event, makeReceipt(event, "applied", { nodeId: event.nodeId, revision: nextRevision }), {
        surfaces: { ...state.surfaces, [surface.id]: nextSurface },
        lastReadbackRevision: Math.max(state.lastReadbackRevision, nextRevision),
      });
    }

    case "surface.set-cell": {
      if (!state.capabilities["surface.edit"]) {
        return recordReceipt(state, event, makeReceipt(event, "denied", { reason: "capability-denied:surface.edit" }));
      }
      const surface = state.surfaces[event.surfaceId];
      if (!surface) {
        return recordReceipt(state, event, makeReceipt(event, "unsupported", { reason: "surface-not-found" }));
      }
      if (!checkRevision(surface, event.baseRevision)) {
        return recordReceipt(state, event, makeReceipt(event, "conflict", {
          revision: surface.revision,
          nodeId: event.nodeId,
          reason: `stale-revision:expected-${surface.revision}`,
        }));
      }
      const idx = surface.nodes.findIndex((n) => n.id === event.nodeId);
      const target = idx >= 0 ? surface.nodes[idx] : undefined;
      if (!target || target.kind !== "data-table") {
        return recordReceipt(state, event, makeReceipt(event, "unsupported", { nodeId: event.nodeId, reason: "not-a-data-table" }));
      }
      const rowIdx = target.rows.findIndex((r) => r.id === event.rowId);
      if (rowIdx < 0) {
        return recordReceipt(state, event, makeReceipt(event, "unsupported", { nodeId: event.nodeId, reason: "row-not-found" }));
      }
      const nextRows = target.rows.map((row, i) => (i === rowIdx ? { ...row, [event.columnId]: event.value } : row));
      const updatedNode: AgentLiveTableNode = { ...target, rows: nextRows };
      const nextNodes = surface.nodes.map((node, i) => (i === idx ? updatedNode : node));
      const nextRevision = surface.revision + 1;
      const nextSurface: AgentLiveSurfaceModel = { ...surface, revision: nextRevision, nodes: nextNodes };
      return recordReceipt(state, event, makeReceipt(event, "applied", { nodeId: event.nodeId, revision: nextRevision }), {
        surfaces: { ...state.surfaces, [surface.id]: nextSurface },
        lastReadbackRevision: Math.max(state.lastReadbackRevision, nextRevision),
      });
    }

    case "layout.propose": {
      if (!state.capabilities["layout.promote"]) {
        return recordReceipt(state, event, makeReceipt(event, "denied", { reason: "capability-denied:layout.promote" }));
      }
      if (state.layout.pinned && event.source === "agent") {
        return recordReceipt(state, event, makeReceipt(event, "rejected", { reason: "layout-pinned" }));
      }
      if (event.dockSide && event.dockSide !== state.layout.dockSide && !state.capabilities["layout.dock"]) {
        return recordReceipt(state, event, makeReceipt(event, "denied", { reason: "capability-denied:layout.dock" }));
      }
      const surface = state.surfaces[event.surfaceId];
      if (!surface) {
        return recordReceipt(state, event, makeReceipt(event, "unsupported", { reason: "surface-not-found" }));
      }
      return recordReceipt(state, event, makeReceipt(event, "applied", { revision: surface.revision }), {
        layout: {
          ...state.layout,
          mode: event.mode ?? "surface-focus",
          promotedSurfaceId: surface.id,
          dockSide: event.dockSide ?? state.layout.dockSide,
          compactPane: "surface",
        },
      });
    }

    case "layout.apply": {
      if (state.layout.pinned && event.source === "agent") {
        return recordReceipt(state, event, makeReceipt(event, "rejected", { reason: "layout-pinned" }));
      }
      const needsPromote = event.mode !== "chat-first";
      if (needsPromote && !state.capabilities["layout.promote"]) {
        return recordReceipt(state, event, makeReceipt(event, "denied", { reason: "capability-denied:layout.promote" }));
      }
      if (event.dockSide && event.dockSide !== state.layout.dockSide && !state.capabilities["layout.dock"]) {
        return recordReceipt(state, event, makeReceipt(event, "denied", { reason: "capability-denied:layout.dock" }));
      }
      const targetId = event.surfaceId === undefined ? state.layout.promotedSurfaceId : event.surfaceId;
      if (needsPromote && (!targetId || !state.surfaces[targetId])) {
        return recordReceipt(state, event, makeReceipt(event, "unsupported", {
          surfaceId: targetId ?? undefined,
          reason: "surface-not-found",
        }));
      }
      return recordReceipt(state, event, makeReceipt(event, "applied", { surfaceId: targetId ?? undefined }), {
        layout: {
          ...state.layout,
          mode: event.mode,
          promotedSurfaceId: needsPromote ? targetId : null,
          dockSide: event.dockSide ?? state.layout.dockSide,
          compactPane: event.compactPane ?? (needsPromote ? "surface" : "conversation"),
        },
      });
    }

    case "layout.pin":
    case "layout.unpin": {
      const pinned = event.type === "layout.pin";
      if (state.layout.pinned === pinned) {
        return recordReceipt(state, event, makeReceipt(event, "noop"));
      }
      return recordReceipt(state, event, makeReceipt(event, "applied"), {
        layout: { ...state.layout, pinned },
      });
    }

    case "layout.restore": {
      if (!state.capabilities["layout.restore"]) {
        return recordReceipt(state, event, makeReceipt(event, "denied", { reason: "capability-denied:layout.restore" }));
      }
      if (state.layout.pinned && event.source === "agent") {
        return recordReceipt(state, event, makeReceipt(event, "rejected", { reason: "layout-pinned" }));
      }
      return recordReceipt(state, event, makeReceipt(event, "applied"), {
        layout: { ...state.layout, mode: "chat-first", promotedSurfaceId: null, compactPane: "conversation" },
      });
    }

    case "artifact.receipt": {
      const surface = state.surfaces[event.surfaceId];
      if (!surface) {
        return recordReceipt(state, event, makeReceipt(event, "unsupported", { reason: "surface-not-found" }));
      }
      const nextSurface: AgentLiveSurfaceModel = {
        ...surface,
        saveState: event.saveState,
        artifactRef: event.artifactRef ?? surface.artifactRef,
      };
      const status: AgentLiveWorkspaceReceiptStatus =
        event.saveState === "denied" ? "denied"
          : event.saveState === "conflict" ? "conflict"
            : "applied";
      return recordReceipt(state, event, makeReceipt(event, status, { revision: surface.revision, reason: event.reason }), {
        surfaces: { ...state.surfaces, [surface.id]: nextSurface },
      });
    }
  }
}

export function inspectAgentLiveWorkspace(state: AgentLiveWorkspaceState): AgentLiveWorkspaceSnapshot {
  const surfaceIds = Object.keys(state.surfaces);
  const revisions: Record<string, number> = {};
  for (const id of surfaceIds) revisions[id] = state.surfaces[id].revision;
  return {
    schema: state.schema,
    mode: state.layout.mode,
    promotedSurfaceId: state.layout.promotedSurfaceId,
    dockSide: state.layout.dockSide,
    pinned: state.layout.pinned,
    surfaceIds,
    revisions,
    lastReadbackRevision: state.lastReadbackRevision,
    lastReceipt: state.receipts[state.receipts.length - 1],
  };
}
