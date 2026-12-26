/**
 * Pure geometry, monitor-wall grid placement (Auto / 1 / 2 / 4 / 5 / 6 / 7 / 8 / 16 / 24),
 * wheel zoom, coordinate mapping, and offscreen canvas compositing for
 * `AgentLiveViewportWall`. Zero host, Tauri, or Node dependencies.
 */

export type AgentViewportGridPreset = "auto" | 1 | 2 | 4 | 5 | 6 | 7 | 8 | 16 | 24;
export type AgentResolvedSlotCount = 1 | 2 | 4 | 5 | 6 | 7 | 8 | 16 | 24;

export interface AgentViewportPresetMeta {
  readonly preset: AgentViewportGridPreset;
  readonly label: string;
  readonly shortLabel: string;
  readonly layoutBadge: string;
  readonly description: string;
}

export const AGENT_MONITOR_WALL_PRESETS: readonly AgentViewportPresetMeta[] = [
  { preset: "auto", label: "Auto", shortLabel: "Auto", layoutBadge: "Auto", description: "Fit online DCC channels automatically" },
  { preset: 1, label: "1 Screen", shortLabel: "1", layoutBadge: "1×1", description: "Single focused viewport with zoom & snip" },
  { preset: 2, label: "2 Screens", shortLabel: "2", layoutBadge: "2×1", description: "Dual side-by-side comparison wall" },
  { preset: 4, label: "4 Screens", shortLabel: "4", layoutBadge: "2×2", description: "Quad studio monitor wall" },
  { preset: 5, label: "5 Screens", shortLabel: "5", layoutBadge: "1+4", description: "Primary hero viewport + 2×2 side quad" },
  { preset: 6, label: "6 Screens", shortLabel: "6", layoutBadge: "3×2", description: "Six-channel production wall" },
  { preset: 7, label: "7 Screens", shortLabel: "7", layoutBadge: "1+6", description: "Wide hero viewport + 6 auxiliary feeds" },
  { preset: 8, label: "8 Screens", shortLabel: "8", layoutBadge: "4×2", description: "Eight-channel multi-DCC wall" },
  { preset: 16, label: "16 Screens", shortLabel: "16", layoutBadge: "4×4", description: "Sixteen-channel farm monitor wall" },
  { preset: 24, label: "24 Screens", shortLabel: "24", layoutBadge: "6×4", description: "Twenty-four-channel pipeline wall" },
];

