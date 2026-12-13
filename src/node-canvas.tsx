"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/* -------------------------------------------------------------------------- */
/* Public Types                                                               */
/* -------------------------------------------------------------------------- */

export type AgentCanvasNodeKind = "agent" | "dcc" | "tool" | "media" | "data" | "note";

export type AgentCanvasNodeStatus = "idle" | "running" | "completed" | "error";

export type AgentCanvasPortDataType =
  | "scene"
  | "mesh"
  | "texture"
  | "image"
  | "json"
  | "text"
  | "any";

export interface AgentCanvasPort {
  id: string;
  label: string;
  dataType?: AgentCanvasPortDataType;
  color?: string;
}

export interface AgentCanvasNode {
  id: string;
  title: string;
  subtitle?: string;
  kind: AgentCanvasNodeKind;
  x: number;
  y: number;
  width?: number;
  status?: AgentCanvasNodeStatus;
  badge?: string;
  preview?: ReactNode;
  inputs?: readonly AgentCanvasPort[];
  outputs?: readonly AgentCanvasPort[];
}

export interface AgentCanvasEdge {
  id: string;
  fromNodeId: string;
  fromPortId?: string;
  toNodeId: string;
  toPortId?: string;
  label?: string;
  active?: boolean;
  animated?: boolean;
}

export interface AgentNodeCanvasLabels {
  zoomIn: string;
  zoomOut: string;
  fitView: string;
  snapGrid: string;
  runGraph: string;
  addNode: string;
  minimap: string;
  connectHint: string;
  clearPendingPort: string;
}

export interface AgentNodeCanvasProps {
  nodes: readonly AgentCanvasNode[];
  edges: readonly AgentCanvasEdge[];
  selectedNodeId?: string;
  onSelectNode?: (nodeId: string | null) => void;
  onMoveNode?: (nodeId: string, pos: { x: number; y: number }) => void;
  onConnect?: (edge: {
    fromNodeId: string;
    fromPortId?: string;
    toNodeId: string;
    toPortId?: string;
  }) => void;
  onRunGraph?: () => void;
  running?: boolean;
  onAddNode?: () => void;
  snapToGrid?: number;
  showMinimap?: boolean;
  toolbarActions?: ReactNode;
  labels?: Partial<AgentNodeCanvasLabels>;
  ariaLabel?: string;
  className?: string;
}

/* -------------------------------------------------------------------------- */
/* Constants & Geometry Helpers                                               */
/* -------------------------------------------------------------------------- */

const DEFAULT_LABELS: AgentNodeCanvasLabels = {
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  fitView: "Fit",
  snapGrid: "Snap",
  runGraph: "Run",
  addNode: "Add node",
  minimap: "Minimap",
  connectHint: "Select an input port to connect",
  clearPendingPort: "Cancel",
};

const DEFAULT_NODE_WIDTH = 224;
const NODE_HEADER_HEIGHT = 42;
const PORTS_PADDING_TOP = 6;
const PORTS_PADDING_BOTTOM = 6;
const PORT_ROW_HEIGHT = 24;
const PREVIEW_ESTIMATED_HEIGHT = 64;

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.1;

const PORT_TYPE_COLORS: Record<AgentCanvasPortDataType, string> = {
  scene: "var(--av-agent-role-lead, #16b9e6)",
  mesh: "var(--av-agent-role-model, #3b82f6)",
  texture: "var(--av-agent-role-lookdev, #f97316)",
  image: "var(--av-agent-role-code, #ec4899)",
  json: "var(--av-agent-role-param, #f59e0b)",
  text: "var(--av-agent-role-skin, #10b981)",
  any: "var(--av-agent-muted, #b0b0b8)",
};

function clampZoom(value: number): number {
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
  return Math.round(clamped * 100) / 100;
}

function snapCoordinate(value: number, gridSize: number, enabled: boolean): number {
  if (!enabled || !Number.isFinite(gridSize) || gridSize <= 0) {
    return Math.round(value);
  }
  return Math.round(value / gridSize) * gridSize;
}

function resolveNodeWidth(node: AgentCanvasNode): number {
  if (typeof node.width === "number" && Number.isFinite(node.width) && node.width > 0) {
    return Math.max(140, node.width);
  }
  return DEFAULT_NODE_WIDTH;
}

