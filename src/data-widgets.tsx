"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type UIEvent,
} from "react";

/* -------------------------------------------------------------------------- */
/* Shared Formatting Helpers                                                  */
/* -------------------------------------------------------------------------- */

const CHART_SERIES_COLORS = [
  "var(--av-agent-link, #7cb4ff)",
  "var(--av-agent-role-lead, #16b9e6)",
  "var(--av-agent-role-rig, #8b5cf6)",
  "var(--av-agent-success, #34d399)",
  "var(--av-agent-role-param, #f59e0b)",
  "var(--av-agent-role-lookdev, #f97316)",
  "var(--av-agent-role-code, #ec4899)",
  "var(--av-agent-role-anim, #f43f5e)",
] as const;

function formatNumericValue(value: number, unit?: string): string {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.abs(value) >= 100 || Number.isInteger(value)
    ? Math.round(value * 100) / 100
    : Number(value.toFixed(2));
  const formatted = rounded.toLocaleString("en-US");
  if (!unit) return formatted;
  return unit.startsWith("%") ? `${formatted}${unit}` : `${formatted} ${unit}`;
}

function getSeriesColor(datum: AgentChartDatum, index: number): string {
  return datum.color ?? CHART_SERIES_COLORS[index % CHART_SERIES_COLORS.length];
}

/* -------------------------------------------------------------------------- */
/* 1. AgentMetricGrid                                                         */
/* -------------------------------------------------------------------------- */

export type AgentMetricDeltaTone = "positive" | "negative" | "neutral";

export interface AgentMetricItem {
  id: string;
  label: string;
  value: string | number;
  delta?: string;
  deltaTone?: AgentMetricDeltaTone;
  subtitle?: string;
  sparkline?: readonly number[];
  accent?: string;
}

export interface AgentMetricGridProps {
  items: readonly AgentMetricItem[];
  columns?: 2 | 3 | 4;
  onSelectMetric?: (item: AgentMetricItem) => void;
  className?: string;
}

function buildSparklineGeometry(values: readonly number[]): {
  polylinePoints: string;
  areaPoints: string;
  lastX: number;
  lastY: number;
} | null {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length < 2) return null;

  const width = 96;
  const height = 28;
  const padX = 2;
  const padY = 4;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const span = max - min;

  const coords = finite.map((val, idx) => {
    const x = padX + (idx / (finite.length - 1)) * innerW;
    const y = span === 0 ? height / 2 : padY + (1 - (val - min) / span) * innerH;
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
  });

  const polylinePoints = coords.map((pt) => `${pt.x},${pt.y}`).join(" ");
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPoints = `${first.x},${height} ${polylinePoints} ${last.x},${height}`;

  return {
    polylinePoints,
    areaPoints,
    lastX: last.x,
    lastY: last.y,
  };
}

