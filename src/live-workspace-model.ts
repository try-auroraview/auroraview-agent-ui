export * from "./live-workspace-types.js";
import {
  AGENT_LIVE_WORKSPACE_SCHEMA,
  type AgentLiveComponentNode,
  type AgentLiveSurfaceModel,
  type AgentLiveSurfacePluginDescriptor,
  type AgentLiveWorkspaceApplyResult,
  type AgentLiveWorkspaceCapability,
  type AgentLiveWorkspaceEvent,
  type AgentLiveWorkspaceLayoutState,
  type AgentLiveWorkspaceReceipt,
  type AgentLiveWorkspaceReceiptStatus,
  type AgentLiveWorkspaceSnapshot,
  type AgentLiveWorkspaceState,
} from "./live-workspace-types.js";

import { validCell, validFieldValue, validLiveNode, validLiveSurface } from "./live-workspace-validation.js";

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
    if (!validLiveSurface(surface) || Object.hasOwn(surfaces, surface.id)) {
      throw new TypeError("Invalid or duplicate initial live surface");
    }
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
    lastReadbackRevision: Object.values(surfaces).reduce((max, surface) => Math.max(max, surface.revision), 0),
  };
}

export function validatePluginSurfaceDescriptor(
  descriptor: AgentLiveSurfacePluginDescriptor,
): { ok: boolean; reason?: string } {
  const type = descriptor.pluginType?.trim();
  if (!type || type !== descriptor.pluginType || Object.hasOwn(Object.prototype, type) || !/^[a-z0-9][a-z0-9._-]{1,63}$/i.test(type)) {
    return { ok: false, reason: "invalid-plugin-type" };
  }
  if (!descriptor.displayName?.trim()) {
    return { ok: false, reason: "missing-display-name" };
  }
  if (!descriptor.version?.trim()) {
    return { ok: false, reason: "missing-version" };
  }
  const declared = descriptor.capabilities;
  if (declared !== undefined && (!Array.isArray(declared) || declared.some(key => !Object.hasOwn(DEFAULT_CAPABILITIES, key)))) {
    return { ok: false, reason: "unknown-capability" };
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

  const findSurface = (id: string) => Object.hasOwn(state.surfaces, id) ? state.surfaces[id] : undefined;
  const reject = (status: AgentLiveWorkspaceReceiptStatus, reason: string, revision?: number) =>
    recordReceipt(state, event, makeReceipt(event, status, {
      reason, revision, nodeId: "nodeId" in event ? event.nodeId : undefined,
      surfaceId: event.type === "surface.register" ? event.surface?.id : undefined,
    }));
  if (typeof event.eventId !== "string" || !event.eventId.trim()) return reject("rejected", "missing-event-id");

  switch (event.type) {
    case "surface.register": {
      const surface = event.surface;
      if (typeof surface?.id !== "string" || !surface.id.trim()) {
        return recordReceipt(state, event, makeReceipt(event, "rejected", { reason: "missing-surface-id" }));
      }
      if (!validLiveSurface(surface)) return reject("rejected", "invalid-surface");
      if (event.surfaceId != null && event.surfaceId !== surface.id) return reject("rejected", "surface-id-mismatch");
      const prior = findSurface(surface.id);
      if (prior) {
        if (!state.capabilities["surface.patch"]) return reject("denied", "capability-denied:surface.patch");
        if (prior.sessionId !== surface.sessionId || prior.taskId !== surface.taskId) {
          return reject("conflict", "surface-scope-mismatch", prior.revision);
        }
        if (surface.revision <= prior.revision || !checkRevision(prior, event.baseRevision)) {
          return reject("conflict", "stale-registration", prior.revision);
        }
      }
      const nextReadback = Math.max(state.lastReadbackRevision, surface.revision);
      return recordReceipt(state, event, makeReceipt(event, "applied", { surfaceId: surface.id, revision: surface.revision }), {
        surfaces: { ...state.surfaces, [surface.id]: surface },
        lastReadbackRevision: nextReadback,
      });
    }

    case "surface.patch-node":
    case "surface.set-value":
    case "surface.set-cell": {
      const capability = event.type === "surface.patch-node" ? "surface.patch" : "surface.edit";
      if (!state.capabilities[capability]) return reject("denied", "capability-denied:" + capability);
      const surface = findSurface(event.surfaceId);
      if (!surface) return reject("unsupported", "surface-not-found");
      if (!checkRevision(surface, event.baseRevision)) {
        return reject("conflict", "stale-revision:expected-" + surface.revision, surface.revision);
      }
      const index = surface.nodes.findIndex(node => node.id === event.nodeId);
      const node = surface.nodes[index];
      if (!node) return reject("unsupported", "node-not-found");
      let updated: AgentLiveComponentNode;

      if (event.type === "surface.patch-node") {
        const patch = event.patch;
        if (!patch || typeof patch !== "object" || Array.isArray(patch)) return reject("rejected", "invalid-node");
        if (patch.kind !== undefined && patch.kind !== node.kind) return reject("rejected", "node-kind-immutable");
        if (patch.id !== undefined && patch.id !== node.id) return reject("rejected", "node-id-immutable");
        if (node.kind === "plugin" && "pluginType" in patch && patch.pluginType !== node.pluginType) {
          return reject("rejected", "plugin-type-immutable");
        }
        updated = { ...node, ...patch, id: node.id, kind: node.kind } as AgentLiveComponentNode;
        if (!validLiveNode(updated)) return reject("rejected", "invalid-node");
        if (Object.keys(patch).every(key => Object.is(Reflect.get(node, key), Reflect.get(updated, key)))) {
          return reject("noop", "unchanged", surface.revision);
        }
      } else if (event.type === "surface.set-value") {
        if (node.kind !== "parameter-form") return reject("unsupported", "not-a-parameter-form");
        if (node.disabled || node.submitting) return reject("denied", "form-readonly");
        const field = node.fields.find(field => field.id === event.fieldId);
        if (!field) return reject("unsupported", "field-not-found");
        if (!validFieldValue(field, event.value)) return reject("rejected", "invalid-field-value");
        if (Object.is(node.values[field.id], event.value)) return reject("noop", "unchanged", surface.revision);
        updated = { ...node, values: { ...node.values, [field.id]: event.value } };
      } else {
        if (node.kind !== "data-table") return reject("unsupported", "not-a-data-table");
        const column = node.columns.find(column => column.id === event.columnId);
        if (!column) return reject("unsupported", "column-not-found");
        if (column.id === "id") return reject("rejected", "row-id-immutable");
        if (!validCell(event.value) || (column.editor && typeof event.value !== (column.editor === "text" ? "string" : "number"))) {
          return reject("rejected", "invalid-cell-value");
        }
        const rowIndex = node.rows.findIndex(row => row.id === event.rowId);
        const row = node.rows[rowIndex];
        if (!row) return reject("unsupported", "row-not-found");
        if (Object.is(row[column.id], event.value)) return reject("noop", "unchanged", surface.revision);
        const rows = node.rows.slice();
        rows[rowIndex] = { ...row, [column.id]: event.value };
        updated = { ...node, rows };
      }

      const revision = surface.revision + 1;
      if (!Number.isSafeInteger(revision)) return reject("rejected", "invalid-revision");
      const nodes = surface.nodes.slice();
      nodes[index] = updated;
      const nextSurface: AgentLiveSurfaceModel = { ...surface, revision, nodes, saveState: "idle" };
      return recordReceipt(state, event, makeReceipt(event, "applied", { nodeId: node.id, revision }), {
        surfaces: { ...state.surfaces, [surface.id]: nextSurface },
        lastReadbackRevision: Math.max(state.lastReadbackRevision, revision),
      });
    }

    case "layout.propose":
    case "layout.apply":
    case "layout.restore": {
      const current = state.layout;
      const restoring = event.type === "layout.restore";
      const mode = restoring ? "chat-first" : event.mode ?? "surface-focus";
      const dockSide = restoring ? current.dockSide : event.dockSide ?? current.dockSide;
      if (current.pinned && event.source === "agent") return reject("rejected", "layout-pinned");
      if ((restoring || (mode === "chat-first" && current.mode !== "chat-first")) && !state.capabilities["layout.restore"]) {
        return reject("denied", "capability-denied:layout.restore");
      }
      if (dockSide !== current.dockSide && !state.capabilities["layout.dock"]) {
        return reject("denied", "capability-denied:layout.dock");
      }
      const targetId = event.surfaceId === undefined ? current.promotedSurfaceId : event.surfaceId;
      const surface = mode !== "chat-first" && targetId ? findSurface(targetId) : undefined;
      if (mode !== "chat-first") {
        const promoting = mode !== current.mode || targetId !== current.promotedSurfaceId
          || event.type === "layout.propose" || event.source === "agent";
        if (promoting && !state.capabilities["layout.promote"]) return reject("denied", "capability-denied:layout.promote");
        if (!surface) return reject("unsupported", "surface-not-found");
        if (!checkRevision(surface, event.baseRevision)) return reject("conflict", "stale-layout", surface.revision);
        const active = current.promotedSurfaceId && findSurface(current.promotedSurfaceId);
        if (active && event.source !== "host" && active.sessionId !== surface.sessionId) {
          return reject("denied", "surface-scope-mismatch");
        }
      }
      const compact = event.type === "layout.apply" && event.compactPane;
      const compactPane = compact || (surface ? "surface" : "conversation");
      // In chat-first mode "surface" can also be an existing host preview.
      return recordReceipt(state, event, makeReceipt(event, "applied", {
        surfaceId: surface?.id ?? current.promotedSurfaceId ?? undefined, revision: surface?.revision,
      }), {
        layout: { ...current, mode, dockSide, promotedSurfaceId: surface?.id ?? null, compactPane },
      });
    }

    case "layout.pin":
    case "layout.unpin": {
      if (event.source === "agent") return reject("denied", "user-pin-only");
      const pinned = event.type === "layout.pin";
      if (state.layout.pinned === pinned) {
        return recordReceipt(state, event, makeReceipt(event, "noop"));
      }
      return recordReceipt(state, event, makeReceipt(event, "applied"), {
        layout: { ...state.layout, pinned },
      });
    }

    case "artifact.receipt": {
      const surface = findSurface(event.surfaceId);
      if (!surface) return reject("unsupported", "surface-not-found");
      if (event.source !== "host") return reject("denied", "host-receipt-required");
      if (!checkRevision(surface, event.baseRevision)) return reject("conflict", "stale-receipt", surface.revision);
      if (!state.capabilities["artifact.persist"] && (event.saveState === "saved" || event.saveState === "saving")) {
        return reject("denied", "capability-denied:artifact.persist");
      }
      const ref = event.artifactRef;
      if ((ref?.sessionId && ref.sessionId !== surface.sessionId) || (ref?.taskId && ref.taskId !== surface.taskId)) {
        return reject("conflict", "artifact-scope-mismatch", surface.revision);
      }
      const nextSurface: AgentLiveSurfaceModel = {
        ...surface,
        saveState: event.saveState,
        artifactRef: event.saveState === "saved" && ref ? ref : surface.artifactRef,
      };
      const status: AgentLiveWorkspaceReceiptStatus =
        event.saveState === "denied" ? "denied"
          : event.saveState === "conflict" ? "conflict"
            : event.saveState === "error" ? "rejected" : "applied";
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
    compactPane: state.layout.compactPane,
    capabilities: state.capabilities,
    surfaceIds,
    revisions,
    lastReadbackRevision: state.lastReadbackRevision,
    lastReceipt: state.receipts[state.receipts.length - 1],
  };
}
