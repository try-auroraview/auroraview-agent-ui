"use client";

import { memo, useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { formatCurrency, formatTokens } from "./format.js";

export interface AgentStatPanelProps {
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  /** Shows a subtle wash overlay while keeping existing data mounted to avoid flicker. */
  pending?: boolean;
  className?: string;
  children: ReactNode;
}

/** Analytics card frame supporting non-flickering pending-wash filter updates. */
export const AgentStatPanel = memo(function AgentStatPanel({
  title, meta, actions, pending = false, className, children,
}: AgentStatPanelProps) {
  return <section className={["av-agent-stat-panel", className].filter(Boolean).join(" ")}
    data-pending={pending ? "true" : "false"} aria-busy={pending}>
    <header className="av-agent-stat-panel-header">
      <div className="av-agent-stat-panel-title">
        <strong>{title}</strong>
        {meta && <span>{meta}</span>}
      </div>
      {actions && <div className="av-agent-stat-panel-actions">{actions}</div>}
    </header>
    <div className="av-agent-stat-panel-body">{children}</div>
    {pending && <span className="av-agent-stat-panel-wash-clip" aria-hidden="true">
      <span className="av-agent-stat-panel-wash" />
    </span>}
  </section>;
});

export interface AgentHeatmapDay {
  /** ISO date string, e.g. `2026-12-25`. */
  date: string;
  /** Primary intensity metric (e.g. total tokens). */
  value: number;
  sessions?: number;
  costUsd?: number;
}

export interface AgentHeatmapMonthLabel {
  colIndex: number;
  label: string;
}

export interface AgentHeatmapCalendarLayout {
  weeks: ReadonlyArray<ReadonlyArray<AgentHeatmapDay | null>>;
  months: readonly AgentHeatmapMonthLabel[];
}

export interface AgentHeatmapCalloutPosition {
  placement: "top" | "bottom";
  align: "start" | "center" | "end";
  anchorX: number;
  anchorY: number;
}

export interface AgentHeatmapCalendarProps {
  days: readonly AgentHeatmapDay[];
  selectedDate?: string | null;
  onSelectDate?: (date: string | null) => void;
  maxWeeks?: number;
  /** Starting weekday for each 7-row column (`"mon"` default). */
  weekStartsOn?: "mon" | "sun";
  /** Renders subtle month headers and Mon/Wed/Fri weekday cues. */
  showLabels?: boolean;
  className?: string;
  labels?: Partial<{
    empty: string;
    less: string;
    more: string;
    sessions: string;
    tokens: string;
    clear: string;
  }>;
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MON_WEEKDAYS = ["Mon", "", "Wed", "", "Fri", "", ""];
const SUN_WEEKDAYS = ["Sun", "", "Tue", "", "Thu", "", ""];
const CELL_SIZE = 11;
const CELL_GAP = 3;
const CELL_PITCH = CELL_SIZE + CELL_GAP;
const GRID_PAD_X = 6;
const GRID_PAD_Y = 5;
const WEEKDAY_RAIL_WIDTH = 28;

function parseIsoUtc(date: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month, day));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function weekdayOffset(date: Date, weekStartsOn: "mon" | "sun"): number {
  const utcDay = date.getUTCDay();
  return weekStartsOn === "mon" ? (utcDay + 6) % 7 : utcDay;
}

/**
 * Aligns daily entries onto real calendar week columns (`weeks[col][row]`) with
 * leading/trailing null pads and collision-free month header positions.
 */
export function buildCalendarWeeks(
  days: readonly AgentHeatmapDay[],
  maxWeeks: number,
  weekStartsOn: "mon" | "sun" = "mon",
): AgentHeatmapCalendarLayout {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return { weeks: [], months: [] };

  const byIso = new Map<string, AgentHeatmapDay>();
  const dated: Array<{ day: AgentHeatmapDay; utc: Date }> = [];
  for (const item of sorted) {
    byIso.set(item.date.slice(0, 10), item);
    const utc = parseIsoUtc(item.date);
    if (utc) dated.push({ day: item, utc });
  }

  // Fallback for non-ISO synthetic date keys.
  if (dated.length === 0) {
    const capped = sorted.slice(-Math.max(1, maxWeeks) * 7);
    const weeks: Array<Array<AgentHeatmapDay | null>> = [];
    for (let i = 0; i < capped.length; i += 7) {
      const col: Array<AgentHeatmapDay | null> = capped.slice(i, i + 7);
      while (col.length < 7) col.push(null);
      weeks.push(col);
    }
    return { weeks, months: [] };
  }

  const lastUtc = dated[dated.length - 1].utc;
  const firstUtc = dated[0].utc;
  const firstWeekStart = new Date(firstUtc.getTime() - weekdayOffset(firstUtc, weekStartsOn) * 86_400_000);
  const lastWeekStart = new Date(lastUtc.getTime() - weekdayOffset(lastUtc, weekStartsOn) * 86_400_000);

  const totalSpanWeeks = Math.floor((lastWeekStart.getTime() - firstWeekStart.getTime()) / (7 * 86_400_000)) + 1;
  const clampedWeeks = Math.max(1, Math.min(maxWeeks, totalSpanWeeks));
  const startWeek = new Date(lastWeekStart.getTime() - (clampedWeeks - 1) * 7 * 86_400_000);

  const weeks: Array<Array<AgentHeatmapDay | null>> = [];
  const months: AgentHeatmapMonthLabel[] = [];
  let lastMonth = -1;
  let lastLabelCol = -4;

  for (let col = 0; col < clampedWeeks; col++) {
    const column: Array<AgentHeatmapDay | null> = [];
    let firstRealInCol: Date | null = null;
    for (let row = 0; row < 7; row++) {
      const current = new Date(startWeek.getTime() + (col * 7 + row) * 86_400_000);
      const iso = current.toISOString().slice(0, 10);
      const entry = byIso.get(iso) ?? null;
      if (entry && !firstRealInCol) firstRealInCol = current;
      column.push(entry);
    }
    weeks.push(column);
    if (firstRealInCol) {
      const m = firstRealInCol.getUTCMonth();
      if (m !== lastMonth && col - lastLabelCol >= 2) {
        months.push({ colIndex: col, label: SHORT_MONTHS[m] });
        lastMonth = m;
        lastLabelCol = col;
      }
    }
  }
  return { weeks, months };
}

/**
 * Computes auto-flipped (top/bottom) and edge-clamped (start/center/end) callout
 * coordinates relative to the heatmap grid so corner/edge clicks never clip.
 */
export function resolveHeatmapCalloutPosition(
  colIndex: number,
  rowIndex: number,
  totalCols: number,
  railWidth: number,
): AgentHeatmapCalloutPosition {
  const placement: "top" | "bottom" = rowIndex <= 1 ? "bottom" : "top";
  const align: "start" | "center" | "end" =
    colIndex <= 2 ? "start" : colIndex >= Math.max(0, totalCols - 3) ? "end" : "center";
  const anchorX = railWidth + GRID_PAD_X + colIndex * CELL_PITCH + CELL_SIZE / 2;
  const anchorY = GRID_PAD_Y + rowIndex * CELL_PITCH + (placement === "bottom" ? CELL_SIZE : 0);
  return { placement, align, anchorX, anchorY };
}

function quartileThresholds(values: number[]): [number, number, number] {
  const positive = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (positive.length === 0) return [1, 2, 3];
  const pick = (ratio: number) => positive[Math.min(positive.length - 1, Math.floor(positive.length * ratio))];
  return [pick(0.25), pick(0.5), pick(0.75)];
}

function levelFor(value: number, [q1, q2, q3]: [number, number, number]): 0 | 1 | 2 | 3 | 4 {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value <= q1) return 1;
  if (value <= q2) return 2;
  if (value <= q3) return 3;
  return 4;
}

