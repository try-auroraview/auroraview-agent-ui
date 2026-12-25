"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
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
export function AgentStatPanel({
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
    {pending && <span className="av-agent-stat-panel-wash" aria-hidden="true" />}
  </section>;
}

export interface AgentHeatmapDay {
  /** ISO date string, e.g. `2026-12-25`. */
  date: string;
  /** Primary intensity metric (e.g. total tokens). */
  value: number;
  sessions?: number;
  costUsd?: number;
}

export interface AgentHeatmapCalendarProps {
  days: readonly AgentHeatmapDay[];
  selectedDate?: string | null;
  onSelectDate?: (date: string | null) => void;
  maxWeeks?: number;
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

/** Responsive activity heatmap adapting displayed week count via ResizeObserver. */
export function AgentHeatmapCalendar({
  days, selectedDate = null, onSelectDate, maxWeeks = 53, className, labels: overrides,
}: AgentHeatmapCalendarProps) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [hovered, setHovered] = useState<AgentHeatmapDay | null>(null);
  const labels = {
    empty: "No activity recorded",
    less: "Less",
    more: "More",
    sessions: "sessions",
    tokens: "tokens",
    clear: "Clear day filter",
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

  const cappedMax = Math.max(12, Math.min(53, maxWeeks));
  const weekCount = width > 0 ? Math.max(12, Math.min(cappedMax, Math.floor(width / 14))) : Math.min(20, cappedMax);

  const visibleDays = useMemo(() => {
    const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
    const maxCells = weekCount * 7;
    return sorted.length > maxCells ? sorted.slice(sorted.length - maxCells) : sorted;
  }, [days, weekCount]);

  const weeks = useMemo(() => {
    const columns: AgentHeatmapDay[][] = [];
    for (let i = 0; i < visibleDays.length; i += 7) {
      columns.push(visibleDays.slice(i, i + 7));
    }
    return columns;
  }, [visibleDays]);

  const thresholds = useMemo(() => quartileThresholds(visibleDays.map((day) => day.value)), [visibleDays]);
  const focused = hovered ?? (selectedDate ? visibleDays.find((day) => day.date === selectedDate) ?? null : null);

  if (visibleDays.length === 0) {
    return <div className={["av-agent-heatmap", className].filter(Boolean).join(" ")} ref={setHost}>
      <p className="av-agent-heatmap-empty">{labels.empty}</p>
    </div>;
  }

  return <div className={["av-agent-heatmap", className].filter(Boolean).join(" ")} ref={setHost}
    data-weeks={weeks.length}>
    <div className="av-agent-heatmap-grid" role="grid" aria-label="Activity heatmap">
      {weeks.map((week, wIndex) => (
        <div key={wIndex} className="av-agent-heatmap-col" role="row">
          {week.map((day) => {
            const level = levelFor(day.value, thresholds);
            const selected = selectedDate === day.date;
            return <button key={day.date} type="button" role="gridcell" className="av-agent-heatmap-cell"
              data-date={day.date} data-level={level} data-selected={selected ? "true" : "false"}
              aria-pressed={selected}
              aria-label={`${day.date}: ${formatTokens(day.value)} ${labels.tokens}`}
              onMouseEnter={() => setHovered(day)} onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(day)} onBlur={() => setHovered(null)}
              onClick={() => onSelectDate?.(selected ? null : day.date)} />;
          })}
        </div>
      ))}
    </div>
    <footer className="av-agent-heatmap-footer">
      <div className="av-agent-heatmap-readout" role="status">
        {focused ? (
          <>
            <strong>{focused.date}</strong>
            <span>{formatTokens(focused.value)} {labels.tokens}</span>
            {focused.sessions !== undefined && <span>{focused.sessions} {labels.sessions}</span>}
            {focused.costUsd !== undefined && <span>{formatCurrency(focused.costUsd)}</span>}
            {selectedDate && onSelectDate && (
              <button type="button" className="av-agent-heatmap-clear" onClick={() => onSelectDate(null)}>
                {labels.clear}
              </button>
            )}
          </>
        ) : (
          <span className="av-agent-heatmap-legend">
            <span>{labels.less}</span>
            {[0, 1, 2, 3, 4].map((level) => (
              <i key={level} className="av-agent-heatmap-swatch" data-level={level} aria-hidden="true" />
            ))}
            <span>{labels.more}</span>
          </span>
        )}
      </div>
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
export function AgentUsageBreakdown({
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
}
