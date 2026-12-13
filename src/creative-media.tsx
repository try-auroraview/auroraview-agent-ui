"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  type WheelEvent,
} from "react";
import { isSafeImageUrl } from "./media-gallery.js";

/* -------------------------------------------------------------------------- */
/* Shared Helpers                                                             */
/* -------------------------------------------------------------------------- */

type Vec3 = readonly [number, number, number];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function safeSetPointerCapture(target: Element, pointerId: number): void {
  try {
    const el = target as Element & { setPointerCapture?: (id: number) => void };
    el.setPointerCapture?.(pointerId);
  } catch {
    // Ignore environments such as happy-dom where pointer capture is unavailable or throws.
  }
}

function safeReleasePointerCapture(target: Element, pointerId: number): void {
  try {
    const el = target as Element & {
      hasPointerCapture?: (id: number) => boolean;
      releasePointerCapture?: (id: number) => void;
    };
    if (!el.hasPointerCapture || el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture?.(pointerId);
    }
  } catch {
    // Ignore environments without pointer capture.
  }
}

function safeCanvasContext2D(canvas: HTMLCanvasElement | null): CanvasRenderingContext2D | null {
  if (!canvas || typeof canvas.getContext !== "function") return null;
  try {
    return canvas.getContext("2d");
  } catch {
    return null;
  }
}

function safeCanvasToDataUrl(canvas: HTMLCanvasElement | null): string {
  if (!canvas || typeof canvas.toDataURL !== "function") return "";
  try {
    return canvas.toDataURL("image/png");
  } catch {
    return "";
  }
}

/* -------------------------------------------------------------------------- */
/* 1. AgentModelViewport                                                      */
/* -------------------------------------------------------------------------- */

export type AgentModelShadingMode = "shaded" | "wireframe" | "normals" | "uv";

export interface AgentModelStats {
  meshes: number;
  vertices: number;
  triangles: number;
  bounds?: string;
  format?: string;
}

export interface AgentModelGeometry {
  vertices: readonly [number, number, number][];
  faces: readonly number[][];
}

export interface AgentModelAnimation {
  clips: readonly string[];
  activeClip?: string;
  frameCount: number;
  fps?: number;
  currentFrame?: number;
  playing?: boolean;
  speed?: 0.5 | 1 | 2;
}

export interface AgentModelSnapshot {
  dataUrl: string;
  yaw: number;
  pitch: number;
  shadingMode: AgentModelShadingMode;
}

export interface AgentModelViewportLabels {
  viewport: string;
  shaded: string;
  wireframe: string;
  normals: string;
  uv: string;
  grid: string;
  turntable: string;
  reset: string;
  captureToChat: string;
  sendToDcc: string;
  play: string;
  pause: string;
  clip: string;
  speed: string;
  frameScrubber: string;
  meshes: string;
  vertices: string;
  triangles: string;
}

const defaultModelViewportLabels: AgentModelViewportLabels = {
  viewport: "3D model viewport",
  shaded: "Shaded",
  wireframe: "Wireframe",
  normals: "Normals",
  uv: "UV",
  grid: "Grid",
  turntable: "Turntable",
  reset: "Reset",
  captureToChat: "Capture to Chat",
  sendToDcc: "Send to DCC",
  play: "Play animation",
  pause: "Pause animation",
  clip: "Animation clip",
  speed: "Playback speed",
  frameScrubber: "Timeline frame",
  meshes: "Meshes",
  vertices: "Verts",
  triangles: "Tris",
};

export interface AgentModelViewportProps {
  title?: string;
  subtitle?: string;
  geometry?: AgentModelGeometry;
  stats?: AgentModelStats;
  shadingMode?: AgentModelShadingMode;
  defaultShadingMode?: AgentModelShadingMode;
  showGrid?: boolean;
  turntable?: boolean;
  animation?: AgentModelAnimation;
  onShadingChange?: (mode: AgentModelShadingMode) => void;
  onFrameChange?: (frame: number) => void;
  onTogglePlay?: (playing: boolean) => void;
  onSelectClip?: (clip: string) => void;
  onSpeedChange?: (speed: 0.5 | 1 | 2) => void;
  onCaptureToChat?: (snapshot: AgentModelSnapshot) => void;
  onSendToDcc?: () => void;
  renderStage?: ReactNode;
  labels?: Partial<AgentModelViewportLabels>;
  className?: string;
}

const DEFAULT_YAW = 0.62;
const DEFAULT_PITCH = 0.36;
const DEFAULT_ZOOM = 1;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.4;
const SPEED_STEPS: readonly (0.5 | 1 | 2)[] = [0.5, 1, 2];

/** Builds a chamfered mech-pod polyhedron (24 vertices, 26 outward-wound faces). */
function createDefaultMechPodGeometry(): AgentModelGeometry {
  const a = 0.92;
  const b = 0.54;
  const vertices: [number, number, number][] = [];
  const indexMap = new Map<string, number>();

  const addVertex = (x: number, y: number, z: number): number => {
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    const existing = indexMap.get(key);
    if (existing !== undefined) return existing;
    const idx = vertices.length;
    vertices.push([x, y, z]);
    indexMap.set(key, idx);
    return idx;
  };

  const rawFaces: number[][] = [];

  // 6 primary cardinal faces
  const cardinalDirs: Vec3[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];

  for (const [nx, ny, nz] of cardinalDirs) {
    const loop: [number, number][] = [
      [-b, -b],
      [b, -b],
      [b, b],
      [-b, b],
    ];
    const indices = loop.map(([u, v]) => {
      if (nx !== 0) return addVertex(nx * a, u, v);
      if (ny !== 0) return addVertex(u, ny * a, v);
      return addVertex(u, v, nz * a);
    });
    rawFaces.push(indices);
  }

  // 12 edge bevel faces
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      rawFaces.push([
        addVertex(sx * a, sy * b, -b),
        addVertex(sx * a, sy * b, b),
        addVertex(sx * b, sy * a, b),
        addVertex(sx * b, sy * a, -b),
      ]);
      rawFaces.push([
        addVertex(sx * a, -b, sy * b),
        addVertex(sx * a, b, sy * b),
        addVertex(sx * b, b, sy * a),
        addVertex(sx * b, -b, sy * a),
      ]);
      rawFaces.push([
        addVertex(-b, sx * a, sy * b),
        addVertex(b, sx * a, sy * b),
        addVertex(b, sx * b, sy * a),
        addVertex(-b, sx * b, sy * a),
      ]);
    }
  }

  // 8 corner triangular facets
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        rawFaces.push([
          addVertex(sx * a, sy * b, sz * b),
          addVertex(sx * b, sy * a, sz * b),
          addVertex(sx * b, sy * b, sz * a),
        ]);
      }
    }
  }

  // Ensure every face winds counter-clockwise looking from outside the origin.
  const faces = rawFaces.map((face) => {
    const p0 = vertices[face[0]];
    const p1 = vertices[face[1]];
    const p2 = vertices[face[2]];
    const ux = p1[0] - p0[0];
    const uy = p1[1] - p0[1];
    const uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0];
    const vy = p2[1] - p0[1];
    const vz = p2[2] - p0[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const cx = face.reduce((acc, idx) => acc + vertices[idx][0], 0) / face.length;
    const cy = face.reduce((acc, idx) => acc + vertices[idx][1], 0) / face.length;
    const cz = face.reduce((acc, idx) => acc + vertices[idx][2], 0) / face.length;
    return nx * cx + ny * cy + nz * cz >= 0 ? face : [...face].reverse();
  });

  return { vertices, faces };
}