export interface AgentViewportBoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface AgentViewportNormalizedRegion {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface AgentMonitorGridCell {
  readonly slotIndex: number;
  readonly colStart: number;
  readonly colSpan: number;
  readonly rowStart: number;
  readonly rowSpan: number;
  readonly hero?: boolean;
}

export interface AgentMonitorGridLayout {
  readonly slotCount: AgentResolvedSlotCount;
  readonly cols: number;
  readonly rows: number;
  readonly templateColumns: string;
  readonly templateRows: string;
  readonly cells: readonly AgentMonitorGridCell[];
  readonly maxFps: number;
  readonly captureMaxWidth: number;
}

export const AGENT_VIEWPORT_MIN_ZOOM = 0.25;
export const AGENT_VIEWPORT_MAX_ZOOM = 5.0;

function uniformCells(cols: number, rows: number, count: number): AgentMonitorGridCell[] {
  const cells: AgentMonitorGridCell[] = [];
  for (let i = 0; i < count; i++) {
    cells.push({
      slotIndex: i,
      colStart: (i % cols) + 1,
      colSpan: 1,
      rowStart: Math.floor(i / cols) + 1,
      rowSpan: 1,
    });
  }
  return cells;
}

/**
 * Resolves exact zero-hole CSS Grid placement and per-tile capture budgets for
 * `auto | 1 | 2 | 4 | 5 | 6 | 7 | 8 | 16 | 24` monitor walls in both landscape and portrait.
 */
export function resolveMonitorGridLayout(
  preset: AgentViewportGridPreset,
  connectedCount: number,
  containerWidth = 1280,
  containerHeight = 720,
): AgentMonitorGridLayout {
  const slotCount: AgentResolvedSlotCount =
    preset === "auto"
      ? connectedCount <= 1
        ? 1
        : connectedCount <= 2
          ? 2
          : connectedCount <= 4
            ? 4
            : connectedCount === 5
              ? 5
              : connectedCount === 6
                ? 6
                : connectedCount === 7
                  ? 7
                  : connectedCount <= 8
                    ? 8
                    : connectedCount <= 16
                      ? 16
                      : 24
      : preset;

  const portrait =
    containerWidth > 0 && containerHeight > 0 && containerHeight > containerWidth * 1.15;

  switch (slotCount) {
    case 1:
      return {
        slotCount: 1,
        cols: 1,
        rows: 1,
        templateColumns: "1fr",
        templateRows: "1fr",
        cells: uniformCells(1, 1, 1),
        maxFps: 60,
        captureMaxWidth: 1080,
      };
    case 2: {
      const cols = portrait ? 1 : 2;
      const rows = portrait ? 2 : 1;
      return {
        slotCount: 2,
        cols,
        rows,
        templateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        templateRows: `repeat(${rows}, minmax(0, 1fr))`,
        cells: uniformCells(cols, rows, 2),
        maxFps: 30,
        captureMaxWidth: 960,
      };
    }
    case 4:
      return {
        slotCount: 4,
        cols: 2,
        rows: 2,
        templateColumns: "repeat(2, minmax(0, 1fr))",
        templateRows: "repeat(2, minmax(0, 1fr))",
        cells: uniformCells(2, 2, 4),
        maxFps: 20,
        captureMaxWidth: 680,
      };
    case 5:
      return portrait
        ? {
            slotCount: 5,
            cols: 2,
            rows: 3,
            templateColumns: "repeat(2, minmax(0, 1fr))",
            templateRows: "1.4fr 1fr 1fr",
            cells: [
              { slotIndex: 0, colStart: 1, colSpan: 2, rowStart: 1, rowSpan: 1, hero: true },
              { slotIndex: 1, colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
              { slotIndex: 2, colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
              { slotIndex: 3, colStart: 1, colSpan: 1, rowStart: 3, rowSpan: 1 },
              { slotIndex: 4, colStart: 2, colSpan: 1, rowStart: 3, rowSpan: 1 },
            ],
            maxFps: 18,
            captureMaxWidth: 640,
          }
        : {
            slotCount: 5,
            cols: 3,
            rows: 2,
            templateColumns: "1.8fr 1fr 1fr",
            templateRows: "repeat(2, minmax(0, 1fr))",
            cells: [
              { slotIndex: 0, colStart: 1, colSpan: 1, rowStart: 1, rowSpan: 2, hero: true },
              { slotIndex: 1, colStart: 2, colSpan: 1, rowStart: 1, rowSpan: 1 },
              { slotIndex: 2, colStart: 3, colSpan: 1, rowStart: 1, rowSpan: 1 },
              { slotIndex: 3, colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
              { slotIndex: 4, colStart: 3, colSpan: 1, rowStart: 2, rowSpan: 1 },
            ],
            maxFps: 18,
            captureMaxWidth: 640,
          };
    case 6: {
      const cols = portrait ? 2 : 3;
      const rows = portrait ? 3 : 2;
      return {
        slotCount: 6,
        cols,
        rows,
        templateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        templateRows: `repeat(${rows}, minmax(0, 1fr))`,
        cells: uniformCells(cols, rows, 6),
        maxFps: 15,
        captureMaxWidth: 560,
      };
    }
    case 7:
      return portrait
        ? {
            slotCount: 7,
            cols: 2,
            rows: 4,
            templateColumns: "repeat(2, minmax(0, 1fr))",
            templateRows: "1.35fr 1fr 1fr 1fr",
            cells: [
              { slotIndex: 0, colStart: 1, colSpan: 2, rowStart: 1, rowSpan: 1, hero: true },
              { slotIndex: 1, colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
              { slotIndex: 2, colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
              { slotIndex: 3, colStart: 1, colSpan: 1, rowStart: 3, rowSpan: 1 },
              { slotIndex: 4, colStart: 2, colSpan: 1, rowStart: 3, rowSpan: 1 },
              { slotIndex: 5, colStart: 1, colSpan: 1, rowStart: 4, rowSpan: 1 },
              { slotIndex: 6, colStart: 2, colSpan: 1, rowStart: 4, rowSpan: 1 },
            ],
            maxFps: 14,
            captureMaxWidth: 520,
          }
        : {
            slotCount: 7,
            cols: 4,
            rows: 2,
            templateColumns: "repeat(4, minmax(0, 1fr))",
            templateRows: "repeat(2, minmax(0, 1fr))",
            cells: [
              { slotIndex: 0, colStart: 1, colSpan: 2, rowStart: 1, rowSpan: 1, hero: true },
              { slotIndex: 1, colStart: 3, colSpan: 1, rowStart: 1, rowSpan: 1 },
              { slotIndex: 2, colStart: 4, colSpan: 1, rowStart: 1, rowSpan: 1 },
              { slotIndex: 3, colStart: 1, colSpan: 1, rowStart: 2, rowSpan: 1 },
              { slotIndex: 4, colStart: 2, colSpan: 1, rowStart: 2, rowSpan: 1 },
              { slotIndex: 5, colStart: 3, colSpan: 1, rowStart: 2, rowSpan: 1 },
              { slotIndex: 6, colStart: 4, colSpan: 1, rowStart: 2, rowSpan: 1 },
            ],
            maxFps: 14,
            captureMaxWidth: 520,
          };
    case 8: {
      const cols = portrait ? 2 : 4;
      const rows = portrait ? 4 : 2;
      return {
        slotCount: 8,
        cols,
        rows,
        templateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        templateRows: `repeat(${rows}, minmax(0, 1fr))`,
        cells: uniformCells(cols, rows, 8),
        maxFps: 12,
        captureMaxWidth: 480,
      };
    }
    case 16:
      return {
        slotCount: 16,
        cols: 4,
        rows: 4,
        templateColumns: "repeat(4, minmax(0, 1fr))",
        templateRows: "repeat(4, minmax(0, 1fr))",
        cells: uniformCells(4, 4, 16),
        maxFps: 8,
        captureMaxWidth: 360,
      };
    case 24: {
      const cols = portrait ? 4 : 6;
      const rows = portrait ? 6 : 4;
      return {
        slotCount: 24,
        cols,
        rows,
        templateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        templateRows: `repeat(${rows}, minmax(0, 1fr))`,
        cells: uniformCells(cols, rows, 24),
        maxFps: 6,
        captureMaxWidth: 300,
      };
    }
  }
}

/** Exact painted rectangle of an `object-contain` viewport frame inside its CSS box. */
export function computeRenderedImageRect(
  box: AgentViewportBoxRect,
  naturalWidth: number,
  naturalHeight: number,
): AgentViewportBoxRect {
  if (
    box.width <= 0 || box.height <= 0 ||
    !Number.isFinite(naturalWidth) || !Number.isFinite(naturalHeight) ||
    naturalWidth <= 0 || naturalHeight <= 0
  ) {
    return { ...box };
  }
  const boxRatio = box.width / box.height;
  const imgRatio = naturalWidth / naturalHeight;
  if (imgRatio > boxRatio) {
    const renderedHeight = box.width / imgRatio;
    return { left: box.left, top: box.top + (box.height - renderedHeight) / 2, width: box.width, height: renderedHeight };
  }
  const renderedWidth = box.height * imgRatio;
  return { left: box.left + (box.width - renderedWidth) / 2, top: box.top, width: renderedWidth, height: box.height };
}

/** Maps client pointer coordinates onto `[0..1]` image coordinates inside `imgRect`. */
export function clientPointToImageNormalized(
  clientX: number,
  clientY: number,
  imgRect: AgentViewportBoxRect,
): { nx: number; ny: number } | null {
  if (imgRect.width <= 0 || imgRect.height <= 0) return null;
  return {
    nx: Math.min(1, Math.max(0, (clientX - imgRect.left) / imgRect.width)),
    ny: Math.min(1, Math.max(0, (clientY - imgRect.top) / imgRect.height)),
  };
}

/** Smooth multiplicative wheel zoom with soft 100% snap. */
export function computeWheelZoom(
  currentZoom: number,
  deltaY: number,
  minZoom = AGENT_VIEWPORT_MIN_ZOOM,
  maxZoom = AGENT_VIEWPORT_MAX_ZOOM,
): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return currentZoom;
  const mag = Math.min(1.35, Math.max(0.45, Math.abs(deltaY) / 100));
  const factor = deltaY < 0 ? Math.pow(1.14, mag) : Math.pow(1 / 1.14, mag);
  const clamped = Math.min(maxZoom, Math.max(minZoom, currentZoom * factor));
  if (Math.abs(clamped - 1) < 0.03) return 1;
  return Math.round(clamped * 100) / 100;
}

export function normalizeRegion(roi: AgentViewportNormalizedRegion): AgentViewportNormalizedRegion {
  return {
    x1: Math.min(roi.x1, roi.x2),
    y1: Math.min(roi.y1, roi.y2),
    x2: Math.max(roi.x1, roi.x2),
    y2: Math.max(roi.y1, roi.y2),
  };
}

export function formatChannelNumber(index: number): string {
  return `CH-${String(index + 1).padStart(2, "0")}`;
}