/** Responsive KPI metric card grid with inline SVG sparklines and semantic delta pills. */
export function AgentMetricGrid({
  items,
  columns,
  onSelectMetric,
  className,
}: AgentMetricGridProps) {
  return (
    <div
      className={["av-agent-metric-grid", className].filter(Boolean).join(" ")}
      data-columns={columns ? String(columns) : undefined}
    >
      {items.map((item) => {
        const spark = item.sparkline ? buildSparklineGeometry(item.sparkline) : null;
        const tone: AgentMetricDeltaTone = item.deltaTone ?? "neutral";
        const displayValue = typeof item.value === "number"
          ? item.value.toLocaleString("en-US")
          : item.value;
        const cardStyle = item.accent
          ? ({ "--av-agent-metric-accent": item.accent } as CSSProperties)
          : undefined;

        const body = (
          <>
            <div className="av-agent-metric-top">
              <span className="av-agent-metric-label">{item.label}</span>
              {item.delta !== undefined && (
                <span className="av-agent-metric-delta" data-tone={tone}>
                  {item.delta}
                </span>
              )}
            </div>
            <div className="av-agent-metric-main">
              <span className="av-agent-metric-value">{displayValue}</span>
              {spark && (
                <svg
                  className="av-agent-metric-sparkline"
                  viewBox="0 0 96 28"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <polygon
                    className="av-agent-metric-spark-area"
                    points={spark.areaPoints}
                  />
                  <polyline
                    className="av-agent-metric-spark-line"
                    points={spark.polylinePoints}
                  />
                  <circle
                    className="av-agent-metric-spark-dot"
                    cx={spark.lastX}
                    cy={spark.lastY}
                    r={2.2}
                  />
                </svg>
              )}
            </div>
            {item.subtitle && (
              <div className="av-agent-metric-subtitle">{item.subtitle}</div>
            )}
          </>
        );

        if (onSelectMetric) {
          return (
            <button
              key={item.id}
              type="button"
              className="av-agent-metric-card"
              data-interactive="true"
              data-metric-id={item.id}
              style={cardStyle}
              onClick={() => onSelectMetric(item)}
            >
              {body}
            </button>
          );
        }

        return (
          <div
            key={item.id}
            className="av-agent-metric-card"
            data-metric-id={item.id}
            style={cardStyle}
          >
            {body}
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentChartCard                                                          */
/* -------------------------------------------------------------------------- */

export type AgentChartKind = "bar" | "line" | "donut";

export interface AgentChartDatum {
  id: string;
  label: string;
  value: number;
  color?: string;
  meta?: string;
}

export interface AgentChartThreshold {
  value: number;
  label?: string;
}

export interface AgentChartCardLabels {
  bar: string;
  line: string;
  donut: string;
  kindSwitchLabel: string;
  exportCsv: string;
  exportJson: string;
  total: string;
  empty: string;
}

const DEFAULT_CHART_LABELS: AgentChartCardLabels = {
  bar: "Bar",
  line: "Line",
  donut: "Donut",
  kindSwitchLabel: "Chart type",
  exportCsv: "CSV",
  exportJson: "JSON",
  total: "Total",
  empty: "No chart data",
};

export interface AgentChartCardProps {
  title: string;
  subtitle?: string;
  data: readonly AgentChartDatum[];
  kind?: AgentChartKind;
  defaultKind?: AgentChartKind;
  allowKindSwitch?: boolean;
  unit?: string;
  threshold?: AgentChartThreshold;
  onKindChange?: (kind: AgentChartKind) => void;
  onSelectDatum?: (datum: AgentChartDatum) => void;
  onExport?: (format: "csv" | "json") => void;
  labels?: Partial<AgentChartCardLabels>;
  className?: string;
}

/** Accessible SVG Bar, Line, and Donut chart card with kind switch, threshold rule, and export actions. */
export function AgentChartCard({
  title,
  subtitle,
  data,
  kind,
  defaultKind = "bar",
  allowKindSwitch = true,
  unit,
  threshold,
  onKindChange,
  onSelectDatum,
  onExport,
  labels: labelOverrides,
  className,
}: AgentChartCardProps) {
  const labels = { ...DEFAULT_CHART_LABELS, ...labelOverrides };
  const [internalKind, setInternalKind] = useState<AgentChartKind>(defaultKind);
  const [activeId, setActiveId] = useState<string | null>(null);
  const titleId = useId();

  const resolvedKind = kind ?? internalKind;

  function switchKind(next: AgentChartKind) {
    if (kind === undefined) {
      setInternalKind(next);
    }
    onKindChange?.(next);
  }

  function handleDatumActivate(datum: AgentChartDatum) {
    setActiveId(datum.id);
    onSelectDatum?.(datum);
  }

  function handleDatumKeyDown(event: KeyboardEvent<SVGElement>, datum: AgentChartDatum) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleDatumActivate(datum);
    }
  }

  const activeDatum = useMemo(
    () => data.find((d) => d.id === activeId) ?? null,
    [data, activeId],
  );

  const totalValue = useMemo(
    () => data.reduce((sum, d) => sum + (Number.isFinite(d.value) ? d.value : 0), 0),
    [data],
  );

  // Cartesian geometry for Bar / Line
  const svgW = 480;
  const svgH = 216;
  const padLeft = 46;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;

  const numericValues = data.map((d) => (Number.isFinite(d.value) ? d.value : 0));
  const rawMin = Math.min(0, ...numericValues, threshold && Number.isFinite(threshold.value) ? threshold.value : 0);
  const rawMax = Math.max(0, ...numericValues, threshold && Number.isFinite(threshold.value) ? threshold.value : 0);
  const scaleMin = rawMin;
  const scaleMax = rawMax === rawMin ? rawMin + 1 : rawMax;
  const valueToY = (val: number) =>
    padTop + ((scaleMax - val) / (scaleMax - scaleMin)) * plotH;
  const zeroY = valueToY(0);

  const ticks = [scaleMax, (scaleMax + scaleMin) / 2, scaleMin];

  // Donut geometry
  const donutSize = 184;
  const donutCenter = donutSize / 2;
  const donutRadius = 64;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const positiveSum = data.reduce((sum, d) => sum + Math.max(0, Number.isFinite(d.value) ? d.value : 0), 0);

  let runningOffset = 0;
  const donutSegments = data.map((datum, idx) => {
    const safeVal = Math.max(0, Number.isFinite(datum.value) ? datum.value : 0);
    const ratio = positiveSum > 0 ? safeVal / positiveSum : 0;
    const length = ratio * donutCircumference;
    const offset = runningOffset;
    runningOffset += length;
    return {
      datum,
      index: idx,
      ratio,
      length,
      offset,
      color: getSeriesColor(datum, idx),
    };
  });

  const kinds: readonly { id: AgentChartKind; label: string }[] = [
    { id: "bar", label: labels.bar },
    { id: "line", label: labels.line },
    { id: "donut", label: labels.donut },
  ];

  return (
    <section
      className={["av-agent-chart-card", className].filter(Boolean).join(" ")}
      data-kind={resolvedKind}
      aria-labelledby={titleId}
    >
      <header className="av-agent-chart-header">
        <div className="av-agent-chart-heading">
          <h3 id={titleId} className="av-agent-chart-title">
            {title}
          </h3>
          {subtitle && <p className="av-agent-chart-subtitle">{subtitle}</p>}
        </div>

        <div className="av-agent-chart-controls">
          {allowKindSwitch && (
            <div
              className="av-agent-chart-segmented"
              role="group"
              aria-label={labels.kindSwitchLabel}
            >
              {kinds.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="av-agent-chart-kind-btn"
                  data-kind={item.id}
                  aria-pressed={resolvedKind === item.id}
                  onClick={() => switchKind(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {onExport && (
            <div className="av-agent-chart-export">
              <button
                type="button"
                className="av-agent-chart-export-btn"
                data-export="csv"
                onClick={() => onExport("csv")}
              >
                {labels.exportCsv}
              </button>
              <button
                type="button"
                className="av-agent-chart-export-btn"
                data-export="json"
                onClick={() => onExport("json")}
              >
                {labels.exportJson}
              </button>
            </div>
          )}
        </div>
      </header>

      {activeDatum && (
        <div className="av-agent-chart-readout" role="status" aria-live="polite">
          <span className="av-agent-chart-readout-label">{activeDatum.label}</span>
          <span className="av-agent-chart-readout-value">
            {formatNumericValue(activeDatum.value, unit)}
          </span>
          {activeDatum.meta && (
            <span className="av-agent-chart-readout-meta">{activeDatum.meta}</span>
          )}
        </div>
      )}

      {data.length === 0 ? (
        <div className="av-agent-chart-empty" role="status">
          {labels.empty}
        </div>
      ) : resolvedKind === "donut" ? (
        <div className="av-agent-chart-donut-wrap">
          <svg
            className="av-agent-chart-svg av-agent-chart-donut-svg"
            viewBox={`0 0 ${donutSize} ${donutSize}`}
            role="img"
            aria-label={`${title} (${labels.donut})`}
          >
            <circle
              className="av-agent-chart-donut-track"
              cx={donutCenter}
              cy={donutCenter}
              r={donutRadius}
              fill="none"
              strokeWidth={22}
            />
            <g transform={`rotate(-90 ${donutCenter} ${donutCenter})`}>
              {donutSegments.map((seg) => {
                if (seg.length <= 0) return null;
                const isActive = activeId === seg.datum.id;
                return (
                  <circle
                    key={seg.datum.id}
                    className="av-agent-chart-donut-seg"
                    data-datum-id={seg.datum.id}
                    data-active={isActive ? "true" : "false"}
                    cx={donutCenter}
                    cy={donutCenter}
                    r={donutRadius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isActive ? 25 : 22}
                    strokeDasharray={`${seg.length} ${Math.max(0, donutCircumference - seg.length)}`}
                    strokeDashoffset={-seg.offset}
                    tabIndex={0}
                    role="button"
                    aria-label={`${seg.datum.label}: ${formatNumericValue(seg.datum.value, unit)}`}
                    onClick={() => handleDatumActivate(seg.datum)}
                    onMouseEnter={() => setActiveId(seg.datum.id)}
                    onFocus={() => setActiveId(seg.datum.id)}
                    onKeyDown={(e) => handleDatumKeyDown(e, seg.datum)}
                  />
                );
              })}
            </g>
            <text
              className="av-agent-chart-donut-center-value"
              x={donutCenter}
              y={donutCenter - 2}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {formatNumericValue(activeDatum ? activeDatum.value : totalValue, unit)}
            </text>
            <text
              className="av-agent-chart-donut-center-label"
              x={donutCenter}
              y={donutCenter + 18}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {activeDatum ? activeDatum.label : labels.total}
            </text>
          </svg>

          <div className="av-agent-chart-legend" role="list">
            {donutSegments.map((seg) => {
              const isActive = activeId === seg.datum.id;
              const pct = `${Math.round(seg.ratio * 100)}%`;
              return (
                <button
                  key={seg.datum.id}
                  type="button"
                  className="av-agent-chart-legend-item"
                  data-datum-id={seg.datum.id}
                  data-active={isActive ? "true" : "false"}
                  onClick={() => handleDatumActivate(seg.datum)}
                  onMouseEnter={() => setActiveId(seg.datum.id)}
                  onFocus={() => setActiveId(seg.datum.id)}
                >
                  <span
                    className="av-agent-chart-legend-swatch"
                    style={{ backgroundColor: seg.color }}
                    aria-hidden="true"
                  />
                  <span className="av-agent-chart-legend-label">{seg.datum.label}</span>
                  <span className="av-agent-chart-legend-value">
                    {formatNumericValue(seg.datum.value, unit)}
                  </span>
                  <span className="av-agent-chart-legend-pct">{pct}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <svg
          className="av-agent-chart-svg"
          viewBox={`0 0 ${svgW} ${svgH}`}
          role="img"
          aria-label={`${title} (${resolvedKind === "bar" ? labels.bar : labels.line})`}
        >
          {/* Horizontal gridlines and Y-axis tick labels */}
          {ticks.map((tickVal, idx) => {
            const y = valueToY(tickVal);
            return (
              <g key={idx}>
                <line
                  className="av-agent-chart-gridline"
                  x1={padLeft}
                  y1={y}
                  x2={svgW - padRight}
                  y2={y}
                />
                <text
                  className="av-agent-chart-axis-text"
                  x={padLeft - 8}
                  y={y}
                  textAnchor="end"
                  dominantBaseline="central"
                >
                  {formatNumericValue(tickVal, unit)}
                </text>
              </g>
            );
          })}

          {/* Baseline at 0 when scale spans negative and positive */}
          <line
            className="av-agent-chart-baseline"
            x1={padLeft}
            y1={zeroY}
            x2={svgW - padRight}
            y2={zeroY}
          />

          {/* Bars or Line + Area */}
          {resolvedKind === "bar" ? (
            (() => {
              const slotW = plotW / data.length;
              const barW = Math.max(8, Math.min(44, slotW * 0.6));
              return data.map((datum, idx) => {
                const safeVal = Number.isFinite(datum.value) ? datum.value : 0;
                const valY = valueToY(safeVal);
                const topY = Math.min(zeroY, valY);
                const barH = Math.max(2, Math.abs(zeroY - valY));
                const x = padLeft + idx * slotW + (slotW - barW) / 2;
                const centerX = x + barW / 2;
                const isActive = activeId === datum.id;
                const fill = getSeriesColor(datum, idx);

                return (
                  <g key={datum.id}>
                    <rect
                      className="av-agent-chart-bar"
                      data-datum-id={datum.id}
                      data-active={isActive ? "true" : "false"}
                      x={x}
                      y={topY}
                      width={barW}
                      height={barH}
                      rx={4}
                      fill={fill}
                      tabIndex={0}
                      role="button"
                      aria-label={`${datum.label}: ${formatNumericValue(datum.value, unit)}`}
                      onClick={() => handleDatumActivate(datum)}
                      onMouseEnter={() => setActiveId(datum.id)}
                      onFocus={() => setActiveId(datum.id)}
                      onKeyDown={(e) => handleDatumKeyDown(e, datum)}
                    />
                    <text
                      className="av-agent-chart-x-label"
                      x={centerX}
                      y={svgH - 12}
                      textAnchor="middle"
                    >
                      {datum.label}
                    </text>
                  </g>
                );
              });
            })()
          ) : (
            (() => {
              const points = data.map((datum, idx) => {
                const safeVal = Number.isFinite(datum.value) ? datum.value : 0;
                const x = data.length === 1
                  ? padLeft + plotW / 2
                  : padLeft + (idx / (data.length - 1)) * plotW;
                const y = valueToY(safeVal);
                return { datum, idx, x, y, color: getSeriesColor(datum, idx) };
              });
              const linePoints = points.map((p) => `${p.x},${p.y}`).join(" ");
              const first = points[0];
              const last = points[points.length - 1];
              const areaPoints = `${first.x},${zeroY} ${linePoints} ${last.x},${zeroY}`;
              const strokeColor = data[0]?.color ?? CHART_SERIES_COLORS[0];

              return (
                <g>
                  <polygon
                    className="av-agent-chart-area"
                    points={areaPoints}
                    fill={strokeColor}
                  />
                  <polyline
                    className="av-agent-chart-line"
                    points={linePoints}
                    fill="none"
                    stroke={strokeColor}
                  />
                  {points.map((pt) => {
                    const isActive = activeId === pt.datum.id;
                    return (
                      <g key={pt.datum.id}>
                        <circle
                          className="av-agent-chart-point"
                          data-datum-id={pt.datum.id}
                          data-active={isActive ? "true" : "false"}
                          cx={pt.x}
                          cy={pt.y}
                          r={isActive ? 5.5 : 4}
                          fill={pt.color}
                          tabIndex={0}
                          role="button"
                          aria-label={`${pt.datum.label}: ${formatNumericValue(pt.datum.value, unit)}`}
                          onClick={() => handleDatumActivate(pt.datum)}
                          onMouseEnter={() => setActiveId(pt.datum.id)}
                          onFocus={() => setActiveId(pt.datum.id)}
                          onKeyDown={(e) => handleDatumKeyDown(e, pt.datum)}
                        />
                        <text
                          className="av-agent-chart-x-label"
                          x={pt.x}
                          y={svgH - 12}
                          textAnchor="middle"
                        >
                          {pt.datum.label}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })()
          )}

          {/* Optional Threshold Rule */}
          {threshold && Number.isFinite(threshold.value) && (
            <g className="av-agent-chart-threshold">
              <line
                className="av-agent-chart-threshold-line"
                x1={padLeft}
                y1={valueToY(threshold.value)}
                x2={svgW - padRight}
                y2={valueToY(threshold.value)}
              />
              {threshold.label && (
                <text
                  className="av-agent-chart-threshold-label"
                  x={svgW - padRight - 2}
                  y={Math.max(padTop + 10, valueToY(threshold.value) - 5)}
                  textAnchor="end"
                >
                  {threshold.label}
                </text>
              )}
            </g>
          )}
        </svg>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentDataTable                                                          */
/* -------------------------------------------------------------------------- */

export interface AgentTableColumn<T> {
  id: string;
  label: string;
  align?: "start" | "end";
  sortable?: boolean;
  width?: string;
  render?: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
}

export interface AgentDataTableLabels {
  searchPlaceholder: string;
  searchLabel: string;
  rowSingular: string;
  rowPlural: string;
  virtualized: string;
  exportCsv: string;
  exportJson: string;
  empty: string;
  noMatches: string;
}

const DEFAULT_TABLE_LABELS: AgentDataTableLabels = {
  searchPlaceholder: "Search rows…",
  searchLabel: "Search table rows",
  rowSingular: "row",
  rowPlural: "rows",
  virtualized: "Virtualized",
  exportCsv: "CSV",
  exportJson: "JSON",
  empty: "No data available",
  noMatches: "No matching rows",
};

export interface AgentDataTableProps<T> {
  title?: string;
  columns: readonly AgentTableColumn<T>[];
  rows: readonly T[];
  getRowId: (row: T, index: number) => string;
  searchable?: boolean;
  rowHeight?: number;
  maxHeight?: number;
  virtualizeAbove?: number;
  selectedRowId?: string;
  onSelectRow?: (row: T) => void;
  onExport?: (format: "csv" | "json") => void;
  emptyLabel?: string;
  labels?: Partial<AgentDataTableLabels>;
  className?: string;
}

type SortDirection = "asc" | "desc";

function readRecordField(row: unknown, field: string): unknown {
  if (typeof row === "object" && row !== null && field in row) {
    return (row as Record<string, unknown>)[field];
  }
  return undefined;
}

function formatCellFallback(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function extractRowSearchText<T>(row: T, columns: readonly AgentTableColumn<T>[]): string {
  const parts: string[] = [];
  for (const col of columns) {
    if (col.sortValue) {
      parts.push(String(col.sortValue(row)));
    } else {
      const raw = readRecordField(row, col.id);
      if (raw !== undefined && raw !== null) {
        parts.push(formatCellFallback(raw));
      }
    }
    if (col.render) {
      const rendered = col.render(row);
      if (typeof rendered === "string" || typeof rendered === "number") {
        parts.push(String(rendered));
      }
    }
  }
  if (typeof row === "object" && row !== null) {
    for (const val of Object.values(row as Record<string, unknown>)) {
      if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
        parts.push(String(val));
      }
    }
  }
  return parts.join(" ").toLowerCase();
}

const VIRTUAL_OVERSCAN = 6;

/** Searchable, sortable, windowed virtual data table with zero external dependencies. */
export function AgentDataTable<T>({
  title,
  columns,
  rows,
  getRowId,
  searchable = true,
  rowHeight = 36,
  maxHeight = 320,
  virtualizeAbove = 40,
  selectedRowId,
  onSelectRow,
  onExport,
  emptyLabel,
  labels: labelOverrides,
  className,
}: AgentDataTableProps<T>) {
  const labels = { ...DEFAULT_TABLE_LABELS, ...labelOverrides };
  const [query, setQuery] = useState("");
  const [sortState, setSortState] = useState<{ columnId: string; dir: SortDirection } | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const indexedRows = useMemo(
    () => rows.map((row, index) => ({ row, id: getRowId(row, index), index })),
    [rows, getRowId],
  );

  const filteredRows = useMemo(() => {
    if (!normalizedQuery) return indexedRows;
    return indexedRows.filter((entry) =>
      extractRowSearchText(entry.row, columns).includes(normalizedQuery),
    );
  }, [indexedRows, columns, normalizedQuery]);

  const sortedRows = useMemo(() => {
    if (!sortState) return filteredRows;
    const col = columns.find((c) => c.id === sortState.columnId);
    if (!col) return filteredRows;

    const copy = [...filteredRows];
    copy.sort((a, b) => {
      const va = col.sortValue ? col.sortValue(a.row) : readRecordField(a.row, col.id);
      const vb = col.sortValue ? col.sortValue(b.row) : readRecordField(b.row, col.id);

      let cmp = 0;
      if (typeof va === "number" && typeof vb === "number") {
        cmp = va - vb;
      } else {
        const sa = formatCellFallback(va);
        const sb = formatCellFallback(vb);
        cmp = sa.localeCompare(sb, undefined, { numeric: true, sensitivity: "base" });
      }
      if (cmp === 0) cmp = a.index - b.index;
      return sortState.dir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [filteredRows, sortState, columns]);

  const isVirtualized = sortedRows.length > virtualizeAbove;
  const safeRowHeight = Math.max(20, rowHeight);
  const safeMaxHeight = Math.max(80, maxHeight);
  const totalHeight = sortedRows.length * safeRowHeight;
  const maxScroll = Math.max(0, totalHeight - safeMaxHeight);
  const effectiveScrollTop = Math.min(scrollTop, maxScroll);

  const visibleWindow = useMemo(() => {
    if (!isVirtualized) {
      return {
        startIndex: 0,
        endIndex: sortedRows.length,
        topSpacer: 0,
        bottomSpacer: 0,
      };
    }
    const visibleCount = Math.max(1, Math.ceil(safeMaxHeight / safeRowHeight));
    const rawStart = Math.floor(effectiveScrollTop / safeRowHeight);
    const startIndex = Math.max(0, rawStart - VIRTUAL_OVERSCAN);
    const endIndex = Math.min(sortedRows.length, rawStart + visibleCount + VIRTUAL_OVERSCAN);
    const topSpacer = startIndex * safeRowHeight;
    const bottomSpacer = Math.max(0, (sortedRows.length - endIndex) * safeRowHeight);
    return { startIndex, endIndex, topSpacer, bottomSpacer };
  }, [isVirtualized, sortedRows.length, safeMaxHeight, safeRowHeight, effectiveScrollTop]);

  const renderedSlice = sortedRows.slice(visibleWindow.startIndex, visibleWindow.endIndex);

  function toggleSort(column: AgentTableColumn<T>) {
    const isSortable = column.sortable ?? Boolean(column.sortValue);
    if (!isSortable) return;
    setSortState((prev) => {
      if (!prev || prev.columnId !== column.id) {
        return { columnId: column.id, dir: "asc" };
      }
      if (prev.dir === "asc") {
        return { columnId: column.id, dir: "desc" };
      }
      return null;
    });
  }

  function handleScroll(event: UIEvent<HTMLDivElement>) {
    setScrollTop(event.currentTarget.scrollTop);
  }

  function handleRowKeyDown(event: KeyboardEvent<HTMLTableRowElement>, row: T) {
    if (!onSelectRow) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelectRow(row);
    }
  }

  const countText = `${sortedRows.length} ${
    sortedRows.length === 1 ? labels.rowSingular : labels.rowPlural
  }${isVirtualized ? ` · ${labels.virtualized}` : ""}`;

  const resolvedEmptyText = rows.length === 0
    ? (emptyLabel ?? labels.empty)
    : (emptyLabel ?? labels.noMatches);

  return (
    <section className={["av-agent-table-card", className].filter(Boolean).join(" ")}>
      <header className="av-agent-table-header">
        <div className="av-agent-table-title-row">
          {title && <h3 className="av-agent-table-title">{title}</h3>}
          <span className="av-agent-table-count" data-virtualized={isVirtualized ? "true" : "false"}>
            {countText}
          </span>
        </div>

        <div className="av-agent-table-actions">
          {searchable && (
            <input
              type="search"
              className="av-agent-table-search"
              aria-label={labels.searchLabel}
              placeholder={labels.searchPlaceholder}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setScrollTop(0);
                if (scrollRef.current) scrollRef.current.scrollTop = 0;
              }}
            />
          )}
          {onExport && (
            <div className="av-agent-table-export">
              <button
                type="button"
                className="av-agent-table-export-btn"
                data-export="csv"
                onClick={() => onExport("csv")}
              >
                {labels.exportCsv}
              </button>
              <button
                type="button"
                className="av-agent-table-export-btn"
                data-export="json"
                onClick={() => onExport("json")}
              >
                {labels.exportJson}
              </button>
            </div>
          )}
        </div>
      </header>

      {sortedRows.length === 0 ? (
        <div className="av-agent-table-empty" role="status">
          {resolvedEmptyText}
        </div>
      ) : (
        <div
          ref={scrollRef}
          className="av-agent-table-scroll"
          style={{ maxHeight: `${safeMaxHeight}px` }}
          data-virtualized={isVirtualized ? "true" : "false"}
          onScroll={handleScroll}
        >
          <table className="av-agent-table" aria-rowcount={sortedRows.length}>
            <thead className="av-agent-table-head">
              <tr>
                {columns.map((col) => {
                  const isSortable = col.sortable ?? Boolean(col.sortValue);
                  const isSorted = sortState?.columnId === col.id;
                  const ariaSort: "ascending" | "descending" | "none" | undefined = isSortable
                    ? isSorted
                      ? sortState.dir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                    : undefined;

                  return (
                    <th
                      key={col.id}
                      scope="col"
                      className="av-agent-table-th"
                      data-align={col.align ?? "start"}
                      style={col.width ? { width: col.width } : undefined}
                      aria-sort={ariaSort}
                    >
                      {isSortable ? (
                        <button
                          type="button"
                          className="av-agent-table-sort-btn"
                          data-column-id={col.id}
                          onClick={() => toggleSort(col)}
                        >
                          <span>{col.label}</span>
                          <span className="av-agent-table-sort-indicator" aria-hidden="true">
                            {isSorted ? (sortState.dir === "asc" ? "↑" : "↓") : "↕"}
                          </span>
                        </button>
                      ) : (
                        <span className="av-agent-table-th-label">{col.label}</span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="av-agent-table-body">
              {visibleWindow.topSpacer > 0 && (
                <tr className="av-agent-table-spacer" aria-hidden="true">
                  <td colSpan={columns.length} style={{ height: `${visibleWindow.topSpacer}px`, padding: 0 }} />
                </tr>
              )}
              {renderedSlice.map((entry) => {
                const isSelected = selectedRowId !== undefined && selectedRowId === entry.id;
                return (
                  <tr
                    key={entry.id}
                    className="av-agent-table-row"
                    data-row-id={entry.id}
                    data-interactive={onSelectRow ? "true" : "false"}
                    data-selected={isSelected ? "true" : "false"}
                    aria-selected={onSelectRow ? isSelected : undefined}
                    tabIndex={onSelectRow ? 0 : undefined}
                    style={isVirtualized ? { height: `${safeRowHeight}px` } : undefined}
                    onClick={onSelectRow ? () => onSelectRow(entry.row) : undefined}
                    onKeyDown={onSelectRow ? (e) => handleRowKeyDown(e, entry.row) : undefined}
                  >
                    {columns.map((col) => {
                      const content = col.render
                        ? col.render(entry.row)
                        : formatCellFallback(readRecordField(entry.row, col.id));
                      return (
                        <td
                          key={col.id}
                          className="av-agent-table-cell"
                          data-align={col.align ?? "start"}
                        >
                          {content}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {visibleWindow.bottomSpacer > 0 && (
                <tr className="av-agent-table-spacer" aria-hidden="true">
                  <td colSpan={columns.length} style={{ height: `${visibleWindow.bottomSpacer}px`, padding: 0 }} />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. AgentDataInspector                                                      */
/* -------------------------------------------------------------------------- */

export interface AgentDataDocument {
  id: string;
  data: Readonly<Record<string, unknown>>;
  updatedAt?: string;
}

export interface AgentDataCollection {
  name: string;
  count: number;
  documents: readonly AgentDataDocument[];
}

export interface AgentDataInspectorLabels {
  title: string;
  refresh: string;
  copy: string;
  copied: string;
  emptyCollections: string;
  emptyDocuments: string;
  collectionsTablist: string;
}

const DEFAULT_INSPECTOR_LABELS: AgentDataInspectorLabels = {
  title: "Data Inspector",
  refresh: "Refresh",
  copy: "Copy",
  copied: "Copied",
  emptyCollections: "No collections",
  emptyDocuments: "No documents in collection",
  collectionsTablist: "Collections",
};

export interface AgentDataInspectorProps {
  title?: string;
  collections: readonly AgentDataCollection[];
  activeCollection?: string;
  onSelectCollection?: (name: string) => void;
  onRefresh?: () => void;
  onCopyDocument?: (doc: AgentDataDocument) => void;
  labels?: Partial<AgentDataInspectorLabels>;
  className?: string;
}

/** Magpie DB / collection & document tree inspector with tabs, accordion JSON preview, copy, and refresh. */
export function AgentDataInspector({
  title,
  collections,
  activeCollection,
  onSelectCollection,
  onRefresh,
  onCopyDocument,
  labels: labelOverrides,
  className,
}: AgentDataInspectorProps) {
  const labels = { ...DEFAULT_INSPECTOR_LABELS, ...labelOverrides };
  const [internalCollection, setInternalCollection] = useState<string | undefined>(
    collections[0]?.name,
  );
  const [expandedDocs, setExpandedDocs] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const resolvedCollectionName = activeCollection ?? (
    collections.some((c) => c.name === internalCollection)
      ? internalCollection
      : collections[0]?.name
  );

  const currentCollection = useMemo(
    () => collections.find((c) => c.name === resolvedCollectionName) ?? collections[0],
    [collections, resolvedCollectionName],
  );

  function selectCollection(name: string) {
    if (activeCollection === undefined) {
      setInternalCollection(name);
    }
    onSelectCollection?.(name);
  }

  function isDocExpanded(docId: string, index: number): boolean {
    const key = `${currentCollection?.name ?? ""}:${docId}`;
    if (key in expandedDocs) return expandedDocs[key];
    return index === 0;
  }

  function toggleDoc(docId: string, index: number) {
    const key = `${currentCollection?.name ?? ""}:${docId}`;
    const currentlyOpen = isDocExpanded(docId, index);
    setExpandedDocs((prev) => ({ ...prev, [key]: !currentlyOpen }));
  }

  function handleCopy(doc: AgentDataDocument) {
    const json = JSON.stringify(doc.data, null, 2);
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(json).catch(() => {});
      }
    } catch {
      // Ignore clipboard permission errors in headless/sandboxed environments.
    }
    onCopyDocument?.(doc);
    setCopiedId(doc.id);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopiedId((prev) => (prev === doc.id ? null : prev));
    }, 1500);
  }

  return (
    <section className={["av-agent-inspector", className].filter(Boolean).join(" ")}>
      <header className="av-agent-inspector-header">
        <h3 className="av-agent-inspector-title">{title ?? labels.title}</h3>
        {onRefresh && (
          <button
            type="button"
            className="av-agent-inspector-refresh"
            onClick={onRefresh}
          >
            {labels.refresh}
          </button>
        )}
      </header>

      {collections.length === 0 ? (
        <div className="av-agent-inspector-empty" role="status">
          {labels.emptyCollections}
        </div>
      ) : (
        <>
          <div
            className="av-agent-inspector-tabs"
            role="tablist"
            aria-label={labels.collectionsTablist}
          >
            {collections.map((col) => {
              const selected = col.name === currentCollection?.name;
              return (
                <button
                  key={col.name}
                  type="button"
                  role="tab"
                  className="av-agent-inspector-tab"
                  data-collection={col.name}
                  aria-selected={selected}
                  onClick={() => selectCollection(col.name)}
                >
                  <span className="av-agent-inspector-tab-name">{col.name}</span>
                  <span className="av-agent-inspector-count">{col.count}</span>
                </button>
              );
            })}
          </div>

          <div className="av-agent-inspector-docs" role="tabpanel">
            {!currentCollection || currentCollection.documents.length === 0 ? (
              <div className="av-agent-inspector-empty" role="status">
                {labels.emptyDocuments}
              </div>
            ) : (
              currentCollection.documents.map((doc, index) => {
                const expanded = isDocExpanded(doc.id, index);
                const isCopied = copiedId === doc.id;
                const keyCount = Object.keys(doc.data).length;
                return (
                  <div
                    key={doc.id}
                    className="av-agent-inspector-doc"
                    data-doc-id={doc.id}
                    data-expanded={expanded ? "true" : "false"}
                  >
                    <div className="av-agent-inspector-doc-head">
                      <button
                        type="button"
                        className="av-agent-inspector-doc-toggle"
                        aria-expanded={expanded}
                        onClick={() => toggleDoc(doc.id, index)}
                      >
                        <span className="av-agent-inspector-chevron" aria-hidden="true">
                          {expanded ? "▾" : "▸"}
                        </span>
                        <span className="av-agent-inspector-doc-id">{doc.id}</span>
                        <span className="av-agent-inspector-doc-meta">
                          {keyCount} {keyCount === 1 ? "key" : "keys"}
                          {doc.updatedAt ? ` · ${doc.updatedAt}` : ""}
                        </span>
                      </button>

                      <button
                        type="button"
                        className="av-agent-inspector-copy"
                        data-copied={isCopied ? "true" : "false"}
                        aria-label={`${labels.copy} ${doc.id}`}
                        onClick={() => handleCopy(doc)}
                      >
                        {isCopied ? labels.copied : labels.copy}
                      </button>
                    </div>

                    {expanded && (
                      <pre className="av-agent-inspector-json">
                        <code>{JSON.stringify(doc.data, null, 2)}</code>
                      </pre>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. AgentPresencePeers                                                      */
/* -------------------------------------------------------------------------- */

export interface AgentPresencePeer {
  id: string;
  name: string;
  color: string;
  status?: string;
  isMe?: boolean;
}

export interface AgentPresencePeersProps {
  peers: readonly AgentPresencePeer[];
  maxVisible?: number;
  label?: string;
  className?: string;
}

function peerInitials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  const words = trimmed.split(/\s+/u).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toLocaleUpperCase();
  }
  return trimmed.slice(0, 2).toLocaleUpperCase();
}

/** Multiplayer avatar stack with colored borders, "You" indicator, status tooltips, and +N overflow. */
export function AgentPresencePeers({
  peers,
  maxVisible = 4,
  label,
  className,
}: AgentPresencePeersProps) {
  const safeMax = Math.max(1, maxVisible);
  const visible = peers.slice(0, safeMax);
  const overflow = peers.slice(safeMax);
  const groupLabel = label ?? `${peers.length} active ${peers.length === 1 ? "peer" : "peers"}`;

  return (
    <div
      className={["av-agent-peers", className].filter(Boolean).join(" ")}
      role="group"
      aria-label={groupLabel}
    >
      {visible.map((peer) => {
        const tooltipParts = [
          peer.isMe ? `${peer.name} (You)` : peer.name,
          peer.status,
        ].filter(Boolean);
        const tooltip = tooltipParts.join(" — ");

        return (
          <span
            key={peer.id}
            className="av-agent-peer"
            data-peer-id={peer.id}
            data-me={peer.isMe ? "true" : "false"}
            title={tooltip}
            aria-label={tooltip}
            style={{ "--av-agent-peer-color": peer.color } as CSSProperties}
          >
            <span className="av-agent-peer-initials" aria-hidden="true">
              {peerInitials(peer.name)}
            </span>
            {peer.isMe && (
              <span className="av-agent-peer-you">You</span>
            )}
          </span>
        );
      })}
      {overflow.length > 0 && (
        <span
          className="av-agent-peer-overflow"
          title={overflow.map((p) => (p.isMe ? `${p.name} (You)` : p.name)).join(", ")}
          aria-label={`${overflow.length} more peers`}
        >
          +{overflow.length}
        </span>
      )}
    </div>
  );
}