function estimateNodeHeight(node: AgentCanvasNode): number {
  const portRows = Math.max(node.inputs?.length ?? 0, node.outputs?.length ?? 0);
  const portsHeight =
    portRows > 0 ? PORTS_PADDING_TOP + portRows * PORT_ROW_HEIGHT + PORTS_PADDING_BOTTOM : 0;
  const previewHeight = node.preview ? PREVIEW_ESTIMATED_HEIGHT : 0;
  return NODE_HEADER_HEIGHT + portsHeight + previewHeight;
}

function resolvePortAnchor(
  node: AgentCanvasNode,
  direction: "input" | "output",
  portId?: string,
): { x: number; y: number; color?: string } {
  const width = resolveNodeWidth(node);
  const x = direction === "output" ? node.x + width : node.x;
  const ports = direction === "output" ? (node.outputs ?? []) : (node.inputs ?? []);
  if (ports.length === 0) {
    return { x, y: node.y + NODE_HEADER_HEIGHT / 2 };
  }
  let idx = portId ? ports.findIndex((p) => p.id === portId) : 0;
  if (idx < 0) idx = 0;
  const port = ports[idx];
  const y = node.y + NODE_HEADER_HEIGHT + PORTS_PADDING_TOP + idx * PORT_ROW_HEIGHT + PORT_ROW_HEIGHT / 2;
  const color = port?.color ?? (port?.dataType ? PORT_TYPE_COLORS[port.dataType] : undefined);
  return { x, y, color };
}

function computeBezierEdge(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { d: string; midX: number; midY: number } {
  const dx = Math.abs(x2 - x1);
  const cpOffset = Math.max(48, Math.min(180, dx * 0.5));
  const cx1 = x1 + cpOffset;
  const cx2 = x2 - cpOffset;
  const d = `M ${x1} ${y1} C ${cx1} ${y1} ${cx2} ${y2} ${x2} ${y2}`;
  const midX = 0.125 * x1 + 0.375 * cx1 + 0.375 * cx2 + 0.125 * x2;
  const midY = (y1 + y2) / 2;
  return { d, midX, midY };
}

/* -------------------------------------------------------------------------- */
/* Kind Icons (Inline Crisp SVG)                                              */
/* -------------------------------------------------------------------------- */

function NodeKindIcon({ kind }: { kind: AgentCanvasNodeKind }) {
  switch (kind) {
    case "agent":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M8 2.2 9.4 6.1 13.3 7.5 9.4 8.9 8 12.8 6.6 8.9 2.7 7.5 6.6 6.1Z" strokeLinejoin="round" />
        </svg>
      );
    case "dcc":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <path d="M8 2.2 13 5v6l-5 2.8L3 11V5l5-2.8Z" strokeLinejoin="round" />
          <path d="M3 5l5 2.8L13 5M8 7.8v6" strokeLinejoin="round" />
        </svg>
      );
    case "tool":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <path d="M10.2 3.3a3 3 0 0 0-3.7 3.8L3 10.6 5.4 13l3.5-3.5a3 3 0 0 0 3.8-3.7l-1.8 1.8-1.5-1.5 1.8-1.8Z" strokeLinejoin="round" />
        </svg>
      );
    case "media":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <rect x="2.3" y="3.2" width="11.4" height="9.6" rx="1.6" />
          <circle cx="5.8" cy="6.4" r="1" fill="currentColor" stroke="none" />
          <path d="M3.2 11.4 6.4 8.4l2.1 2 2-1.8 2.3 2.8" strokeLinejoin="round" />
        </svg>
      );
    case "data":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <ellipse cx="8" cy="4.3" rx="4.8" ry="1.8" />
          <path d="M3.2 4.3v7.4c0 1 2.15 1.8 4.8 1.8s4.8-.8 4.8-1.8V4.3" />
          <path d="M3.2 8c0 1 2.15 1.8 4.8 1.8s4.8-.8 4.8-1.8" />
        </svg>
      );
    case "note":
      return (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <path d="M3.2 2.8h9.6v7.4l-3 3H3.2V2.8Z" strokeLinejoin="round" />
          <path d="M9.8 13.2v-3h3" strokeLinejoin="round" />
        </svg>
      );
  }
}

/* -------------------------------------------------------------------------- */
/* AgentNodeCanvas                                                            */
/* -------------------------------------------------------------------------- */

interface PendingOutputPort {
  nodeId: string;
  portId: string;
  label: string;
  color?: string;
}

interface ViewportState {
  panX: number;
  panY: number;
  zoom: number;
}

