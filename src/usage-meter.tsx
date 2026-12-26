"use client";

import { memo, type CSSProperties, type ReactNode } from "react";
import { formatPercent } from "./format.js";

export interface AgentUsageRingItem {
  id: string;
  label: string;
  /** Percentage between 0 and 100. */
  percent: number;
  color: string;
}

export interface AgentUsageRingProps {
  items: readonly AgentUsageRingItem[];
  variant?: "concentric" | "segmented";
  size?: number;
  strokeWidth?: number;
  highlightId?: string | null;
  reducedMotion?: boolean;
  center?: ReactNode;
  className?: string;
  ariaLabel?: string;
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function polar(cx: number, cy: number, radius: number, angleDeg: number): [number, number] {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + radius * Math.cos(rad), cy + radius * Math.sin(rad)];
}

function arcPath(cx: number, cy: number, radius: number, startDeg: number, endDeg: number): string {
  const sweep = endDeg - startDeg;
  if (sweep >= 359.99) {
    const [x1, y1] = polar(cx, cy, radius, startDeg);
    const [x2, y2] = polar(cx, cy, radius, startDeg + 180);
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 1 1 ${x2.toFixed(2)} ${y2.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 1 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  const [sx, sy] = polar(cx, cy, radius, startDeg);
  const [ex, ey] = polar(cx, cy, radius, endDeg);
  const large = sweep > 180 ? 1 : 0;
  return `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${large} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`;
}

/** SVG concentric-ring or segmented-arc meter with smooth transitions. */
export const AgentUsageRing = memo(function AgentUsageRing({
  items, variant = "concentric", size = 36, strokeWidth = 3,
  highlightId = null, reducedMotion = false, center, className, ariaLabel = "Usage ring",
}: AgentUsageRingProps) {
  const safeSize = Math.max(16, size);
  const cx = safeSize / 2;
  const cy = safeSize / 2;
  const count = items.length;
  const gap = Math.max(1.5, strokeWidth * 0.55);

  const arcs = items.map((item, index) => {
    const pct = clampPercent(item.percent);
    if (variant === "segmented" && count > 0) {
      const radius = Math.max(3, safeSize / 2 - strokeWidth / 2 - 1);
      const slot = 360 / count;
      const pad = count > 1 ? Math.min(12, slot * 0.14) : 0;
      const start = index * slot + pad / 2;
      const end = (index + 1) * slot - pad / 2;
      return { item, radius, width: strokeWidth, start, end, fillEnd: start + ((end - start) * pct) / 100 };
    }
    const width = count > 2 ? Math.max(1.75, Math.min(strokeWidth, (safeSize * 0.34) / count)) : strokeWidth;
    const radius = Math.max(2.5, safeSize / 2 - width / 2 - 1 - index * (width + gap));
    return { item, radius, width, start: 0, end: 360, fillEnd: (360 * pct) / 100 };
  });

  return <span className={["av-agent-usage-ring", className].filter(Boolean).join(" ")}
    data-variant={variant} data-reduced-motion={reducedMotion ? "true" : undefined}
    style={{ width: safeSize, height: safeSize } as CSSProperties}>
    <svg viewBox={`0 0 ${safeSize} ${safeSize}`} width={safeSize} height={safeSize} role="img" aria-label={ariaLabel}>
      {arcs.map(({ item, radius, width, start, end, fillEnd }) => {
        const dimmed = highlightId !== null && highlightId !== item.id;
        const whole = end - start >= 359.99;
        const pct = clampPercent(item.percent);
        return <g key={item.id} data-ring-id={item.id} style={{
          opacity: dimmed ? 0.28 : 1,
          transition: reducedMotion ? undefined : "opacity 180ms ease",
        }}>
          <path d={arcPath(cx, cy, radius, start, end)} fill="none" stroke="var(--av-agent-ring-track)"
            strokeWidth={width} strokeLinecap={whole ? "butt" : "round"} />
          {pct > 0.3 && (
            <path d={arcPath(cx, cy, radius, start, fillEnd)} fill="none" stroke={item.color}
              strokeWidth={width} strokeLinecap="round" className="av-agent-usage-arc"
              style={reducedMotion ? { transition: "none" } : undefined} />
          )}
        </g>;
      })}
    </svg>
    {center && <span className="av-agent-usage-ring-center">{center}</span>}
  </span>;
});

export interface AgentUsageBarItem {
  id: string;
  label: string;
  /** Percentage between 0 and 100 used as the remaining share. */
  remainingPercent: number;
  /** Optional formatted burn-rate label (e.g. "12K/h"). */
  rateLabel?: string;
  /** Optional bar width percentage (0..100) for rate mode. */
  ratePercent?: number;
  color: string;
}

export interface AgentUsageBarsProps {
  items: readonly AgentUsageBarItem[];
  mode?: "remaining" | "rate";
  onToggleMode?: () => void;
  showValues?: boolean;
  reducedMotion?: boolean;
  className?: string;
  labels?: Partial<{ remaining: string; rate: string; toggleHint: string }>;
}

/** Stacked horizontal bars supporting toggle between remaining percentage and burn rate. */
export const AgentUsageBars = memo(function AgentUsageBars({
  items, mode = "remaining", onToggleMode, showValues = true,
  reducedMotion = false, className, labels: overrides,
}: AgentUsageBarsProps) {
  const labels = {
    remaining: "Remaining",
    rate: "Burn rate",
    toggleHint: "Switch between remaining quota and burn rate",
    ...overrides,
  };
  return <div className={["av-agent-usage-bars", className].filter(Boolean).join(" ")} data-mode={mode}>
    {onToggleMode && (
      <button type="button" className="av-agent-usage-mode" onClick={onToggleMode}
        title={labels.toggleHint} aria-label={labels.toggleHint}>
        {mode === "remaining" ? labels.remaining : labels.rate}
      </button>
    )}
    <div className="av-agent-usage-bar-list">
      {items.map((item) => {
        const pct = clampPercent(mode === "remaining" ? item.remainingPercent : (item.ratePercent ?? item.remainingPercent));
        const readout = mode === "remaining" ? formatPercent(item.remainingPercent) : (item.rateLabel ?? formatPercent(pct));
        return <div key={item.id} className="av-agent-usage-bar-row" data-bar-id={item.id}>
          <div className="av-agent-usage-bar-head">
            <span>{item.label}</span>
            {showValues && <span className="av-agent-usage-bar-value">{readout}</span>}
          </div>
          <div className="av-agent-usage-bar-track" role="meter" aria-label={item.label}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
            <span className="av-agent-usage-bar-fill" style={{
              width: `${pct}%`,
              background: item.color,
              transition: reducedMotion ? "none" : undefined,
            }} />
          </div>
        </div>;
      })}
    </div>
  </div>;
});

export interface AgentSparklineProps {
  points: readonly number[];
  variant?: "bars" | "line";
  width?: number;
  height?: number;
  color?: string;
  highlightIndex?: number | null;
  label?: string;
  className?: string;
}

/** Compact SVG bar or polyline sparkline for recent usage history. */
export const AgentSparkline = memo(function AgentSparkline({
  points, variant = "bars", width = 140, height = 36,
  color = "var(--av-agent-link)", highlightIndex = null, label = "Usage sparkline", className,
}: AgentSparklineProps) {
  const safePoints = points.map((value) => (Number.isFinite(value) && value > 0 ? value : 0));
  const max = Math.max(1, ...safePoints);
  const w = Math.max(24, width);
  const h = Math.max(12, height);
  const count = safePoints.length;

  if (count === 0) {
    return <svg className={["av-agent-sparkline", className].filter(Boolean).join(" ")}
      viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label} />;
  }

  if (variant === "line") {
    const step = count > 1 ? (w - 4) / (count - 1) : 0;
    const coords = safePoints.map((value, idx) => {
      const x = count > 1 ? 2 + idx * step : w / 2;
      const y = h - 3 - (value / max) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return <svg className={["av-agent-sparkline", className].filter(Boolean).join(" ")}
      data-variant="line" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}>
      <polyline fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round"
        strokeLinejoin="round" points={coords.join(" ")} />
      {highlightIndex !== null && highlightIndex >= 0 && highlightIndex < count && (() => {
        const [hx, hy] = coords[highlightIndex].split(",").map(Number);
        return <circle cx={hx} cy={hy} r={2.5} fill={color} />;
      })()}
    </svg>;
  }

  const gap = Math.min(2.5, w / (count * 3.5));
  const barWidth = Math.max(2, (w - gap * (count - 1)) / count);
  const peakIndex = highlightIndex ?? safePoints.reduce((best, value, idx) => (value > safePoints[best] ? idx : best), 0);
  return <svg className={["av-agent-sparkline", className].filter(Boolean).join(" ")}
    data-variant="bars" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}>
    {safePoints.map((value, idx) => {
      const barH = value > 0 ? Math.max(2.5, (value / max) * (h - 2)) : 1.5;
      const x = idx * (barWidth + gap);
      const y = h - barH;
      const isPeak = idx === peakIndex && value > 0;
      const opacity = highlightIndex !== null
        ? (idx === highlightIndex ? 0.95 : 0.34)
        : (isPeak ? 0.92 : value > 0 ? 0.44 : 0.16);
      return <rect key={idx} x={x.toFixed(1)} y={y.toFixed(1)} width={barWidth.toFixed(1)} height={barH.toFixed(1)}
        rx={1.5} fill={color} opacity={opacity} />;
    })}
  </svg>;
});