interface ActiveCellRef {
  day: AgentHeatmapDay;
  colIndex: number;
  rowIndex: number;
}

interface HeatmapGridProps {
  weeks: ReadonlyArray<ReadonlyArray<AgentHeatmapDay | null>>;
  thresholds: [number, number, number];
  selectedDate: string | null;
  tokenLabel: string;
  onHoverCell: (cell: ActiveCellRef | null) => void;
  onSelectCell: (day: AgentHeatmapDay, selected: boolean) => void;
}

const HeatmapGrid = memo(function HeatmapGrid({
  weeks, thresholds, selectedDate, tokenLabel, onHoverCell, onSelectCell,
}: HeatmapGridProps) {
  return <div className="av-agent-heatmap-grid" role="grid" aria-label="Activity heatmap">
    {weeks.map((week, colIndex) => (
      <div key={colIndex} className="av-agent-heatmap-col" role="row">
        {week.map((day, rowIndex) => {
          if (!day) {
            return <span key={`pad-${colIndex}-${rowIndex}`} className="av-agent-heatmap-pad" aria-hidden="true" />;
          }
          const level = levelFor(day.value, thresholds);
          const selected = selectedDate === day.date;
          return <button key={day.date} type="button" role="gridcell" className="av-agent-heatmap-cell"
            data-date={day.date} data-level={level} data-selected={selected ? "true" : "false"}
            aria-pressed={selected}
            aria-label={`${day.date}: ${formatTokens(day.value)} ${tokenLabel}`}
            onMouseEnter={() => onHoverCell({ day, colIndex, rowIndex })}
            onMouseLeave={() => onHoverCell(null)}
            onFocus={() => onHoverCell({ day, colIndex, rowIndex })}
            onBlur={() => onHoverCell(null)}
            onClick={() => onSelectCell(day, selected)} />;
        })}
      </div>
    ))}
  </div>;
});