const DEFAULT_MECH_POD_GEOMETRY = createDefaultMechPodGeometry();

function computeGeometryStats(geometry: AgentModelGeometry): AgentModelStats {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const [x, y, z] of geometry.vertices) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  const triangles = geometry.faces.reduce((sum, face) => sum + Math.max(0, face.length - 2), 0);
  const dx = Number.isFinite(maxX - minX) ? (maxX - minX).toFixed(2) : "0.00";
  const dy = Number.isFinite(maxY - minY) ? (maxY - minY).toFixed(2) : "0.00";
  const dz = Number.isFinite(maxZ - minZ) ? (maxZ - minZ).toFixed(2) : "0.00";

  return {
    meshes: 1,
    vertices: geometry.vertices.length,
    triangles,
    bounds: `${dx}×${dy}×${dz}m`,
  };
}

function rotatePoint(p: Vec3, yaw: number, pitch: number): [number, number, number] {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);

  const x1 = p[0] * cy - p[2] * sy;
  const z1 = p[0] * sy + p[2] * cy;
  const y2 = p[1] * cp - z1 * sp;
  const z2 = p[1] * sp + z1 * cp;

  return [x1, y2, z2];
}

function projectPoint(
  p: Vec3,
  width: number,
  height: number,
  zoom: number,
): { x: number; y: number; z: number } {
  const cameraDist = 4.2;
  const denom = Math.max(0.45, cameraDist - p[2]);
  const scale = (Math.min(width, height) * 0.95 * zoom) / denom;
  return {
    x: width * 0.5 + p[0] * scale,
    y: height * 0.5 - p[1] * scale,
    z: p[2],
  };
}