/** Interactive node-graph canvas with pan/zoom, grid snapping, SVG Bezier edges, port linking, and minimap. */
export function AgentNodeCanvas({
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
  onMoveNode,
  onConnect,
  onRunGraph,
  running = false,
  onAddNode,
  snapToGrid = 16,
  showMinimap = true,
  toolbarActions,
  labels: labelOverrides,
  ariaLabel = "Node graph canvas",
  className,
}: AgentNodeCanvasProps) {
  const labels: AgentNodeCanvasLabels = { ...DEFAULT_LABELS, ...labelOverrides };

  const rootRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const [viewport, setViewport] = useState<ViewportState>({ panX: 0, panY: 0, zoom: 1 });
  const [snapEnabled, setSnapEnabled] = useState<boolean>(snapToGrid > 0);
  const [uncontrolledSelectedId, setUncontrolledSelectedId] = useState<string | null>(null);
  const [positionOverrides, setPositionOverrides] = useState<Record<string, { x: number; y: number }>>({});
  const [pendingOutput, setPendingOutput] = useState<PendingOutputPort | null>(null);
  const [pointerStagePos, setPointerStagePos] = useState<{ x: number; y: number } | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);

  const prevPropCoordsRef = useRef<Record<string, { x: number; y: number }>>({});

  // Sync position overrides when parent updates node prop coordinates (controlled mode)
  useEffect(() => {
    const prev = prevPropCoordsRef.current;
    const nextPropCoords: Record<string, { x: number; y: number }> = {};
    const clearedIds: string[] = [];

    for (const node of nodes) {
      nextPropCoords[node.id] = { x: node.x, y: node.y };
      const old = prev[node.id];
      if (old && (old.x !== node.x || old.y !== node.y)) {
        clearedIds.push(node.id);
      }
    }
    prevPropCoordsRef.current = nextPropCoords;

    if (clearedIds.length > 0) {
      setPositionOverrides((curr) => {
        let changed = false;
        const copy = { ...curr };
        for (const id of clearedIds) {
          if (id in copy) {
            delete copy[id];
            changed = true;
          }
        }
        return changed ? copy : curr;
      });
    }
  }, [nodes]);

  const activeSelectedId = selectedNodeId !== undefined ? selectedNodeId : uncontrolledSelectedId;

  function selectNode(nodeId: string | null) {
    if (selectedNodeId === undefined) {
      setUncontrolledSelectedId(nodeId);
    }
    onSelectNode?.(nodeId);
  }

  const resolvedNodes = useMemo<AgentCanvasNode[]>(() => {
    return nodes.map((node) => {
      const override = positionOverrides[node.id];
      if (!override) return node;
      return { ...node, x: override.x, y: override.y };
    });
  }, [nodes, positionOverrides]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, AgentCanvasNode>();
    for (const node of resolvedNodes) {
      map.set(node.id, node);
    }
    return map;
  }, [resolvedNodes]);

  // Connected port lookup for visual indicator
  const connectedPorts = useMemo(() => {
    const inputs = new Set<string>();
    const outputs = new Set<string>();
    for (const edge of edges) {
      const fromNode = nodeMap.get(edge.fromNodeId);
      const toNode = nodeMap.get(edge.toNodeId);
      const fromPortId = edge.fromPortId ?? fromNode?.outputs?.[0]?.id;
      const toPortId = edge.toPortId ?? toNode?.inputs?.[0]?.id;
      if (fromPortId) outputs.add(`${edge.fromNodeId}:${fromPortId}`);
      if (toPortId) inputs.add(`${edge.toNodeId}:${toPortId}`);
    }
    return { inputs, outputs };
  }, [edges, nodeMap]);

  // Cancel pending port on Escape anywhere while active
  useEffect(() => {
    if (!pendingOutput) return;
    function handleWindowKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setPendingOutput(null);
        setPointerStagePos(null);
      }
    }
    window.addEventListener("keydown", handleWindowKeyDown);
    return () => window.removeEventListener("keydown", handleWindowKeyDown);
  }, [pendingOutput]);

  // Track pointer in stage coordinates while linking a port
  useEffect(() => {
    if (!pendingOutput) return;
    function handleWindowPointerMove(event: globalThis.PointerEvent) {
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return;
      const stageX = (event.clientX - rect.left - viewport.panX) / viewport.zoom;
      const stageY = (event.clientY - rect.top - viewport.panY) / viewport.zoom;
      setPointerStagePos({ x: stageX, y: stageY });
    }
    window.addEventListener("pointermove", handleWindowPointerMove);
    return () => window.removeEventListener("pointermove", handleWindowPointerMove);
  }, [pendingOutput, viewport.panX, viewport.panY, viewport.zoom]);

  function commitNodePosition(nodeId: string, nextPos: { x: number; y: number }) {
    setPositionOverrides((prev) => ({ ...prev, [nodeId]: nextPos }));
    onMoveNode?.(nodeId, nextPos);
  }

  /* ------------------------------------------------------------------------ */
  /* Viewport Pan & Zoom Handlers                                             */
  /* ------------------------------------------------------------------------ */

  const panDragRef = useRef<{
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null>(null);

  function handleViewportPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (
      target?.closest(".av-agent-canvas-node") ||
      target?.closest(".av-agent-canvas-toolbar") ||
      target?.closest(".av-agent-canvas-minimap")
    ) {
      return;
    }

    panDragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startPanX: viewport.panX,
      startPanY: viewport.panY,
      moved: false,
    };
    setIsPanning(true);

    const handleMove = (moveEvent: globalThis.PointerEvent) => {
      const drag = panDragRef.current;
      if (!drag) return;
      const dx = moveEvent.clientX - drag.startX;
      const dy = moveEvent.clientY - drag.startY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        drag.moved = true;
      }
      setViewport((prev) => ({
        ...prev,
        panX: Math.round(drag.startPanX + dx),
        panY: Math.round(drag.startPanY + dy),
      }));
    };

    const handleUp = () => {
      const drag = panDragRef.current;
      panDragRef.current = null;
      setIsPanning(false);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);

      if (drag && !drag.moved) {
        selectNode(null);
        setPendingOutput(null);
        setPointerStagePos(null);
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  }

  function handleZoomBy(delta: number) {
    setViewport((prev) => ({
      ...prev,
      zoom: clampZoom(prev.zoom + delta),
    }));
  }

  function handleFitView() {
    if (resolvedNodes.length === 0) {
      setViewport({ panX: 0, panY: 0, zoom: 1 });
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const node of resolvedNodes) {
      const w = resolveNodeWidth(node);
      const h = estimateNodeHeight(node);
      if (node.x < minX) minX = node.x;
      if (node.y < minY) minY = node.y;
      if (node.x + w > maxX) maxX = node.x + w;
      if (node.y + h > maxY) maxY = node.y + h;
    }

    const boxWidth = Math.max(1, maxX - minX);
    const boxHeight = Math.max(1, maxY - minY);
    const el = viewportRef.current;
    const vw = el && el.clientWidth > 0 ? el.clientWidth : 800;
    const vh = el && el.clientHeight > 0 ? el.clientHeight : 520;
    const padding = 48;
    const availW = Math.max(120, vw - padding * 2);
    const availH = Math.max(120, vh - padding * 2);

    const nextZoom = clampZoom(Math.min(availW / boxWidth, availH / boxHeight, 1.25));
    const centerX = minX + boxWidth / 2;
    const centerY = minY + boxHeight / 2;
    const panX = Math.round(vw / 2 - centerX * nextZoom);
    const panY = Math.round(vh / 2 - centerY * nextZoom);

    setViewport({ panX, panY, zoom: nextZoom });
  }

  /* ------------------------------------------------------------------------ */
  /* Node Drag & Keyboard Nudge                                               */
  /* ------------------------------------------------------------------------ */

  function handleNodeHeaderPointerDown(
    event: ReactPointerEvent<HTMLDivElement>,
    node: AgentCanvasNode,
  ) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("button")) return;

    event.stopPropagation();
    selectNode(node.id);

    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startX = node.x;
    const startY = node.y;
    let lastX = startX;
    let lastY = startY;
    const currentZoom = viewport.zoom;
    const gridStep = snapToGrid;
    const useSnap = snapEnabled;

    setDraggingNodeId(node.id);

    const handleMove = (moveEvent: globalThis.PointerEvent) => {
      const dx = (moveEvent.clientX - startClientX) / currentZoom;
      const dy = (moveEvent.clientY - startClientY) / currentZoom;
      const nextX = snapCoordinate(startX + dx, gridStep, useSnap);
      const nextY = snapCoordinate(startY + dy, gridStep, useSnap);
      if (nextX !== lastX || nextY !== lastY) {
        lastX = nextX;
        lastY = nextY;
        commitNodePosition(node.id, { x: nextX, y: nextY });
      }
    };

    const handleUp = () => {
      setDraggingNodeId(null);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  }

  function handleNodeKeyDown(event: ReactKeyboardEvent<HTMLElement>, node: AgentCanvasNode) {
    if (event.key === "Escape" && pendingOutput) {
      event.preventDefault();
      setPendingOutput(null);
      setPointerStagePos(null);
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      if ((event.target as HTMLElement | null) === event.currentTarget) {
        event.preventDefault();
        selectNode(node.id);
      }
      return;
    }

    const baseStep = snapEnabled && snapToGrid > 0 ? snapToGrid : 8;
    const step = event.shiftKey ? baseStep * 4 : baseStep;
    let dx = 0;
    let dy = 0;

    switch (event.key) {
      case "ArrowLeft":
        dx = -step;
        break;
      case "ArrowRight":
        dx = step;
        break;
      case "ArrowUp":
        dy = -step;
        break;
      case "ArrowDown":
        dy = step;
        break;
      default:
        return;
    }

    event.preventDefault();
    event.stopPropagation();
    selectNode(node.id);
    const nextX = snapCoordinate(node.x + dx, snapToGrid, snapEnabled);
    const nextY = snapCoordinate(node.y + dy, snapToGrid, snapEnabled);
    commitNodePosition(node.id, { x: nextX, y: nextY });
  }

  /* ------------------------------------------------------------------------ */
  /* Port Linking                                                             */
  /* ------------------------------------------------------------------------ */

  function handleOutputPortClick(node: AgentCanvasNode, port: AgentCanvasPort) {
    if (pendingOutput && pendingOutput.nodeId === node.id && pendingOutput.portId === port.id) {
      setPendingOutput(null);
      setPointerStagePos(null);
      return;
    }
    const color = port.color ?? (port.dataType ? PORT_TYPE_COLORS[port.dataType] : undefined);
    setPendingOutput({
      nodeId: node.id,
      portId: port.id,
      label: port.label,
      color,
    });
    setPointerStagePos(null);
  }

  function handleInputPortClick(node: AgentCanvasNode, port: AgentCanvasPort) {
    if (!pendingOutput) return;
    if (pendingOutput.nodeId === node.id) return;

    onConnect?.({
      fromNodeId: pendingOutput.nodeId,
      fromPortId: pendingOutput.portId,
      toNodeId: node.id,
      toPortId: port.id,
    });
    setPendingOutput(null);
    setPointerStagePos(null);
  }

  /* ------------------------------------------------------------------------ */
  /* Edge & Minimap Geometry                                                  */
  /* ------------------------------------------------------------------------ */

  const renderedEdges = useMemo(() => {
    return edges
      .map((edge) => {
        const fromNode = nodeMap.get(edge.fromNodeId);
        const toNode = nodeMap.get(edge.toNodeId);
        if (!fromNode || !toNode) return null;
        const start = resolvePortAnchor(fromNode, "output", edge.fromPortId);
        const end = resolvePortAnchor(toNode, "input", edge.toPortId);
        const { d, midX, midY } = computeBezierEdge(start.x, start.y, end.x, end.y);
        return {
          edge,
          d,
          midX,
          midY,
          stroke: edge.active ? "var(--av-agent-link, #7cb4ff)" : (start.color ?? undefined),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [edges, nodeMap]);

  const pendingEdgePreview = useMemo(() => {
    if (!pendingOutput || !pointerStagePos) return null;
    const fromNode = nodeMap.get(pendingOutput.nodeId);
    if (!fromNode) return null;
    const start = resolvePortAnchor(fromNode, "output", pendingOutput.portId);
    const { d } = computeBezierEdge(start.x, start.y, pointerStagePos.x, pointerStagePos.y);
    return { d, color: pendingOutput.color };
  }, [pendingOutput, pointerStagePos, nodeMap]);

  const minimapData = useMemo(() => {
    if (!showMinimap) return null;
    const mapW = 156;
    const mapH = 104;
    const pad = 24;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const node of resolvedNodes) {
      const w = resolveNodeWidth(node);
      const h = estimateNodeHeight(node);
      if (node.x < minX) minX = node.x;
      if (node.y < minY) minY = node.y;
      if (node.x + w > maxX) maxX = node.x + w;
      if (node.y + h > maxY) maxY = node.y + h;
    }

    if (!Number.isFinite(minX)) {
      minX = 0;
      minY = 0;
      maxX = 640;
      maxY = 400;
    }

    const worldMinX = minX - pad;
    const worldMinY = minY - pad;
    const worldW = Math.max(120, maxX - minX + pad * 2);
    const worldH = Math.max(90, maxY - minY + pad * 2);
    const scale = Math.min(mapW / worldW, mapH / worldH);
    const offsetX = (mapW - worldW * scale) / 2;
    const offsetY = (mapH - worldH * scale) / 2;

    const blocks = resolvedNodes.map((node) => {
      const w = resolveNodeWidth(node);
      const h = estimateNodeHeight(node);
      return {
        id: node.id,
        kind: node.kind,
        status: node.status ?? "idle",
        selected: node.id === activeSelectedId,
        x: offsetX + (node.x - worldMinX) * scale,
        y: offsetY + (node.y - worldMinY) * scale,
        width: Math.max(6, w * scale),
        height: Math.max(4, h * scale),
      };
    });

    const el = viewportRef.current;
    const vw = el && el.clientWidth > 0 ? el.clientWidth : 800;
    const vh = el && el.clientHeight > 0 ? el.clientHeight : 520;
    const viewWorldX = -viewport.panX / viewport.zoom;
    const viewWorldY = -viewport.panY / viewport.zoom;
    const viewWorldW = vw / viewport.zoom;
    const viewWorldH = vh / viewport.zoom;

    return {
      mapW,
      mapH,
      worldMinX,
      worldMinY,
      scale,
      offsetX,
      offsetY,
      blocks,
      viewRect: {
        x: offsetX + (viewWorldX - worldMinX) * scale,
        y: offsetY + (viewWorldY - worldMinY) * scale,
        width: Math.max(8, viewWorldW * scale),
        height: Math.max(6, viewWorldH * scale),
      },
    };
  }, [showMinimap, resolvedNodes, activeSelectedId, viewport.panX, viewport.panY, viewport.zoom]);

  /* ------------------------------------------------------------------------ */
  /* Background Grid Styling                                                  */
  /* ------------------------------------------------------------------------ */

  const gridSpacing = (snapToGrid > 0 ? snapToGrid : 16) * viewport.zoom;
  const viewportStyle: CSSProperties = {
    backgroundSize: `${gridSpacing}px ${gridSpacing}px`,
    backgroundPosition: `${viewport.panX}px ${viewport.panY}px`,
  };

  const stageStyle: CSSProperties = {
    transform: `translate3d(${viewport.panX}px, ${viewport.panY}px, 0) scale(${viewport.zoom})`,
  };

  const zoomPercent = `${Math.round(viewport.zoom * 100)}%`;

  return (
    <section
      ref={rootRef}
      className={cx("av-agent-canvas", className)}
      aria-label={ariaLabel}
      data-panning={isPanning ? "true" : "false"}
      data-linking={pendingOutput ? "true" : "false"}
      data-running={running ? "true" : "false"}
    >
      {/* Top Toolbar */}
      <div className="av-agent-canvas-toolbar" role="toolbar" aria-label="Canvas controls">
        <div className="av-agent-canvas-toolbar-group">
          {onAddNode ? (
            <button
              type="button"
              className="av-agent-canvas-btn"
              data-action="add-node"
              onClick={onAddNode}
            >
              {labels.addNode}
            </button>
          ) : null}
          {onRunGraph ? (
            <button
              type="button"
              className="av-agent-canvas-btn av-agent-canvas-btn-primary"
              data-action="run-graph"
              data-running={running ? "true" : "false"}
              aria-busy={running ? "true" : undefined}
              onClick={onRunGraph}
            >
              {labels.runGraph}
            </button>
          ) : null}
          {toolbarActions}
        </div>

        {pendingOutput ? (
          <div className="av-agent-canvas-connect-pill" role="status" aria-live="polite">
            <span
              className="av-agent-canvas-connect-dot"
              style={pendingOutput.color ? { background: pendingOutput.color } : undefined}
              aria-hidden="true"
            />
            <span className="av-agent-canvas-connect-text">
              {labels.connectHint}: <strong>{pendingOutput.label}</strong>
            </span>
            <button
              type="button"
              className="av-agent-canvas-connect-cancel"
              data-action="cancel-connect"
              onClick={() => {
                setPendingOutput(null);
                setPointerStagePos(null);
              }}
            >
              {labels.clearPendingPort}
            </button>
          </div>
        ) : null}

        <div className="av-agent-canvas-toolbar-group">
          <button
            type="button"
            className="av-agent-canvas-btn"
            data-action="snap-grid"
            aria-pressed={snapEnabled}
            onClick={() => setSnapEnabled((prev) => !prev)}
          >
            {labels.snapGrid}
          </button>
          <div className="av-agent-canvas-zoom-group">
            <button
              type="button"
              className="av-agent-canvas-btn av-agent-canvas-btn-icon"
              data-action="zoom-out"
              aria-label={labels.zoomOut}
              onClick={() => handleZoomBy(-ZOOM_STEP)}
            >
              -
            </button>
            <span className="av-agent-canvas-zoom-readout" aria-live="polite">
              {zoomPercent}
            </span>
            <button
              type="button"
              className="av-agent-canvas-btn av-agent-canvas-btn-icon"
              data-action="zoom-in"
              aria-label={labels.zoomIn}
              onClick={() => handleZoomBy(ZOOM_STEP)}
            >
              +
            </button>
          </div>
          <button
            type="button"
            className="av-agent-canvas-btn"
            data-action="fit-view"
            onClick={handleFitView}
          >
            {labels.fitView}
          </button>
        </div>
      </div>

      {/* Interactive Viewport */}
      <div
        ref={viewportRef}
        className="av-agent-canvas-viewport"
        style={viewportStyle}
        onPointerDown={handleViewportPointerDown}
      >
        <div className="av-agent-canvas-stage" style={stageStyle}>
          {/* SVG Cubic Bezier Edges Layer */}
          <svg className="av-agent-canvas-edges" aria-hidden="true">
            {renderedEdges.map(({ edge, d, midX, midY, stroke }) => {
              const isAnimated = Boolean(edge.animated || edge.active);
              return (
                <g
                  key={edge.id}
                  className="av-agent-canvas-edge"
                  data-edge-id={edge.id}
                  data-active={edge.active ? "true" : "false"}
                  data-animated={isAnimated ? "true" : "false"}
                >
                  <path
                    className="av-agent-canvas-edge-path"
                    d={d}
                    style={stroke ? { stroke } : undefined}
                  />
                  {edge.label ? (
                    <g className="av-agent-canvas-edge-label-group" transform={`translate(${midX}, ${midY})`}>
                      <rect
                        className="av-agent-canvas-edge-label-bg"
                        x={-Math.max(20, edge.label.length * 3.5 + 8)}
                        y={-10}
                        width={Math.max(40, edge.label.length * 7 + 16)}
                        height={20}
                        rx={6}
                      />
                      <text className="av-agent-canvas-edge-label" textAnchor="middle" dominantBaseline="central">
                        {edge.label}
                      </text>
                    </g>
                  ) : null}
                </g>
              );
            })}
            {pendingEdgePreview ? (
              <path
                className="av-agent-canvas-edge-preview"
                d={pendingEdgePreview.d}
                style={pendingEdgePreview.color ? { stroke: pendingEdgePreview.color } : undefined}
              />
            ) : null}
          </svg>

          {/* Nodes Layer */}
          <div className="av-agent-canvas-nodes">
            {resolvedNodes.map((node) => {
              const width = resolveNodeWidth(node);
              const status: AgentCanvasNodeStatus = node.status ?? "idle";
              const isSelected = node.id === activeSelectedId;
              const isDragging = node.id === draggingNodeId;
              const inputs = node.inputs ?? [];
              const outputs = node.outputs ?? [];
              const hasPorts = inputs.length > 0 || outputs.length > 0;

              return (
                <article
                  key={node.id}
                  className="av-agent-canvas-node"
                  data-node-id={node.id}
                  data-kind={node.kind}
                  data-status={status}
                  data-selected={isSelected ? "true" : "false"}
                  data-dragging={isDragging ? "true" : "false"}
                  data-x={node.x}
                  data-y={node.y}
                  tabIndex={0}
                  aria-label={`${node.title} (${node.kind}, ${status})`}
                  aria-selected={isSelected}
                  style={{
                    width: `${width}px`,
                    transform: `translate3d(${node.x}px, ${node.y}px, 0)`,
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    selectNode(node.id);
                  }}
                  onFocus={() => selectNode(node.id)}
                  onKeyDown={(event) => handleNodeKeyDown(event, node)}
                >
                  <div
                    className="av-agent-canvas-node-header"
                    onPointerDown={(event) => handleNodeHeaderPointerDown(event, node)}
                  >
                    <span className="av-agent-canvas-node-kind-icon" data-kind={node.kind}>
                      <NodeKindIcon kind={node.kind} />
                    </span>
                    <div className="av-agent-canvas-node-titles">
                      <span className="av-agent-canvas-node-title">{node.title}</span>
                      {node.subtitle ? (
                        <span className="av-agent-canvas-node-subtitle">{node.subtitle}</span>
                      ) : null}
                    </div>
                    <div className="av-agent-canvas-node-meta">
                      {node.badge ? (
                        <span className="av-agent-canvas-node-badge">{node.badge}</span>
                      ) : null}
                      <span
                        className="av-agent-canvas-node-status"
                        data-status={status}
                        title={status}
                        aria-label={`Status: ${status}`}
                      />
                    </div>
                  </div>

                  {hasPorts ? (
                    <div className="av-agent-canvas-node-ports">
                      <div className="av-agent-canvas-port-col" data-direction="input">
                        {inputs.map((port) => {
                          const dataType = port.dataType ?? "any";
                          const portColor = port.color ?? PORT_TYPE_COLORS[dataType];
                          const isConnected = connectedPorts.inputs.has(`${node.id}:${port.id}`);
                          const canReceive = Boolean(pendingOutput && pendingOutput.nodeId !== node.id);
                          return (
                            <button
                              key={port.id}
                              type="button"
                              className="av-agent-canvas-port"
                              data-port-direction="input"
                              data-port-id={port.id}
                              data-node-id={node.id}
                              data-port-type={dataType}
                              data-connected={isConnected ? "true" : "false"}
                              data-link-target={canReceive ? "true" : "false"}
                              aria-label={`Input port ${port.label} (${dataType}) on ${node.title}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                handleInputPortClick(node, port);
                              }}
                            >
                              <span
                                className="av-agent-canvas-port-dot"
                                style={{ color: portColor }}
                                aria-hidden="true"
                              />
                              <span className="av-agent-canvas-port-label">{port.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="av-agent-canvas-port-col" data-direction="output">
                        {outputs.map((port) => {
                          const dataType = port.dataType ?? "any";
                          const portColor = port.color ?? PORT_TYPE_COLORS[dataType];
                          const isConnected = connectedPorts.outputs.has(`${node.id}:${port.id}`);
                          const isPending =
                            pendingOutput?.nodeId === node.id && pendingOutput.portId === port.id;
                          return (
                            <button
                              key={port.id}
                              type="button"
                              className="av-agent-canvas-port"
                              data-port-direction="output"
                              data-port-id={port.id}
                              data-node-id={node.id}
                              data-port-type={dataType}
                              data-connected={isConnected ? "true" : "false"}
                              data-pending={isPending ? "true" : "false"}
                              aria-pressed={isPending}
                              aria-label={`Output port ${port.label} (${dataType}) on ${node.title}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                handleOutputPortClick(node, port);
                              }}
                            >
                              <span className="av-agent-canvas-port-label">{port.label}</span>
                              <span
                                className="av-agent-canvas-port-dot"
                                style={{ color: portColor }}
                                aria-hidden="true"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}

                  {node.preview ? (
                    <div className="av-agent-canvas-node-preview">{node.preview}</div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </div>

        {/* Corner Minimap */}
        {showMinimap && minimapData ? (
          <div
            className="av-agent-canvas-minimap"
            role="region"
            aria-label={labels.minimap}
          >
            <svg
              className="av-agent-canvas-minimap-svg"
              viewBox={`0 0 ${minimapData.mapW} ${minimapData.mapH}`}
              width={minimapData.mapW}
              height={minimapData.mapH}
            >
              {minimapData.blocks.map((block) => (
                <rect
                  key={block.id}
                  className="av-agent-canvas-minimap-node"
                  data-node-id={block.id}
                  data-kind={block.kind}
                  data-status={block.status}
                  data-selected={block.selected ? "true" : "false"}
                  x={block.x}
                  y={block.y}
                  width={block.width}
                  height={block.height}
                  rx={2}
                />
              ))}
              <rect
                className="av-agent-canvas-minimap-viewport"
                x={minimapData.viewRect.x}
                y={minimapData.viewRect.y}
                width={minimapData.viewRect.width}
                height={minimapData.viewRect.height}
                rx={2}
              />
            </svg>
          </div>
        ) : null}
      </div>
    </section>
  );
}