/** Responsive activity heatmap with calendar week alignment, edge-safe selection rings, and auto-clamped callout. */
export function AgentHeatmapCalendar({
  days, selectedDate = null, onSelectDate, maxWeeks = 53,
  weekStartsOn = "mon", showLabels = true, className, labels: overrides,
}: AgentHeatmapCalendarProps) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<ActiveCellRef | null>(null);
  const labels = {
    empty: "No activity recorded",
    less: "Less",
    more: "More",
    sessions: "sessions",
    tokens: "tokens",
    clear: "Clear",
    ...overrides,
  };

  useEffect(() => {
    if (!host || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, [host]);

  const railWidth = showLabels ? WEEKDAY_RAIL_WIDTH : 0;
  const cappedMax = Math.max(8, Math.min(53, maxWeeks));
  const usableWidth = Math.max(0, width - railWidth - GRID_PAD_X * 2);
  const weekCount = width > 0
    ? Math.max(8, Math.min(cappedMax, Math.floor((usableWidth + CELL_GAP) / CELL_PITCH)))
    : Math.min(20, cappedMax);

  const layout = useMemo(
    () => buildCalendarWeeks(days, weekCount, weekStartsOn),
    [days, weekCount, weekStartsOn],
  );

  const visibleValues = useMemo(() => {
    const out: number[] = [];
    for (const week of layout.weeks) {
      for (const day of week) {
        if (day) out.push(day.value);
      }
    }
    return out;
  }, [layout.weeks]);

  const thresholds = useMemo(() => quartileThresholds(visibleValues), [visibleValues]);

  const selectedRef = useMemo<ActiveCellRef | null>(() => {
    if (!selectedDate) return null;
    for (let colIndex = 0; colIndex < layout.weeks.length; colIndex++) {
      const week = layout.weeks[colIndex];
      for (let rowIndex = 0; rowIndex < week.length; rowIndex++) {
        const day = week[rowIndex];
        if (day && day.date === selectedDate) {
          return { day, colIndex, rowIndex };
        }
      }
    }
    return null;
  }, [layout.weeks, selectedDate]);

  const handleSelectCell = useCallback((day: AgentHeatmapDay, selected: boolean) => {
    onSelectDate?.(selected ? null : day.date);
  }, [onSelectDate]);

  if (visibleValues.length === 0) {
    return <div className={["av-agent-heatmap", className].filter(Boolean).join(" ")} ref={setHost}>
      <p className="av-agent-heatmap-empty">{labels.empty}</p>
    </div>;
  }

  const active = hovered ?? selectedRef;
  const callout = active
    ? resolveHeatmapCalloutPosition(active.colIndex, active.rowIndex, layout.weeks.length, railWidth)
    : null;
  const weekdayLabels = weekStartsOn === "mon" ? MON_WEEKDAYS : SUN_WEEKDAYS;

  return <div className={["av-agent-heatmap", className].filter(Boolean).join(" ")} ref={setHost}
    data-weeks={layout.weeks.length}>
    {showLabels && layout.months.length > 0 && (
      <div className="av-agent-heatmap-months" style={{ paddingInlineStart: railWidth + GRID_PAD_X }} aria-hidden="true">
        {layout.months.map((m) => (
          <span key={`${m.colIndex}-${m.label}`} className="av-agent-heatmap-month"
            style={{ left: `${railWidth + GRID_PAD_X + m.colIndex * CELL_PITCH}px` }}>
            {m.label}
          </span>
        ))}
      </div>
    )}
    <div className="av-agent-heatmap-stage">
      <div className="av-agent-heatmap-body">
        {showLabels && (
          <div className="av-agent-heatmap-weekdays" aria-hidden="true">
            {weekdayLabels.map((text, idx) => (
              <span key={idx} className="av-agent-heatmap-weekday">{text}</span>
            ))}
          </div>
        )}
        <div className="av-agent-heatmap-scroll">
          <HeatmapGrid
            weeks={layout.weeks}
            thresholds={thresholds}
            selectedDate={selectedDate}
            tokenLabel={labels.tokens}
            onHoverCell={setHovered}
            onSelectCell={handleSelectCell}
          />
        </div>
      </div>
      {active && callout && (
        <div className="av-agent-heatmap-popover" role="status"
          data-placement={callout.placement} data-align={callout.align}
          style={{
            "--av-hm-x": `${callout.anchorX}px`,
            "--av-hm-y": `${callout.anchorY}px`,
          } as CSSProperties}>
          <strong>{active.day.date}</strong>
          <span>{formatTokens(active.day.value)} {labels.tokens}</span>
          {active.day.sessions !== undefined && <span>{active.day.sessions} {labels.sessions}</span>}
          {active.day.costUsd !== undefined && <span>{formatCurrency(active.day.costUsd)}</span>}
        </div>
      )}
    </div>
    <footer className="av-agent-heatmap-footer">
      <span className="av-agent-heatmap-legend">
        <span>{labels.less}</span>
        {[0, 1, 2, 3, 4].map((level) => (
          <i key={level} className="av-agent-heatmap-swatch" data-level={level} aria-hidden="true" />
        ))}
        <span>{labels.more}</span>
      </span>
      {selectedRef && (
        <div className="av-agent-heatmap-readout">
          <strong>{selectedRef.day.date}</strong>
          <span>{formatTokens(selectedRef.day.value)}</span>
          {onSelectDate && (
            <button type="button" className="av-agent-heatmap-clear" onClick={() => onSelectDate(null)}>
              {labels.clear}
            </button>
          )}
        </div>
      )}
    </footer>
  </div>;
}

export interface AgentUsageBreakdownItem {
  id: string;
  label: string;
  value: number;
  color: string;
  detail?: string;
}

export interface AgentUsageBreakdownProps {
  items: readonly AgentUsageBreakdownItem[];
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  formatValue?: (value: number) => string;
  className?: string;
}

/** Stacked horizontal share bar paired with interactive breakdown legend rows. */
export const AgentUsageBreakdown = memo(function AgentUsageBreakdown({
  items, selectedId = null, onSelect, formatValue = formatTokens, className,
}: AgentUsageBreakdownProps) {
  const total = Math.max(0, items.reduce((sum, item) => sum + (Number.isFinite(item.value) && item.value > 0 ? item.value : 0), 0));
  return <div className={["av-agent-breakdown", className].filter(Boolean).join(" ")}>
    <div className="av-agent-breakdown-bar" role="img" aria-label="Usage share breakdown">
      {items.map((item) => {
        const safe = Number.isFinite(item.value) && item.value > 0 ? item.value : 0;
        const share = total > 0 ? (safe / total) * 100 : 0;
        if (share <= 0) return null;
        const dimmed = selectedId !== null && selectedId !== item.id;
        return <span key={item.id} className="av-agent-breakdown-segment"
          style={{ width: `${share}%`, background: item.color, opacity: dimmed ? 0.3 : 1 }} />;
      })}
    </div>
    <ul className="av-agent-breakdown-legend">
      {items.map((item) => {
        const safe = Number.isFinite(item.value) && item.value > 0 ? item.value : 0;
        const share = total > 0 ? Math.round((safe / total) * 100) : 0;
        const active = selectedId === item.id;
        return <li key={item.id}>
          <button type="button" className="av-agent-breakdown-row" data-selected={active ? "true" : "false"}
            aria-pressed={active} onClick={() => onSelect?.(active ? null : item.id)}>
            <span className="av-agent-breakdown-dot" style={{ background: item.color }} aria-hidden="true" />
            <span className="av-agent-breakdown-label">{item.label}</span>
            {item.detail && <span className="av-agent-breakdown-detail">{item.detail}</span>}
            <span className="av-agent-breakdown-value">{formatValue(safe)} ({share}%)</span>
          </button>
        </li>;
      })}
    </ul>
  </div>;
});
