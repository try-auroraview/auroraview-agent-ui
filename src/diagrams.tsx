"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useOverlayOcclusion } from "./overlay-context.js";

/* -------------------------------------------------------------------------- */
/* Studio-Grade Inline Diagram Parser & Orthogonal SVG Layout Engine          */
/* Supports Mermaid flowchart/graph (TD/TB/LR/RL/BT), sequenceDiagram,        */
/* and stateDiagram-v2 with zero external runtime or unsafe HTML injection.   */
/* -------------------------------------------------------------------------- */

export type AgentDiagramDirection = "TD" | "TB" | "LR" | "RL" | "BT";

export type AgentDiagramNodeShape =
  | "rect"
  | "rounded"
  | "pill"
  | "diamond"
  | "circle"
  | "database";

export interface AgentDiagramNode {
  id: string;
  label: string;
  lines: string[];
  shape: AgentDiagramNodeShape;
  subgraph?: string;
}

export interface AgentDiagramEdge {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
  thick?: boolean;
  arrowEnd: boolean;
}

export interface AgentDiagramSubgraph {
  id: string;
  title: string;
  nodeIds: string[];
}

export interface ParsedFlowchartDiagram {
  kind: "flowchart";
  direction: AgentDiagramDirection;
  nodes: AgentDiagramNode[];
  edges: AgentDiagramEdge[];
  subgraphs: AgentDiagramSubgraph[];
}

export interface ParsedSequenceMessage {
  from: string;
  to: string;
  label: string;
  dashed: boolean;
}

export interface ParsedSequenceDiagram {
  kind: "sequence";
  participants: Array<{ id: string; label: string }>;
  messages: ParsedSequenceMessage[];
}

export type ParsedAgentDiagram = ParsedFlowchartDiagram | ParsedSequenceDiagram;

function unquoteLabel(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function splitNodeLines(rawLabel: string): string[] {
  const normalized = unquoteLabel(rawLabel)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\\n/g, "\n");
  return normalized
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Visual text width estimate accounting for CJK double-width glyphs. */
function estimateTextWidth(text: string, fontSize = 12.5): number {
  let units = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    if (
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff00 && code <= 0xffef) ||
      (code >= 0x3000 && code <= 0x303f)
    ) {
      units += 1.05;
    } else if (ch === " " || ch === "i" || ch === "l" || ch === "I" || ch === "." || ch === ",") {
      units += 0.36;
    } else {
      units += 0.6;
    }
  }
  return units * fontSize;
}

function parseNodeToken(token: string): {
  id: string;
  label?: string;
  shape?: AgentDiagramNodeShape;
} | null {
  const s = token.trim();
  if (!s) return null;

  // Match shapes in order of longest delimiter first
  const patterns: Array<{ re: RegExp; shape: AgentDiagramNodeShape }> = [
    { re: /^([A-Za-z0-9_.-]+)\(\[([\s\S]+?)\]\)$/, shape: "pill" },
    { re: /^([A-Za-z0-9_.-]+)\(\(([\s\S]+?)\)\)$/, shape: "circle" },
    { re: /^([A-Za-z0-9_.-]+)\[\(([\s\S]+?)\)\]$/, shape: "database" },
    { re: /^([A-Za-z0-9_.-]+)\{\{([\s\S]+?)\}\}$/, shape: "diamond" },
    { re: /^([A-Za-z0-9_.-]+)\{([\s\S]+?)\}$/, shape: "diamond" },
    { re: /^([A-Za-z0-9_.-]+)\(([\s\S]+?)\)$/, shape: "rounded" },
    { re: /^([A-Za-z0-9_.-]+)\[([\s\S]+?)\]$/, shape: "rect" },
  ];

  for (const { re, shape } of patterns) {
    const m = s.match(re);
    if (m) {
      return { id: m[1]!, label: m[2]!, shape };
    }
  }

  const bare = s.match(/^([A-Za-z0-9_.-]+)$/);
  if (bare) {
    return { id: bare[1]! };
  }
  return null;
}

function ensureNode(
  nodeMap: Map<string, AgentDiagramNode>,
  parsed: { id: string; label?: string; shape?: AgentDiagramNodeShape },
  subgraphId?: string,
) {
  const existing = nodeMap.get(parsed.id);
  const labelText = parsed.label !== undefined ? unquoteLabel(parsed.label) : undefined;
  if (existing) {
    if (labelText && existing.label === existing.id) {
      existing.label = labelText;
      existing.lines = splitNodeLines(labelText);
    }
    if (parsed.shape && existing.shape === "rounded") {
      existing.shape = parsed.shape;
    }
    if (subgraphId && !existing.subgraph) {
      existing.subgraph = subgraphId;
    }
    return existing;
  }
  const finalLabel = labelText || parsed.id;
  const lines = splitNodeLines(finalLabel);
  const node: AgentDiagramNode = {
    id: parsed.id,
    label: finalLabel,
    lines: lines.length > 0 ? lines : [parsed.id],
    shape: parsed.shape ?? "rounded",
    subgraph: subgraphId,
  };
  nodeMap.set(parsed.id, node);
  return node;
}