function drawSoftwareViewport(
  canvas: HTMLCanvasElement,
  geometry: AgentModelGeometry,
  yaw: number,
  pitch: number,
  zoom: number,
  shadingMode: AgentModelShadingMode,
  showGrid: boolean,
  animPhase: number,
): void {
  const ctx = safeCanvasContext2D(canvas);
  if (!ctx) return;

  const width = canvas.width || 640;
  const height = canvas.height || 380;
  ctx.clearRect(0, 0, width, height);

  // Subtle vertical studio backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "rgba(24, 26, 32, 0.92)");
  bg.addColorStop(1, "rgba(15, 16, 20, 0.98)");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Ground perspective grid
  if (showGrid) {
    const gridY = -1.08;
    const extent = 2.4;
    const step = 0.4;
    ctx.lineWidth = 1;
    for (let g = -extent; g <= extent + 0.001; g += step) {
      const isAxis = Math.abs(g) < 0.01;
      ctx.strokeStyle = isAxis ? "rgba(124, 180, 255, 0.34)" : "rgba(255, 255, 255, 0.09)";

      const a1 = projectPoint(rotatePoint([g, gridY, -extent], yaw, pitch), width, height, zoom);
      const a2 = projectPoint(rotatePoint([g, gridY, extent], yaw, pitch), width, height, zoom);
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y);
      ctx.lineTo(a2.x, a2.y);
      ctx.stroke();

      const b1 = projectPoint(rotatePoint([-extent, gridY, g], yaw, pitch), width, height, zoom);
      const b2 = projectPoint(rotatePoint([extent, gridY, g], yaw, pitch), width, height, zoom);
      ctx.beginPath();
      ctx.moveTo(b1.x, b1.y);
      ctx.lineTo(b2.x, b2.y);
      ctx.stroke();
    }
  }

  // Transform vertices (include gentle hover pulse when animation is playing)
  const bobOffset = Math.sin(animPhase * Math.PI * 2) * 0.06;
  const transformed = geometry.vertices.map((v) =>
    rotatePoint([v[0], v[1] + bobOffset, v[2]], yaw, pitch),
  );
  const projected = transformed.map((v) => projectPoint(v, width, height, zoom));

  interface RenderFace {
    indices: readonly number[];
    depth: number;
    normal: [number, number, number];
    faceIdx: number;
  }

  const facesToDraw: RenderFace[] = [];
  for (let faceIdx = 0; faceIdx < geometry.faces.length; faceIdx++) {
    const face = geometry.faces[faceIdx];
    if (face.length < 3) continue;
    const p0 = transformed[face[0]];
    const p1 = transformed[face[1]];
    const p2 = transformed[face[2]];
    if (!p0 || !p1 || !p2) continue;

    const ux = p1[0] - p0[0];
    const uy = p1[1] - p0[1];
    const uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0];
    const vy = p2[1] - p0[1];
    const vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    const depth = face.reduce((acc, idx) => acc + (transformed[idx]?.[2] ?? 0), 0) / face.length;
    facesToDraw.push({ indices: face, depth, normal: [nx, ny, nz], faceIdx });
  }

  // Back-to-front painter's sort (smaller z is farther from camera at +Z)
  facesToDraw.sort((a, b) => a.depth - b.depth);

  // Key and rim lights in view space
  const keyDir: Vec3 = [0.48, 0.72, 0.5];
  const rimDir: Vec3 = [-0.65, 0.25, -0.71];

  for (const { indices, normal, faceIdx } of facesToDraw) {
    const [nx, ny, nz] = normal;
    const isFront = nz > -0.12;
    if (!isFront && shadingMode !== "wireframe") continue;

    ctx.beginPath();
    indices.forEach((idx, i) => {
      const pt = projected[idx];
      if (!pt) return;
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();

    if (shadingMode === "wireframe") {
      ctx.fillStyle = isFront ? "rgba(124, 180, 255, 0.08)" : "rgba(255, 255, 255, 0.02)";
      ctx.fill();
      ctx.strokeStyle = isFront ? "rgba(124, 180, 255, 0.88)" : "rgba(124, 180, 255, 0.28)";
      ctx.lineWidth = isFront ? 1.35 : 0.9;
      ctx.stroke();
      continue;
    }

    if (shadingMode === "normals") {
      const r = Math.round((nx * 0.5 + 0.5) * 255);
      const g = Math.round((ny * 0.5 + 0.5) * 255);
      const b = Math.round((nz * 0.5 + 0.5) * 255);
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fill();
      ctx.strokeStyle = "rgba(15, 16, 20, 0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();
      continue;
    }

    if (shadingMode === "uv") {
      const keyDot = Math.max(0, nx * keyDir[0] + ny * keyDir[1] + nz * keyDir[2]);
      const light = 0.45 + keyDot * 0.55;
      const checker = faceIdx % 2 === 0;
      const base = checker ? [232, 236, 244] : [64, 74, 92];
      ctx.fillStyle = `rgb(${Math.round(base[0] * light)}, ${Math.round(base[1] * light)}, ${Math.round(base[2] * light)})`;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 196, 86, 0.48)";
      ctx.lineWidth = 1;
      ctx.stroke();
      continue;
    }

    // Default "shaded" mode: key + rim + cool studio albedo
    const key = Math.max(0, nx * keyDir[0] + ny * keyDir[1] + nz * keyDir[2]);
    const rim = Math.max(0, nx * rimDir[0] + ny * rimDir[1] + nz * rimDir[2]);
    const ambient = 0.22;
    const r = Math.round(clamp((ambient + key * 0.62 + rim * 0.22) * 195, 24, 245));
    const g = Math.round(clamp((ambient + key * 0.64 + rim * 0.3) * 206, 28, 248));
    const b = Math.round(clamp((ambient + key * 0.68 + rim * 0.42) * 224, 34, 255));
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
}

/** Interactive 3D model viewport with shading modes, turntable orbit, telemetry, and animation transport. */
export function AgentModelViewport({
  title,
  subtitle,
  geometry,
  stats,
  shadingMode,
  defaultShadingMode = "shaded",
  showGrid = true,
  turntable = false,
  animation,
  onShadingChange,
  onFrameChange,
  onTogglePlay,
  onSelectClip,
  onSpeedChange,
  onCaptureToChat,
  onSendToDcc,
  renderStage,
  labels,
  className,
}: AgentModelViewportProps) {
  const text = { ...defaultModelViewportLabels, ...labels };
  const activeGeometry = geometry ?? DEFAULT_MECH_POD_GEOMETRY;
  const computedStats = useMemo(
    () => stats ?? computeGeometryStats(activeGeometry),
    [stats, activeGeometry],
  );

  const [internalShading, setInternalShading] = useState<AgentModelShadingMode>(defaultShadingMode);
  const activeShading = shadingMode ?? internalShading;

  const [gridVisible, setGridVisible] = useState(showGrid);
  useEffect(() => {
    setGridVisible(showGrid);
  }, [showGrid]);

  const [turntableActive, setTurntableActive] = useState(turntable);
  useEffect(() => {
    setTurntableActive(turntable);
  }, [turntable]);

  const [yaw, setYaw] = useState(DEFAULT_YAW);
  const [pitch, setPitch] = useState(DEFAULT_PITCH);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);

  const [internalPlaying, setInternalPlaying] = useState(animation?.playing ?? false);
  useEffect(() => {
    if (animation?.playing !== undefined) setInternalPlaying(animation.playing);
  }, [animation?.playing]);
  const isPlaying = animation?.playing ?? internalPlaying;

  const [internalFrame, setInternalFrame] = useState(animation?.currentFrame ?? 0);
  useEffect(() => {
    if (animation?.currentFrame !== undefined) setInternalFrame(animation.currentFrame);
  }, [animation?.currentFrame]);
  const currentFrame = animation?.currentFrame ?? internalFrame;

  const [internalClip, setInternalClip] = useState(
    animation?.activeClip ?? animation?.clips[0] ?? "",
  );
  useEffect(() => {
    if (animation?.activeClip !== undefined) {
      setInternalClip(animation.activeClip);
    } else if (animation?.clips.length && !animation.clips.includes(internalClip)) {
      setInternalClip(animation.clips[0]);
    }
  }, [animation?.activeClip, animation?.clips, internalClip]);
  const activeClip = animation?.activeClip ?? internalClip;

  const [internalSpeed, setInternalSpeed] = useState<0.5 | 1 | 2>(animation?.speed ?? 1);
  useEffect(() => {
    if (animation?.speed !== undefined) setInternalSpeed(animation.speed);
  }, [animation?.speed]);
  const activeSpeed = animation?.speed ?? internalSpeed;

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  const frameAccumRef = useRef(currentFrame);
  frameAccumRef.current = currentFrame;

  const animFrameCount = Math.max(1, animation?.frameCount ?? 1);
  const animPhase = animation ? (currentFrame % animFrameCount) / animFrameCount : 0;

  // Render software 3D viewport whenever camera, geometry, mode, grid, or animation frame updates.
  useEffect(() => {
    if (renderStage) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawSoftwareViewport(
      canvas,
      activeGeometry,
      yaw,
      pitch,
      zoom,
      activeShading,
      gridVisible,
      animPhase,
    );
  }, [renderStage, activeGeometry, yaw, pitch, zoom, activeShading, gridVisible, animPhase]);

  // Turntable & animation playback RAF loop; pauses when document is hidden or reduced-motion is set.
  useEffect(() => {
    const shouldAnimate = turntableActive || (Boolean(animation) && isPlaying);
    if (!shouldAnimate) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) return;

    let rafId = 0;
    let lastTs = 0;

    const tick = (ts: number) => {
      if (typeof document !== "undefined" && document.hidden) {
        lastTs = ts;
        rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
      lastTs = ts;

      if (dt > 0) {
        if (turntableActive) {
          setYaw((prev) => prev + dt * 0.72);
        }
        if (animation && isPlaying) {
          const fps = animation.fps ?? 24;
          const nextFloat = (frameAccumRef.current + dt * fps * activeSpeed) % animFrameCount;
          frameAccumRef.current = nextFloat;
          const nextFrame = Math.floor(nextFloat);
          if (animation.currentFrame === undefined) {
            setInternalFrame(nextFrame);
          }
          if (nextFrame !== currentFrame) {
            onFrameChange?.(nextFrame);
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    turntableActive,
    animation,
    isPlaying,
    activeSpeed,
    animFrameCount,
    currentFrame,
    onFrameChange,
  ]);

  function selectShading(mode: AgentModelShadingMode) {
    if (shadingMode === undefined) setInternalShading(mode);
    onShadingChange?.(mode);
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    safeSetPointerCapture(event.currentTarget, event.pointerId);
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    setYaw((prev) => prev + dx * 0.011);
    setPitch((prev) => clamp(prev + dy * 0.011, -1.35, 1.35));
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
    if (!dragRef.current || dragRef.current.pointerId !== event.pointerId) return;
    dragRef.current = null;
    safeReleasePointerCapture(event.currentTarget, event.pointerId);
  }

  function handleWheel(event: WheelEvent<HTMLCanvasElement>) {
    event.preventDefault();
    const delta = event.deltaY > 0 ? -0.1 : 0.1;
    setZoom((prev) => clamp(Number((prev + delta).toFixed(2)), MIN_ZOOM, MAX_ZOOM));
  }

  function resetCamera() {
    setYaw(DEFAULT_YAW);
    setPitch(DEFAULT_PITCH);
    setZoom(DEFAULT_ZOOM);
  }

  function captureSnapshot() {
    const activeCanvas =
      stageRef.current?.querySelector("canvas") ?? canvasRef.current;
    const dataUrl = safeCanvasToDataUrl(activeCanvas);
    onCaptureToChat?.({
      dataUrl,
      yaw,
      pitch,
      shadingMode: activeShading,
    });
  }

  function togglePlay() {
    const next = !isPlaying;
    if (animation?.playing === undefined) setInternalPlaying(next);
    onTogglePlay?.(next);
  }

  function updateFrame(nextFrame: number) {
    const bounded = clamp(Math.round(nextFrame), 0, animation?.frameCount ?? 0);
    if (animation?.currentFrame === undefined) setInternalFrame(bounded);
    onFrameChange?.(bounded);
  }

  function cycleSpeed() {
    const idx = SPEED_STEPS.indexOf(activeSpeed);
    const next = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length];
    if (animation?.speed === undefined) setInternalSpeed(next);
    onSpeedChange?.(next);
  }

  const shadingOptions: readonly { mode: AgentModelShadingMode; label: string }[] = [
    { mode: "shaded", label: text.shaded },
    { mode: "wireframe", label: text.wireframe },
    { mode: "normals", label: text.normals },
    { mode: "uv", label: text.uv },
  ];

  const totalFrames = animation?.frameCount ?? 0;
  const formattedFrame = `F${String(Math.round(currentFrame)).padStart(3, "0")} / ${totalFrames}`;

  return (
    <section
      className={["av-agent-model-viewport", className].filter(Boolean).join(" ")}
      data-shading={activeShading}
      data-grid={String(gridVisible)}
      data-turntable={String(turntableActive)}
      aria-label={title ?? text.viewport}
    >
      <header className="av-agent-model-toolbar">
        {(title || subtitle) && (
          <div className="av-agent-model-title-group">
            {title && <span className="av-agent-model-title">{title}</span>}
            {subtitle && <span className="av-agent-model-subtitle">{subtitle}</span>}
          </div>
        )}

        <div className="av-agent-model-controls">
          <div className="av-agent-segmented" role="group" aria-label={text.viewport}>
            {shadingOptions.map(({ mode, label }) => (
              <button
                key={mode}
                type="button"
                className="av-agent-seg-btn"
                data-shading-option={mode}
                aria-pressed={activeShading === mode}
                onClick={() => selectShading(mode)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="av-agent-model-toggles">
            <button
              type="button"
              className="av-agent-tool-btn"
              data-action="grid"
              aria-pressed={gridVisible}
              onClick={() => setGridVisible((prev) => !prev)}
            >
              {text.grid}
            </button>
            <button
              type="button"
              className="av-agent-tool-btn"
              data-action="turntable"
              aria-pressed={turntableActive}
              onClick={() => setTurntableActive((prev) => !prev)}
            >
              {text.turntable}
            </button>
            <button
              type="button"
              className="av-agent-tool-btn"
              data-action="reset"
              onClick={resetCamera}
            >
              {text.reset}
            </button>
          </div>

          <div className="av-agent-model-actions">
            <button
              type="button"
              className="av-agent-tool-btn"
              data-action="capture"
              onClick={captureSnapshot}
            >
              {text.captureToChat}
            </button>
            <button
              type="button"
              className="av-agent-tool-btn av-agent-tool-btn--primary"
              data-action="send-dcc"
              onClick={() => onSendToDcc?.()}
            >
              {text.sendToDcc}
            </button>
          </div>
        </div>
      </header>

      <div className="av-agent-model-stage" ref={stageRef}>
        {renderStage ?? (
          <canvas
            ref={canvasRef}
            className="av-agent-model-canvas"
            width={640}
            height={360}
            data-yaw={yaw.toFixed(2)}
            data-pitch={pitch.toFixed(2)}
            data-zoom={zoom.toFixed(2)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
          />
        )}

        <div className="av-agent-model-telemetry" aria-label="Geometry telemetry">
          <span>
            {text.meshes} <strong>{computedStats.meshes}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {text.vertices} <strong>{computedStats.vertices}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {text.triangles} <strong>{computedStats.triangles}</strong>
          </span>
          {computedStats.bounds && (
            <>
              <span aria-hidden="true">·</span>
              <span>{computedStats.bounds}</span>
            </>
          )}
          {computedStats.format && (
            <>
              <span aria-hidden="true">·</span>
              <span className="av-agent-model-format">{computedStats.format}</span>
            </>
          )}
        </div>
      </div>

      {animation && (
        <div className="av-agent-model-transport" role="group" aria-label="Animation transport">
          <button
            type="button"
            className="av-agent-tool-btn av-agent-transport-play"
            data-action="play-toggle"
            aria-label={isPlaying ? text.pause : text.play}
            aria-pressed={isPlaying}
            onClick={togglePlay}
          >
            {isPlaying ? "❚❚" : "▶"}
          </button>

          {animation.clips.length > 0 && (
            <select
              className="av-agent-transport-select"
              aria-label={text.clip}
              value={activeClip}
              onChange={(event) => {
                const nextClip = event.target.value;
                if (animation.activeClip === undefined) setInternalClip(nextClip);
                onSelectClip?.(nextClip);
              }}
            >
              {animation.clips.map((clip) => (
                <option key={clip} value={clip}>
                  {clip}
                </option>
              ))}
            </select>
          )}

          <input
            type="range"
            className="av-agent-transport-scrubber"
            aria-label={text.frameScrubber}
            min={0}
            max={totalFrames}
            step={1}
            value={currentFrame}
            onChange={(event) => updateFrame(Number(event.target.value))}
          />

          <span className="av-agent-transport-readout">{formattedFrame}</span>

          <button
            type="button"
            className="av-agent-tool-btn av-agent-transport-speed"
            data-action="speed"
            aria-label={text.speed}
            onClick={cycleSpeed}
          >
            {activeSpeed}x
          </button>
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentTextureInspector                                                   */
/* -------------------------------------------------------------------------- */

export type AgentTextureSlot = "baseColor" | "normal" | "roughness" | "metallic" | "ao" | "height";
export type AgentTextureChannel = "rgba" | "r" | "g" | "b" | "a";

export interface AgentTextureMap {
  id: string;
  slot: AgentTextureSlot;
  label: string;
  src: string;
  width: number;
  height: number;
  colorSpace?: string;
  bitDepth?: string;
  texelDensity?: string;
}

export interface AgentTextureInspectorLabels {
  inspector: string;
  baseColor: string;
  normal: string;
  roughness: string;
  metallic: string;
  ao: string;
  height: string;
  rgba: string;
  r: string;
  g: string;
  b: string;
  a: string;
  tiling: string;
  uvGrid: string;
  exposure: string;
  bindInDcc: string;
  captureToChat: string;
  unsafeUrl: string;
  empty: string;
  loadError: string;
}

const defaultTextureInspectorLabels: AgentTextureInspectorLabels = {
  inspector: "PBR Texture Inspector",
  baseColor: "Base Color",
  normal: "Normal",
  roughness: "Roughness",
  metallic: "Metallic",
  ao: "AO",
  height: "Height",
  rgba: "RGBA",
  r: "R",
  g: "G",
  b: "B",
  a: "A",
  tiling: "Seamless tiling",
  uvGrid: "UV Grid",
  exposure: "Exposure EV",
  bindInDcc: "Bind in DCC",
  captureToChat: "Capture",
  unsafeUrl: "Blocked unsafe texture URL",
  empty: "No texture maps available",
  loadError: "Failed to load texture",
};

export interface AgentTextureInspectorProps {
  materialName: string;
  maps: readonly AgentTextureMap[];
  activeMapId?: string;
  onSelectMap?: (map: AgentTextureMap) => void;
  onBindInDcc?: (map: AgentTextureMap) => void;
  onCaptureToChat?: (map: AgentTextureMap) => void;
  labels?: Partial<AgentTextureInspectorLabels>;
  className?: string;
}

const SLOT_ORDER: readonly AgentTextureSlot[] = [
  "baseColor",
  "normal",
  "roughness",
  "metallic",
  "ao",
  "height",
];

const CHANNEL_MATRICES: Record<Exclude<AgentTextureChannel, "rgba">, string> = {
  r: "1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 1 0",
  g: "0 1 0 0 0  0 1 0 0 0  0 1 0 0 0  0 0 0 1 0",
  b: "0 0 1 0 0  0 0 1 0 0  0 0 1 0 0  0 0 0 1 0",
  a: "0 0 0 1 0  0 0 0 1 0  0 0 0 1 0  0 0 0 0 1",
};

/** PBR material & texture channel inspector with tiling, UV grid, exposure EV, and DCC bind actions. */
export function AgentTextureInspector({
  materialName,
  maps,
  activeMapId,
  onSelectMap,
  onBindInDcc,
  onCaptureToChat,
  labels,
  className,
}: AgentTextureInspectorProps) {
  const text = { ...defaultTextureInspectorLabels, ...labels };
  const filterId = useId().replace(/:/g, "");

  const [internalMapId, setInternalMapId] = useState(maps[0]?.id ?? "");
  useEffect(() => {
    if (activeMapId === undefined && maps.length && !maps.some((m) => m.id === internalMapId)) {
      setInternalMapId(maps[0].id);
    }
  }, [activeMapId, maps, internalMapId]);

  const activeMap = useMemo(() => {
    if (!maps.length) return undefined;
    const targetId = activeMapId ?? internalMapId;
    return maps.find((m) => m.id === targetId) ?? maps[0];
  }, [maps, activeMapId, internalMapId]);

  const [channel, setChannel] = useState<AgentTextureChannel>("rgba");
  const [tiling, setTiling] = useState<1 | 2 | 4>(1);
  const [uvGrid, setUvGrid] = useState(false);
  const [exposure, setExposure] = useState(0);
  const [loadFailedMapId, setLoadFailedMapId] = useState<string | null>(null);

  const safeSrc = activeMap ? isSafeImageUrl(activeMap.src) : false;
  const exposureGain = Math.pow(2, exposure);

  const previewFilter = useMemo(() => {
    const parts: string[] = [];
    if (channel !== "rgba") {
      parts.push(`url(#${filterId}-chan-${channel})`);
    }
    if (exposure !== 0) {
      parts.push(`brightness(${exposureGain.toFixed(3)})`);
    }
    return parts.length ? parts.join(" ") : undefined;
  }, [channel, exposure, exposureGain, filterId]);

  function selectMap(map: AgentTextureMap) {
    setLoadFailedMapId(null);
    if (activeMapId === undefined) setInternalMapId(map.id);
    onSelectMap?.(map);
  }

  const slotLabel = (slot: AgentTextureSlot): string => text[slot];

  return (
    <section
      className={["av-agent-texture-inspector", className].filter(Boolean).join(" ")}
      data-channel={channel}
      data-tiling={String(tiling)}
      data-uv-grid={String(uvGrid)}
      aria-label={`${text.inspector}: ${materialName}`}
    >
      {/* Hidden SVG channel-isolation filters */}
      <svg className="av-agent-texture-filters" aria-hidden="true" width="0" height="0">
        <defs>
          {(["r", "g", "b", "a"] as const).map((ch) => (
            <filter key={ch} id={`${filterId}-chan-${ch}`}>
              <feColorMatrix type="matrix" values={CHANNEL_MATRICES[ch]} />
            </filter>
          ))}
        </defs>
      </svg>

      <header className="av-agent-texture-head">
        <div className="av-agent-texture-title-wrap">
          <span className="av-agent-texture-material">{materialName}</span>
          {activeMap && <span className="av-agent-texture-map-name">{activeMap.label}</span>}
        </div>

        <div className="av-agent-texture-slots" role="tablist" aria-label="Texture slots">
          {SLOT_ORDER.map((slot) => {
            const match = maps.find((m) => m.slot === slot);
            const isSelected = Boolean(match && activeMap && match.id === activeMap.id);
            return (
              <button
                key={slot}
                type="button"
                role="tab"
                className="av-agent-seg-btn"
                data-slot={slot}
                aria-selected={isSelected}
                disabled={!match}
                onClick={() => match && selectMap(match)}
              >
                {slotLabel(slot)}
              </button>
            );
          })}
        </div>
      </header>

      <div className="av-agent-texture-toolbar">
        <div className="av-agent-segmented" role="group" aria-label="Color channels">
          {(["rgba", "r", "g", "b", "a"] as const).map((ch) => (
            <button
              key={ch}
              type="button"
              className="av-agent-seg-btn"
              data-channel-option={ch}
              aria-pressed={channel === ch}
              onClick={() => setChannel(ch)}
            >
              {text[ch]}
            </button>
          ))}
        </div>

        <div className="av-agent-segmented" role="group" aria-label={text.tiling}>
          {([1, 2, 4] as const).map((factor) => (
            <button
              key={factor}
              type="button"
              className="av-agent-seg-btn"
              data-tiling-option={String(factor)}
              aria-pressed={tiling === factor}
              onClick={() => setTiling(factor)}
            >
              {factor}×
            </button>
          ))}
        </div>

        <button
          type="button"
          className="av-agent-tool-btn"
          data-action="uv-grid"
          aria-pressed={uvGrid}
          onClick={() => setUvGrid((prev) => !prev)}
        >
          {text.uvGrid}
        </button>

        <label className="av-agent-texture-exposure">
          <span className="av-agent-texture-exposure-label">{text.exposure}</span>
          <input
            type="range"
            min={-2}
            max={2}
            step={0.1}
            value={exposure}
            aria-label={text.exposure}
            onChange={(event) => setExposure(Number(event.target.value))}
          />
          <span className="av-agent-texture-exposure-val">
            {exposure >= 0 ? `+${exposure.toFixed(1)}` : exposure.toFixed(1)}
          </span>
        </label>
      </div>

      <div className="av-agent-texture-stage av-agent-checkerboard">
        {!activeMap ? (
          <div className="av-agent-media-fallback" role="status">
            {text.empty}
          </div>
        ) : !safeSrc ? (
          <div className="av-agent-media-fallback av-agent-media-fallback--error" role="alert">
            {text.unsafeUrl}
          </div>
        ) : loadFailedMapId === activeMap.id ? (
          <div className="av-agent-media-fallback av-agent-media-fallback--error" role="alert">
            {text.loadError}
          </div>
        ) : (
          <div className="av-agent-texture-preview-wrap" data-channel={channel} data-tiling={String(tiling)}>
            {tiling === 1 ? (
              <img
                className="av-agent-texture-img"
                src={activeMap.src}
                alt={`${materialName} ${activeMap.label}`}
                style={{ filter: previewFilter } as CSSProperties}
                onError={() => setLoadFailedMapId(activeMap.id)}
              />
            ) : (
              <div
                className="av-agent-texture-tiled"
                role="img"
                aria-label={`${materialName} ${activeMap.label} (${tiling}×)`}
                style={{
                  backgroundImage: `url("${activeMap.src.replace(/"/g, '\\"')}")`,
                  backgroundSize: `${100 / tiling}% ${100 / tiling}%`,
                  filter: previewFilter,
                }}
              />
            )}

            {uvGrid && (
              <div className="av-agent-texture-uv-overlay" aria-hidden="true">
                <span className="av-agent-uv-axis av-agent-uv-axis--u">U 0→1</span>
                <span className="av-agent-uv-axis av-agent-uv-axis--v">V 0→1</span>
              </div>
            )}
          </div>
        )}
      </div>

      {activeMap && (
        <footer className="av-agent-texture-footer">
          <div className="av-agent-texture-telemetry">
            <span className="av-agent-tabular">
              {activeMap.width}×{activeMap.height}
            </span>
            {activeMap.colorSpace && <span>{activeMap.colorSpace}</span>}
            {activeMap.bitDepth && <span>{activeMap.bitDepth}</span>}
            {activeMap.texelDensity && <span className="av-agent-tabular">{activeMap.texelDensity}</span>}
          </div>
          <div className="av-agent-texture-actions">
            <button
              type="button"
              className="av-agent-tool-btn"
              data-action="capture"
              onClick={() => onCaptureToChat?.(activeMap)}
            >
              {text.captureToChat}
            </button>
            <button
              type="button"
              className="av-agent-tool-btn av-agent-tool-btn--primary"
              data-action="bind-dcc"
              onClick={() => onBindInDcc?.(activeMap)}
            >
              {text.bindInDcc}
            </button>
          </div>
        </footer>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentImageEditor                                                        */
/* -------------------------------------------------------------------------- */

export type AgentImageTool = "brush" | "mask" | "rect" | "arrow" | "erase";

export interface AgentImagePoint {
  x: number;
  y: number;
}

export interface AgentImageStroke {
  id: string;
  tool: AgentImageTool;
  color: string;
  size: number;
  points: readonly AgentImagePoint[];
}

export interface AgentImageExportPayload {
  dataUrl: string;
  strokeCount: number;
  hasMask: boolean;
}

export interface AgentImageEditorLabels {
  editor: string;
  brush: string;
  mask: string;
  rect: string;
  arrow: string;
  erase: string;
  brushSize: string;
  undo: string;
  redo: string;
  clear: string;
  zoomFit: string;
  zoom100: string;
  zoom150: string;
  showOriginal: string;
  exportImage: string;
  sendToDcc: string;
  unsafeUrl: string;
  loadError: string;
}

const defaultImageEditorLabels: AgentImageEditorLabels = {
  editor: "Image markup editor",
  brush: "Brush",
  mask: "Mask",
  rect: "Rect",
  arrow: "Arrow",
  erase: "Erase",
  brushSize: "Brush size",
  undo: "Undo",
  redo: "Redo",
  clear: "Clear",
  zoomFit: "Fit",
  zoom100: "100%",
  zoom150: "150%",
  showOriginal: "Show Original",
  exportImage: "Export",
  sendToDcc: "Send to DCC",
  unsafeUrl: "Blocked unsafe image URL",
  loadError: "Failed to load image",
};

export interface AgentImageEditorProps {
  src: string;
  alt?: string;
  title?: string;
  initialStrokes?: readonly AgentImageStroke[];
  onChangeStrokes?: (strokes: readonly AgentImageStroke[]) => void;
  onExport?: (payload: AgentImageExportPayload) => void;
  onSendToDcc?: (payload: AgentImageExportPayload) => void;
  labels?: Partial<AgentImageEditorLabels>;
  className?: string;
}

const EDITOR_SWATCHES: readonly { label: string; value: string }[] = [
  { label: "Crimson", value: "#ef4444" },
  { label: "Amber", value: "#f59e0b" },
  { label: "Emerald", value: "#10b981" },
  { label: "Cobalt", value: "#3b82f6" },
  { label: "White", value: "#f8fafc" },
];

type EditorZoomMode = "fit" | "100" | "150";

function drawStrokesOnCanvas(
  canvas: HTMLCanvasElement,
  strokes: readonly AgentImageStroke[],
): void {
  const ctx = safeCanvasContext2D(canvas);
  if (!ctx) return;

  const width = canvas.width || 640;
  const height = canvas.height || 360;
  ctx.clearRect(0, 0, width, height);

  for (const stroke of strokes) {
    if (!stroke.points.length) continue;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = stroke.size;

    if (stroke.tool === "erase") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else if (stroke.tool === "mask") {
      ctx.globalAlpha = 0.48;
      ctx.strokeStyle = "#f43f5e";
      ctx.fillStyle = "rgba(244, 63, 94, 0.32)";
    } else {
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
    }

    if (stroke.tool === "rect") {
      const start = stroke.points[0];
      const end = stroke.points[stroke.points.length - 1];
      ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
    } else if (stroke.tool === "arrow") {
      const start = stroke.points[0];
      const end = stroke.points[stroke.points.length - 1];
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();

      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      const headLen = Math.max(10, stroke.size * 2.2);
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(
        end.x - headLen * Math.cos(angle - Math.PI / 6),
        end.y - headLen * Math.sin(angle - Math.PI / 6),
      );
      ctx.lineTo(
        end.x - headLen * Math.cos(angle + Math.PI / 6),
        end.y - headLen * Math.sin(angle + Math.PI / 6),
      );
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      stroke.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      if (stroke.points.length === 1) {
        ctx.lineTo(stroke.points[0].x + 0.01, stroke.points[0].y + 0.01);
      }
      ctx.stroke();
    }

    ctx.restore();
  }
}

/** Layered image markup & inpaint-mask canvas editor with undo/redo, swatches, zoom, and compare mode. */
export function AgentImageEditor({
  src,
  alt = "Editable image",
  title,
  initialStrokes = [],
  onChangeStrokes,
  onExport,
  onSendToDcc,
  labels,
  className,
}: AgentImageEditorProps) {
  const text = { ...defaultImageEditorLabels, ...labels };
  const safeSrc = isSafeImageUrl(src);

  const [tool, setTool] = useState<AgentImageTool>("brush");
  const [color, setColor] = useState<string>(EDITOR_SWATCHES[0].value);
  const [brushSize, setBrushSize] = useState<number>(8);
  const [zoom, setZoom] = useState<EditorZoomMode>("fit");
  const [showOriginal, setShowOriginal] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const [strokes, setStrokes] = useState<AgentImageStroke[]>(() => [...initialStrokes]);
  const [undoStack, setUndoStack] = useState<AgentImageStroke[][]>([]);
  const [redoStack, setRedoStack] = useState<AgentImageStroke[][]>([]);
  const [draftStroke, setDraftStroke] = useState<AgentImageStroke | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const activePointerRef = useRef<number | null>(null);
  const strokeCounterRef = useRef(initialStrokes.length);

  useEffect(() => {
    setLoadFailed(false);
  }, [src]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const all = draftStroke ? [...strokes, draftStroke] : strokes;
    drawStrokesOnCanvas(canvas, all);
  }, [strokes, draftStroke]);

  function commitStrokes(next: AgentImageStroke[]) {
    setUndoStack((prev) => [...prev, strokes]);
    setRedoStack([]);
    setStrokes(next);
    onChangeStrokes?.(next);
  }

  function handleUndo() {
    if (!undoStack.length) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, strokes]);
    setStrokes(previous);
    onChangeStrokes?.(previous);
  }

  function handleRedo() {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, strokes]);
    setStrokes(next);
    onChangeStrokes?.(next);
  }

  function handleClear() {
    if (!strokes.length) return;
    commitStrokes([]);
  }

  function getCanvasPoint(event: PointerEvent<HTMLCanvasElement>): AgentImagePoint {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const w = rect.width || canvas.width || 640;
    const h = rect.height || canvas.height || 360;
    const x = ((event.clientX - rect.left) / w) * (canvas.width || 640);
    const y = ((event.clientY - rect.top) / h) * (canvas.height || 360);
    return {
      x: Math.round(clamp(x, 0, canvas.width || 640) * 10) / 10,
      y: Math.round(clamp(y, 0, canvas.height || 360) * 10) / 10,
    };
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (!safeSrc || showOriginal) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    activePointerRef.current = event.pointerId;
    safeSetPointerCapture(event.currentTarget, event.pointerId);
    const pt = getCanvasPoint(event);
    strokeCounterRef.current += 1;
    setDraftStroke({
      id: `stroke-${strokeCounterRef.current}`,
      tool,
      color,
      size: brushSize,
      points: [pt],
    });
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (activePointerRef.current !== event.pointerId) return;
    const pt = getCanvasPoint(event);
    setDraftStroke((prev) => {
      if (!prev) return prev;
      const points =
        prev.tool === "rect" || prev.tool === "arrow"
          ? [prev.points[0], pt]
          : [...prev.points, pt];
      return { ...prev, points };
    });
  }

  function finishStroke(event: PointerEvent<HTMLCanvasElement>) {
    if (activePointerRef.current !== event.pointerId) return;
    activePointerRef.current = null;
    safeReleasePointerCapture(event.currentTarget, event.pointerId);
    if (draftStroke) {
      commitStrokes([...strokes, draftStroke]);
      setDraftStroke(null);
    }
  }

  function buildExportPayload(): AgentImageExportPayload {
    const overlayCanvas = canvasRef.current;
    let dataUrl = "";

    if (typeof document !== "undefined" && overlayCanvas) {
      try {
        const composite = document.createElement("canvas");
        composite.width = overlayCanvas.width || 640;
        composite.height = overlayCanvas.height || 360;
        const ctx = safeCanvasContext2D(composite);
        if (ctx) {
          const img = imgRef.current;
          if (img && img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, 0, 0, composite.width, composite.height);
          }
          ctx.drawImage(overlayCanvas, 0, 0);
          dataUrl = safeCanvasToDataUrl(composite);
        }
      } catch {
        dataUrl = safeCanvasToDataUrl(overlayCanvas);
      }
    }

    return {
      dataUrl,
      strokeCount: strokes.length,
      hasMask: strokes.some((s) => s.tool === "mask"),
    };
  }

  const tools: readonly { id: AgentImageTool; label: string }[] = [
    { id: "brush", label: text.brush },
    { id: "mask", label: text.mask },
    { id: "rect", label: text.rect },
    { id: "arrow", label: text.arrow },
    { id: "erase", label: text.erase },
  ];

  const zoomOptions: readonly { id: EditorZoomMode; label: string }[] = [
    { id: "fit", label: text.zoomFit },
    { id: "100", label: text.zoom100 },
    { id: "150", label: text.zoom150 },
  ];

  const canvasScaleStyle: CSSProperties | undefined =
    zoom === "100"
      ? { width: "640px", height: "360px" }
      : zoom === "150"
        ? { width: "960px", height: "540px" }
        : undefined;

  return (
    <section
      className={["av-agent-image-editor", className].filter(Boolean).join(" ")}
      data-tool={tool}
      data-zoom={zoom}
      data-comparing={String(showOriginal)}
      aria-label={title ?? text.editor}
    >
      <header className="av-agent-editor-toolbar">
        {title && <span className="av-agent-editor-title">{title}</span>}

        <div className="av-agent-segmented" role="group" aria-label="Drawing tools">
          {tools.map((item) => (
            <button
              key={item.id}
              type="button"
              className="av-agent-seg-btn"
              data-tool-option={item.id}
              aria-pressed={tool === item.id}
              onClick={() => setTool(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="av-agent-editor-swatches" role="group" aria-label="Stroke colors">
          {EDITOR_SWATCHES.map((swatch) => (
            <button
              key={swatch.value}
              type="button"
              className="av-agent-swatch"
              data-color={swatch.value}
              aria-label={swatch.label}
              aria-pressed={color === swatch.value}
              style={{ backgroundColor: swatch.value }}
              onClick={() => setColor(swatch.value)}
            />
          ))}
        </div>

        <label className="av-agent-editor-size">
          <span>{text.brushSize}</span>
          <input
            type="range"
            min={2}
            max={32}
            step={1}
            value={brushSize}
            aria-label={text.brushSize}
            onChange={(event) => setBrushSize(Number(event.target.value))}
          />
          <span className="av-agent-tabular">{brushSize}px</span>
        </label>

        <div className="av-agent-editor-history">
          <button
            type="button"
            className="av-agent-tool-btn"
            data-action="undo"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
          >
            {text.undo}
          </button>
          <button
            type="button"
            className="av-agent-tool-btn"
            data-action="redo"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
          >
            {text.redo}
          </button>
          <button
            type="button"
            className="av-agent-tool-btn"
            data-action="clear"
            disabled={strokes.length === 0}
            onClick={handleClear}
          >
            {text.clear}
          </button>
        </div>

        <div className="av-agent-segmented" role="group" aria-label="Zoom">
          {zoomOptions.map((item) => (
            <button
              key={item.id}
              type="button"
              className="av-agent-seg-btn"
              data-zoom-option={item.id}
              aria-pressed={zoom === item.id}
              onClick={() => setZoom(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="av-agent-tool-btn"
          data-action="compare-original"
          aria-pressed={showOriginal}
          onClick={() => setShowOriginal((prev) => !prev)}
        >
          {text.showOriginal}
        </button>

        <div className="av-agent-editor-actions">
          <button
            type="button"
            className="av-agent-tool-btn"
            data-action="export"
            disabled={!safeSrc}
            onClick={() => onExport?.(buildExportPayload())}
          >
            {text.exportImage}
          </button>
          <button
            type="button"
            className="av-agent-tool-btn av-agent-tool-btn--primary"
            data-action="send-dcc"
            disabled={!safeSrc}
            onClick={() => onSendToDcc?.(buildExportPayload())}
          >
            {text.sendToDcc}
          </button>
        </div>
      </header>

      <div className="av-agent-editor-stage av-agent-checkerboard">
        {!safeSrc ? (
          <div className="av-agent-media-fallback av-agent-media-fallback--error" role="alert">
            {text.unsafeUrl}
          </div>
        ) : loadFailed ? (
          <div className="av-agent-media-fallback av-agent-media-fallback--error" role="alert">
            {text.loadError}
          </div>
        ) : (
          <div className="av-agent-editor-surface" style={canvasScaleStyle}>
            <img
              ref={imgRef}
              className="av-agent-editor-img"
              src={src}
              alt={alt}
              onError={() => setLoadFailed(true)}
            />
            <canvas
              ref={canvasRef}
              className="av-agent-editor-canvas"
              width={640}
              height={360}
              data-stroke-count={String(strokes.length)}
              hidden={showOriginal}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
            />
          </div>
        )}
      </div>
    </section>
  );
}