/** Parse Mermaid flowchart / graph / stateDiagram-v2 / sequenceDiagram text into structured AST. */
export function parseMermaidDiagram(source: string): ParsedAgentDiagram | null {
  const rawLines = (source || "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("%%"));

  if (rawLines.length === 0) return null;

  const first = rawLines[0]!;

  // 1. Sequence Diagram
  if (/^sequenceDiagram\b/i.test(first)) {
    const participantMap = new Map<string, { id: string; label: string }>();
    const messages: ParsedSequenceMessage[] = [];
    const ensureParticipant = (id: string, label?: string) => {
      const cleanId = id.trim();
      if (!cleanId) return;
      const existing = participantMap.get(cleanId);
      if (existing) {
        if (label) existing.label = unquoteLabel(label);
        return;
      }
      participantMap.set(cleanId, { id: cleanId, label: label ? unquoteLabel(label) : cleanId });
    };

    for (let i = 1; i < rawLines.length; i++) {
      const line = rawLines[i]!;
      const pMatch = line.match(/^(?:participant|actor)\s+([^\s]+)(?:\s+as\s+(.+))?$/i);
      if (pMatch) {
        ensureParticipant(pMatch[1]!, pMatch[2]);
        continue;
      }
      const msgMatch = line.match(/^([^\s:-]+)\s*(-->>|->>|-->|->)\s*([^\s:]+)\s*:\s*(.*)$/);
      if (msgMatch) {
        const [, from, op, to, label] = msgMatch;
        ensureParticipant(from!);
        ensureParticipant(to!);
        messages.push({
          from: from!.trim(),
          to: to!.trim(),
          label: label!.trim(),
          dashed: op!.startsWith("--"),
        });
      }
    }

    if (participantMap.size === 0 || messages.length === 0) return null;
    return {
      kind: "sequence",
      participants: Array.from(participantMap.values()),
      messages,
    };
  }

  // 2. Flowchart / Graph / StateDiagram
  let direction: AgentDiagramDirection = "TD";
  let isStateDiagram = false;

  const flowHeader = first.match(/^(?:flowchart|graph)\s+(TD|TB|LR|RL|BT)\b/i);
  const stateHeader = /^stateDiagram(?:-v2)?\b/i.test(first);
  if (flowHeader) {
    direction = flowHeader[1]!.toUpperCase() as AgentDiagramDirection;
  } else if (stateHeader) {
    isStateDiagram = true;
    direction = "TD";
  } else {
    return null;
  }

  const nodeMap = new Map<string, AgentDiagramNode>();
  const edges: AgentDiagramEdge[] = [];
  const subgraphs: AgentDiagramSubgraph[] = [];
  const subgraphStack: AgentDiagramSubgraph[] = [];

  // Split lines that combine multiple statements via `;`
  const statements: string[] = [];
  for (let i = 1; i < rawLines.length; i++) {
    const line = rawLines[i]!;
    // Don't split inside quotes or brackets blindly — only split simple `;` outside quotes
    if (line.includes(";") && !line.includes('"')) {
      for (const part of line.split(";")) {
        if (part.trim()) statements.push(part.trim());
      }
    } else {
      statements.push(line);
    }
  }

  const EDGE_RE =
    /^(.+?)\s+(-->|==>|-\.->|---|--[^>]+-->|-.+->)\s*(?:\|([^|]+)\|\s*)?(.+)$/;

  for (const stmt of statements) {
    if (
      /^(?:classDef|class|style|linkStyle|click)\s+/i.test(stmt) ||
      /^direction\s+(TD|TB|LR|RL|BT)/i.test(stmt)
    ) {
      const dirOverride = stmt.match(/^direction\s+(TD|TB|LR|RL|BT)/i);
      if (dirOverride && subgraphStack.length === 0) {
        direction = dirOverride[1]!.toUpperCase() as AgentDiagramDirection;
      }
      continue;
    }

    const subMatch = stmt.match(/^subgraph\s+([^\s\[]+)(?:\s*\[([^\]]+)\])?(?:\s+(.+))?$/i);
    if (subMatch) {
      const subId = subMatch[1]!.replace(/^["']|["']$/g, "");
      const subTitle = unquoteLabel(subMatch[2] || subMatch[3] || subId);
      const sg: AgentDiagramSubgraph = { id: subId, title: subTitle, nodeIds: [] };
      subgraphs.push(sg);
      subgraphStack.push(sg);
      continue;
    }

    if (/^end$/i.test(stmt)) {
      subgraphStack.pop();
      continue;
    }

    const currentSub = subgraphStack[subgraphStack.length - 1];

    // State diagram syntax: `StateA --> StateB : label` or `state "Label" as S1`
    if (isStateDiagram) {
      const stateAlias = stmt.match(/^state\s+"([^"]+)"\s+as\s+([A-Za-z0-9_.-]+)/i);
      if (stateAlias) {
        ensureNode(nodeMap, { id: stateAlias[2]!, label: stateAlias[1]!, shape: "rounded" }, currentSub?.id);
        continue;
      }
      const stEdge = stmt.match(/^(\[\*\]|[A-Za-z0-9_.-]+)\s*-->\s*(\[\*\]|[A-Za-z0-9_.-]+)(?:\s*:\s*(.+))?$/);
      if (stEdge) {
        const fromId = stEdge[1] === "[*]" ? "__start__" : stEdge[1]!;
        const toId = stEdge[2] === "[*]" ? "__end__" : stEdge[2]!;
        ensureNode(
          nodeMap,
          { id: fromId, label: fromId === "__start__" ? "●" : fromId, shape: fromId === "__start__" ? "circle" : "rounded" },
          currentSub?.id,
        );
        ensureNode(
          nodeMap,
          { id: toId, label: toId === "__end__" ? "◎" : toId, shape: toId === "__end__" ? "circle" : "rounded" },
          currentSub?.id,
        );
        edges.push({ from: fromId, to: toId, label: stEdge[3]?.trim(), arrowEnd: true });
        continue;
      }
    }

    // Handle chained edges or single edge (also supports `A & B --> C`)
    const edgeMatch = stmt.match(EDGE_RE);
    if (edgeMatch) {
      let leftRaw = edgeMatch[1]!.trim();
      const op = edgeMatch[2]!.trim();
      let edgeLabel = edgeMatch[3]?.trim();
      const rightRaw = edgeMatch[4]!.trim();

      // Extract inline `-- text -->` label
      if (!edgeLabel) {
        const inlineLabel = op.match(/^--+\s+(.+?)\s+--+>$/) || op.match(/^-\.\s*(.+?)\s*\.->$/);
        if (inlineLabel) edgeLabel = inlineLabel[1]!.trim();
      }

      const dashed = op.includes(".");
      const thick = op.startsWith("==");
      const arrowEnd = op.endsWith(">");

      const leftParts = leftRaw.split(/\s*&\s*/);
      // Handle right-side chaining: `A --> B --> C`
      const rightParts = rightRaw.split(/\s*&\s*/);

      const leftNodes: AgentDiagramNode[] = [];
      for (const lp of leftParts) {
        const parsed = parseNodeToken(lp);
        if (parsed) {
          const n = ensureNode(nodeMap, parsed, currentSub?.id);
          if (currentSub && !currentSub.nodeIds.includes(n.id)) currentSub.nodeIds.push(n.id);
          leftNodes.push(n);
        }
      }

      const rightNodes: AgentDiagramNode[] = [];
      for (const rp of rightParts) {
        // Check if right part itself contains another arrow (chained `B --> C`)
        const nested = rp.match(EDGE_RE);
        if (nested) {
          const midParsed = parseNodeToken(nested[1]!.trim());
          const endParsed = parseNodeToken(nested[4]!.trim());
          if (midParsed && endParsed) {
            const midNode = ensureNode(nodeMap, midParsed, currentSub?.id);
            const endNode = ensureNode(nodeMap, endParsed, currentSub?.id);
            rightNodes.push(midNode);
            edges.push({
              from: midNode.id,
              to: endNode.id,
              label: nested[3]?.trim(),
              dashed: nested[2]!.includes("."),
              thick: nested[2]!.startsWith("=="),
              arrowEnd: nested[2]!.endsWith(">"),
            });
          }
          continue;
        }
        const parsed = parseNodeToken(rp);
        if (parsed) {
          const n = ensureNode(nodeMap, parsed, currentSub?.id);
          if (currentSub && !currentSub.nodeIds.includes(n.id)) currentSub.nodeIds.push(n.id);
          rightNodes.push(n);
        }
      }

      for (const ln of leftNodes) {
        for (const rn of rightNodes) {
          edges.push({ from: ln.id, to: rn.id, label: edgeLabel, dashed, thick, arrowEnd });
        }
      }
      continue;
    }

    // Standalone node declaration
    const solo = parseNodeToken(stmt);
    if (solo) {
      const n = ensureNode(nodeMap, solo, currentSub?.id);
      if (currentSub && !currentSub.nodeIds.includes(n.id)) currentSub.nodeIds.push(n.id);
    }
  }

  if (nodeMap.size === 0) return null;
  return {
    kind: "flowchart",
    direction,
    nodes: Array.from(nodeMap.values()),
    edges,
    subgraphs,
  };
}

/* -------------------------------------------------------------------------- */
/* Deterministic Layered Sugiyama-Lite Orthogonal Layout                      */
/* -------------------------------------------------------------------------- */

export interface PositionedDiagramNode extends AgentDiagramNode {
  x: number;
  y: number;
  width: number;
  height: number;
  layer: number;
}

export interface PositionedDiagramEdge extends AgentDiagramEdge {
  path: string;
  labelX?: number;
  labelY?: number;
}

export interface FlowchartLayoutResult {
  width: number;
  height: number;
  nodes: PositionedDiagramNode[];
  edges: PositionedDiagramEdge[];
  subgraphs: Array<{ id: string; title: string; x: number; y: number; width: number; height: number }>;
}

/** Build a smooth rounded-corner orthogonal SVG path connecting two ports. */
function buildOrthogonalPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  horizontal: boolean,
  laneOffset = 0,
): { path: string; midX: number; midY: number } {
  const r = 8;
  if (horizontal) {
    if (Math.abs(y1 - y2) < 1.5) {
      return { path: `M ${x1} ${y1} L ${x2} ${y2}`, midX: (x1 + x2) / 2, midY: y1 - 8 };
    }
    const dirX = x2 >= x1 ? 1 : -1;
    const dirY = y2 >= y1 ? 1 : -1;
    const midX = (x1 + x2) / 2 + laneOffset;
    const cr = Math.min(r, Math.abs(midX - x1) / 2, Math.abs(x2 - midX) / 2, Math.abs(y2 - y1) / 2);
    const path = [
      `M ${x1} ${y1}`,
      `L ${midX - dirX * cr} ${y1}`,
      `Q ${midX} ${y1} ${midX} ${y1 + dirY * cr}`,
      `L ${midX} ${y2 - dirY * cr}`,
      `Q ${midX} ${y2} ${midX + dirX * cr} ${y2}`,
      `L ${x2} ${y2}`,
    ].join(" ");
    return { path, midX, midY: (y1 + y2) / 2 };
  }

  // Vertical layout (TD / BT)
  if (Math.abs(x1 - x2) < 1.5) {
    return { path: `M ${x1} ${y1} L ${x2} ${y2}`, midX: x1 + 8, midY: (y1 + y2) / 2 };
  }
  const dirX = x2 >= x1 ? 1 : -1;
  const dirY = y2 >= y1 ? 1 : -1;
  const midY = (y1 + y2) / 2 + laneOffset;
  const cr = Math.min(r, Math.abs(midY - y1) / 2, Math.abs(y2 - midY) / 2, Math.abs(x2 - x1) / 2);
  const path = [
    `M ${x1} ${y1}`,
    `L ${x1} ${midY - dirY * cr}`,
    `Q ${x1} ${midY} ${x1 + dirX * cr} ${midY}`,
    `L ${x2 - dirX * cr} ${midY}`,
    `Q ${x2} ${midY} ${x2} ${midY + dirY * cr}`,
    `L ${x2} ${y2}`,
  ].join(" ");
  return { path, midX: (x1 + x2) / 2, midY: midY - 6 };
}

export function layoutFlowchartDiagram(diagram: ParsedFlowchartDiagram): FlowchartLayoutResult {
  const isHorizontal = diagram.direction === "LR" || diagram.direction === "RL";
  const isReversed = diagram.direction === "RL" || diagram.direction === "BT";

  // 1. Measure each node cleanly
  const dims = new Map<string, { w: number; h: number }>();
  for (const n of diagram.nodes) {
    const maxLineW = Math.max(...n.lines.map((l) => estimateTextWidth(l, 12.5)), 40);
    const isTinyCircle = n.shape === "circle" && n.label.length <= 2;
    const w = isTinyCircle ? 32 : Math.max(122, Math.min(248, Math.ceil(maxLineW + 38)));
    const h = isTinyCircle ? 32 : Math.max(48, Math.ceil(n.lines.length * 19 + 24));
    dims.set(n.id, { w, h });
  }

  // 2. Longest-path topological layering (cycle-safe)
  const inEdges = new Map<string, string[]>();
  const outEdges = new Map<string, string[]>();
  for (const n of diagram.nodes) {
    inEdges.set(n.id, []);
    outEdges.set(n.id, []);
  }
  for (const e of diagram.edges) {
    if (e.from !== e.to) {
      outEdges.get(e.from)?.push(e.to);
      inEdges.get(e.to)?.push(e.from);
    }
  }

  const layerOf = new Map<string, number>();
  for (const n of diagram.nodes) layerOf.set(n.id, 0);

  // Relax edges up to |V| times (breaks cycles cleanly via cap)
  const maxIter = Math.min(diagram.nodes.length, 32);
  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;
    for (const e of diagram.edges) {
      if (e.from === e.to) continue;
      const lf = layerOf.get(e.from) ?? 0;
      const lt = layerOf.get(e.to) ?? 0;
      if (lt < lf + 1 && lf + 1 < maxIter) {
        layerOf.set(e.to, lf + 1);
        changed = true;
      }
    }
    if (!changed) break;
  }

  // Group into layers
  const maxLayer = Math.max(0, ...Array.from(layerOf.values()));
  const layers: AgentDiagramNode[][] = Array.from({ length: maxLayer + 1 }, () => []);
  for (const n of diagram.nodes) {
    const rawL = layerOf.get(n.id) ?? 0;
    const finalL = isReversed ? maxLayer - rawL : rawL;
    layers[finalL]!.push(n);
  }

  // Barycenter sort within layers (2 passes to reduce edge crossings)
  const orderIndex = new Map<string, number>();
  layers.forEach((col) => col.forEach((n, idx) => orderIndex.set(n.id, idx)));
  for (let pass = 0; pass < 2; pass++) {
    for (let l = 1; l < layers.length; l++) {
      const col = layers[l]!;
      col.sort((a, b) => {
        const parentsA = inEdges.get(a.id) ?? [];
        const parentsB = inEdges.get(b.id) ?? [];
        const avgA =
          parentsA.length > 0
            ? parentsA.reduce((s, p) => s + (orderIndex.get(p) ?? 0), 0) / parentsA.length
            : orderIndex.get(a.id) ?? 0;
        const avgB =
          parentsB.length > 0
            ? parentsB.reduce((s, p) => s + (orderIndex.get(p) ?? 0), 0) / parentsB.length
            : orderIndex.get(b.id) ?? 0;
        return avgA - avgB;
      });
      col.forEach((n, idx) => orderIndex.set(n.id, idx));
    }
  }

  // 3. Assign coordinates
  const padX = 28;
  const padY = 26;
  const majorGap = isHorizontal ? 86 : 58;
  const minorGap = isHorizontal ? 26 : 28;

  const layerPrimarySizes = layers.map((col) =>
    Math.max(...col.map((n) => (isHorizontal ? dims.get(n.id)!.w : dims.get(n.id)!.h)), 48),
  );
  const layerMinorTotals = layers.map((col) =>
    col.reduce((acc, n, i) => {
      const sz = isHorizontal ? dims.get(n.id)!.h : dims.get(n.id)!.w;
      return acc + sz + (i > 0 ? minorGap : 0);
    }, 0),
  );
  const maxMinorSpan = Math.max(...layerMinorTotals, 120);

  const posMap = new Map<string, PositionedDiagramNode>();
  let majorCursor = isHorizontal ? padX : padY;

  for (let l = 0; l < layers.length; l++) {
    const col = layers[l]!;
    const primarySz = layerPrimarySizes[l]!;
    const minorTotal = layerMinorTotals[l]!;
    let minorCursor = (isHorizontal ? padY : padX) + Math.round((maxMinorSpan - minorTotal) / 2);

    for (const n of col) {
      const { w, h } = dims.get(n.id)!;
      const x = isHorizontal ? majorCursor + Math.round((primarySz - w) / 2) : minorCursor;
      const y = isHorizontal ? minorCursor : majorCursor + Math.round((primarySz - h) / 2);
      posMap.set(n.id, { ...n, x, y, width: w, height: h, layer: l });
      minorCursor += (isHorizontal ? h : w) + minorGap;
    }

    majorCursor += primarySz + majorGap;
  }

  const positionedNodes = Array.from(posMap.values());

  // 4. Route orthogonal rounded-elbow edges with fan-out/fan-in port spreading
  const outCount = new Map<string, number>();
  const inCount = new Map<string, number>();
  for (const e of diagram.edges) {
    outCount.set(e.from, (outCount.get(e.from) ?? 0) + 1);
    inCount.set(e.to, (inCount.get(e.to) ?? 0) + 1);
  }
  const outIdx = new Map<string, number>();
  const inIdx = new Map<string, number>();

  const positionedEdges: PositionedDiagramEdge[] = [];
  for (const e of diagram.edges) {
    const src = posMap.get(e.from);
    const dst = posMap.get(e.to);
    if (!src || !dst) continue;

    const oi = outIdx.get(e.from) ?? 0;
    const oc = outCount.get(e.from) ?? 1;
    outIdx.set(e.from, oi + 1);

    const ii = inIdx.get(e.to) ?? 0;
    const ic = inCount.get(e.to) ?? 1;
    inIdx.set(e.to, ii + 1);

    const outFrac = oc === 1 ? 0.5 : 0.25 + (oi / (oc - 1)) * 0.5;
    const inFrac = ic === 1 ? 0.5 : 0.25 + (ii / (ic - 1)) * 0.5;

    let x1: number;
    let y1: number;
    let x2: number;
    let y2: number;
    const laneOffset = (oi - (oc - 1) / 2) * 8;

    if (isHorizontal) {
      const forward = dst.x >= src.x;
      x1 = forward ? src.x + src.width : src.x;
      y1 = src.y + src.height * outFrac;
      x2 = forward ? dst.x : dst.x + dst.width;
      y2 = dst.y + dst.height * inFrac;
    } else {
      const forward = dst.y >= src.y;
      x1 = src.x + src.width * outFrac;
      y1 = forward ? src.y + src.height : src.y;
      x2 = dst.x + dst.width * inFrac;
      y2 = forward ? dst.y : dst.y + dst.height;
    }

    const { path, midX, midY } = buildOrthogonalPath(x1, y1, x2, y2, isHorizontal, laneOffset);
    positionedEdges.push({
      ...e,
      path,
      labelX: e.label ? midX : undefined,
      labelY: e.label ? midY : undefined,
    });
  }

  // 5. Subgraph bounding boxes
  const subBoxes = diagram.subgraphs
    .map((sg) => {
      const members = sg.nodeIds
        .map((id) => posMap.get(id))
        .filter((n): n is PositionedDiagramNode => Boolean(n));
      if (members.length === 0) return null;
      const minX = Math.min(...members.map((m) => m.x)) - 14;
      const minY = Math.min(...members.map((m) => m.y)) - 28;
      const maxX = Math.max(...members.map((m) => m.x + m.width)) + 14;
      const maxY = Math.max(...members.map((m) => m.y + m.height)) + 14;
      return { id: sg.id, title: sg.title, x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    })
    .filter((b): b is NonNullable<typeof b> => Boolean(b));

  const totalWidth = Math.max(
    320,
    Math.ceil(
      Math.max(...positionedNodes.map((n) => n.x + n.width), ...subBoxes.map((b) => b.x + b.width)) +
        padX,
    ),
  );
  const totalHeight = Math.max(
    140,
    Math.ceil(
      Math.max(...positionedNodes.map((n) => n.y + n.height), ...subBoxes.map((b) => b.y + b.height)) +
        padY,
    ),
  );

  return { width: totalWidth, height: totalHeight, nodes: positionedNodes, edges: positionedEdges, subgraphs: subBoxes };
}

/* -------------------------------------------------------------------------- */
/* SVG Renderers                                                              */
/* -------------------------------------------------------------------------- */

function renderFlowchartSvg(
  layout: FlowchartLayoutResult,
  markerId: string,
  zoom: number,
): ReactNode {
  return (
    <svg
      className="av-diagram-svg"
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      width={Math.round(layout.width * zoom)}
      height={Math.round(layout.height * zoom)}
      role="img"
      aria-label="Flowchart diagram"
    >
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6.5"
          markerHeight="6.5"
          orient="auto-start-reverse"
        >
          <path d="M 1 1.5 L 8.5 5 L 1 8.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
      </defs>

      {/* Subgraphs */}
      {layout.subgraphs.map((sg) => (
        <g key={sg.id} className="av-diagram-subgraph">
          <rect x={sg.x} y={sg.y} width={sg.width} height={sg.height} rx={12} />
          <text x={sg.x + 12} y={sg.y + 18} className="av-diagram-subgraph-title">
            {sg.title}
          </text>
        </g>
      ))}

      {/* Orthogonal Rounded-Elbow Connectors */}
      {layout.edges.map((edge, idx) => (
        <g key={`${edge.from}-${edge.to}-${idx}`} className="av-diagram-edge">
          <path
            d={edge.path}
            fill="none"
            strokeWidth={edge.thick ? 2.1 : 1.35}
            strokeDasharray={edge.dashed ? "5 4" : undefined}
            markerEnd={edge.arrowEnd ? `url(#${markerId})` : undefined}
          />
          {edge.label && edge.labelX !== undefined && edge.labelY !== undefined && (
            <g transform={`translate(${edge.labelX}, ${edge.labelY})`}>
              <rect
                x={-Math.max(24, estimateTextWidth(edge.label, 11) / 2 + 7)}
                y={-10}
                width={Math.max(48, estimateTextWidth(edge.label, 11) + 14)}
                height={19}
                rx={6}
                className="av-diagram-edge-pill"
              />
              <text textAnchor="middle" dominantBaseline="central" className="av-diagram-edge-label">
                {edge.label}
              </text>
            </g>
          )}
        </g>
      ))}

      {/* Rounded Studio Node Cards */}
      {layout.nodes.map((node) => {
        const cx = node.x + node.width / 2;
        const cy = node.y + node.height / 2;
        const rx =
          node.shape === "pill"
            ? node.height / 2
            : node.shape === "circle"
              ? node.width / 2
              : node.shape === "rect"
                ? 8
                : 12;
        return (
          <g key={node.id} className="av-diagram-node" data-shape={node.shape} data-node-id={node.id}>
            {node.shape === "diamond" ? (
              <polygon
                points={`${cx},${node.y - 4} ${node.x + node.width + 6},${cy} ${cx},${node.y + node.height + 4} ${node.x - 6},${cy}`}
              />
            ) : (
              <rect x={node.x} y={node.y} width={node.width} height={node.height} rx={rx} />
            )}
            <text
              x={cx}
              y={cy - ((node.lines.length - 1) * 18) / 2}
              textAnchor="middle"
              dominantBaseline="central"
              className="av-diagram-node-text"
            >
              {node.lines.map((line, lineIdx) => (
                <tspan key={lineIdx} x={cx} dy={lineIdx === 0 ? 0 : 18}>
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function renderSequenceSvg(
  diagram: ParsedSequenceDiagram,
  markerId: string,
  zoom: number,
): ReactNode {
  const colWidth = 176;
  const padX = 28;
  const topY = 20;
  const headH = 38;
  const rowGap = 44;
  const width = Math.max(360, padX * 2 + diagram.participants.length * colWidth);
  const height = topY + headH + 26 + diagram.messages.length * rowGap + 24;
  const xById = new Map<string, number>();
  diagram.participants.forEach((p, idx) => {
    xById.set(p.id, padX + idx * colWidth + colWidth / 2);
  });

  return (
    <svg
      className="av-diagram-svg"
      viewBox={`0 0 ${width} ${height}`}
      width={Math.round(width * zoom)}
      height={Math.round(height * zoom)}
      role="img"
      aria-label="Sequence diagram"
    >
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 10 10"
          refX="8.5"
          refY="5"
          markerWidth="6.5"
          markerHeight="6.5"
          orient="auto-start-reverse"
        >
          <path d="M 1 1.5 L 8.5 5 L 1 8.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
      </defs>

      {/* Lifelines & Participant Headers */}
      {diagram.participants.map((p) => {
        const cx = xById.get(p.id)!;
        const bw = Math.max(106, Math.min(156, estimateTextWidth(p.label, 12.5) + 32));
        return (
          <g key={p.id}>
            <line
              x1={cx}
              y1={topY + headH}
              x2={cx}
              y2={height - 16}
              className="av-diagram-lifeline"
              strokeDasharray="4 4"
            />
            <g className="av-diagram-node">
              <rect x={cx - bw / 2} y={topY} width={bw} height={headH} rx={10} />
              <text x={cx} y={topY + headH / 2} textAnchor="middle" dominantBaseline="central" className="av-diagram-node-text">
                {p.label}
              </text>
            </g>
          </g>
        );
      })}

      {/* Messages */}
      {diagram.messages.map((m, idx) => {
        const x1 = xById.get(m.from) ?? padX;
        const x2 = xById.get(m.to) ?? padX;
        const y = topY + headH + 34 + idx * rowGap;
        const midX = (x1 + x2) / 2;
        return (
          <g key={idx} className="av-diagram-edge">
            <line
              x1={x1}
              y1={y}
              x2={x2}
              y2={y}
              strokeWidth={1.4}
              strokeDasharray={m.dashed ? "5 4" : undefined}
              markerEnd={`url(#${markerId})`}
            />
            {m.label && (
              <text x={midX} y={y - 9} textAnchor="middle" className="av-diagram-edge-label">
                {m.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Public Component: AgentDiagramBlock                                        */
/* -------------------------------------------------------------------------- */

export interface AgentDiagramBlockProps {
  code: string;
  language?: string;
  title?: string;
  streaming?: boolean;
  onCopySource?: (code: string) => void;
  className?: string;
}

export function AgentDiagramBlock({
  code,
  language = "mermaid",
  title,
  streaming = false,
  onCopySource,
  className,
}: AgentDiagramBlockProps) {
  const [viewMode, setViewMode] = useState<"diagram" | "code">("diagram");
  const [zoom, setZoom] = useState(1);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useOverlayOcclusion(lightboxOpen);

  const parsed = useMemo(() => parseMermaidDiagram(code), [code]);
  const flowchartLayout = useMemo(
    () => (parsed?.kind === "flowchart" ? layoutFlowchartDiagram(parsed) : null),
    [parsed],
  );

  const markerId = useMemo(
    () => `av-diag-arrow-${Math.abs(code.split("").reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7))}`,
    [code],
  );

  const handleCopy = () => {
    if (onCopySource) {
      onCopySource(code);
    } else if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(code).catch(() => undefined);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const canRenderDiagram = Boolean(parsed) && viewMode === "diagram";
  const diagramSvg =
    parsed?.kind === "flowchart" && flowchartLayout
      ? renderFlowchartSvg(flowchartLayout, markerId, zoom)
      : parsed?.kind === "sequence"
        ? renderSequenceSvg(parsed, markerId, zoom)
        : null;

  return (
    <div
      data-testid="agent-diagram-block"
      data-diagram-kind={parsed?.kind ?? "fallback"}
      data-view-mode={canRenderDiagram ? "diagram" : "code"}
      className={`av-diagram-card${className ? ` ${className}` : ""}`}
    >
      <div className="av-diagram-toolbar">
        <span className="av-diagram-title">
          {title || (parsed?.kind === "sequence" ? "Sequence" : parsed?.kind === "flowchart" ? "Flowchart" : language)}
        </span>
        <div className="av-diagram-actions">
          {parsed && canRenderDiagram && (
            <>
              <button
                type="button"
                className="av-diagram-btn"
                onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                title="Zoom out"
                aria-label="Zoom out"
              >
                −
              </button>
              <button
                type="button"
                className="av-diagram-btn"
                onClick={() => setZoom(1)}
                title="Reset zoom"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                className="av-diagram-btn"
                onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
                title="Zoom in"
                aria-label="Zoom in"
              >
                +
              </button>
              <button
                type="button"
                data-testid="agent-diagram-expand"
                className="av-diagram-btn"
                onClick={() => setLightboxOpen(true)}
                title="Expand diagram"
                aria-label="Expand diagram"
              >
                ⤢
              </button>
            </>
          )}
          {parsed && (
            <button
              type="button"
              data-testid="agent-diagram-toggle-mode"
              className="av-diagram-btn"
              onClick={() => setViewMode((m) => (m === "diagram" ? "code" : "diagram"))}
            >
              {viewMode === "diagram" ? "Code" : "Diagram"}
            </button>
          )}
          <button
            type="button"
            data-testid="agent-diagram-copy"
            className="av-diagram-btn"
            onClick={handleCopy}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      {canRenderDiagram && diagramSvg ? (
        <div className="av-diagram-stage" data-testid="agent-diagram-stage">
          {diagramSvg}
        </div>
      ) : (
        <pre className="av-diagram-code" data-testid="agent-diagram-code">
          <code>{code}</code>
          {streaming && <span className="av-diagram-streaming"> …</span>}
        </pre>
      )}

      {lightboxOpen && diagramSvg && (
        <div
          className="av-diagram-lightbox"
          role="dialog"
          aria-modal="true"
          data-testid="agent-diagram-lightbox"
          onClick={() => setLightboxOpen(false)}
        >
          <div className="av-diagram-lightbox-panel" onClick={(e) => e.stopPropagation()}>
            <div className="av-diagram-toolbar">
              <span className="av-diagram-title">{title || "Diagram Preview"}</span>
              <button
                type="button"
                className="av-diagram-btn"
                onClick={() => setLightboxOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="av-diagram-stage is-lightbox">
              {parsed?.kind === "flowchart" && flowchartLayout
                ? renderFlowchartSvg(flowchartLayout, `${markerId}-lb`, 1.2)
                : parsed?.kind === "sequence"
                  ? renderSequenceSvg(parsed, `${markerId}-lb`, 1.2)
                  : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
