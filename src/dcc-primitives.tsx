"use client";

import {
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

/* -------------------------------------------------------------------------- */
/* AgentNumberScrubber                                                        */
/* -------------------------------------------------------------------------- */

export interface AgentNumberScrubberProps {
  label?: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  unit?: string;
  accentColor?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

function inferPrecision(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  const text = String(step);
  const expIdx = text.indexOf("e-");
  if (expIdx !== -1) return Number.parseInt(text.slice(expIdx + 2), 10) || 0;
  const dotIdx = text.indexOf(".");
  return dotIdx === -1 ? 0 : text.length - dotIdx - 1;
}

function clampAndRound(value: number, min: number | undefined, max: number | undefined, precision: number): number {
  let clamped = value;
  if (min !== undefined && clamped < min) clamped = min;
  if (max !== undefined && clamped > max) clamped = max;
  const factor = 10 ** Math.max(0, precision);
  const rounded = Math.round(clamped * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Precision numeric scrubber with pointer drag (Shift=0.1x, Alt=10x), keyboard stepping, and click-to-edit. */
export function AgentNumberScrubber({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  precision,
  unit,
  accentColor,
  disabled = false,
  ariaLabel,
  className,
}: AgentNumberScrubberProps) {
  const resolvedPrecision = precision ?? inferPrecision(step);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [dragging, setDragging] = useState(false);

  const dragRef = useRef<{ startX: number; startValue: number; moved: boolean } | null>(null);
  const justDraggedRef = useRef(false);

  const formatted = Number.isFinite(value) ? value.toFixed(resolvedPrecision) : "0";
  const accessibleName = ariaLabel ?? label ?? "Number";

  function commitValue(next: number) {
    if (disabled || !Number.isFinite(next)) return;
    onChange(clampAndRound(next, min, max, resolvedPrecision));
  }

  function enterEditMode() {
    if (disabled) return;
    setDraft(formatted);
    setEditing(true);
  }

  function commitEdit() {
    const parsed = Number(draft.trim());
    if (Number.isFinite(parsed)) {
      commitValue(parsed);
    }
    setEditing(false);
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (disabled || editing || event.button !== 0) return;
    dragRef.current = { startX: event.clientX, startValue: value, moved: false };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore environments without pointer capture.
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = dragRef.current;
    if (!state || disabled) return;
    const dx = event.clientX - state.startX;
    if (!state.moved && Math.abs(dx) < 3) return;
    state.moved = true;
    setDragging(true);
    const multiplier = event.shiftKey ? 0.1 : event.altKey ? 10 : 1;
    const delta = Math.round(dx / 2) * step * multiplier;
    commitValue(state.startValue + delta);
  }

  function handlePointerEnd() {
    const state = dragRef.current;
    dragRef.current = null;
    setDragging(false);
    if (state?.moved) {
      justDraggedRef.current = true;
    }
  }

  function handleClick() {
    if (disabled || editing) return;
    if (justDraggedRef.current) {
      justDraggedRef.current = false;
      return;
    }
    enterEditMode();
  }

  function handleSpinKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    const multiplier = event.shiftKey ? 0.1 : event.altKey ? 10 : 1;
    if (event.key === "ArrowUp" || event.key === "ArrowRight") {
      event.preventDefault();
      commitValue(value + step * multiplier);
    } else if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
      event.preventDefault();
      commitValue(value - step * multiplier);
    } else if (event.key === "PageUp") {
      event.preventDefault();
      commitValue(value + step * 10);
    } else if (event.key === "PageDown") {
      event.preventDefault();
      commitValue(value - step * 10);
    } else if (event.key === "Home" && min !== undefined) {
      event.preventDefault();
      commitValue(min);
    } else if (event.key === "End" && max !== undefined) {
      event.preventDefault();
      commitValue(max);
    } else if (event.key === "Enter" || event.key === "F2") {
      event.preventDefault();
      enterEditMode();
    }
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      commitEdit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setEditing(false);
    }
  }

  const rootStyle: CSSProperties | undefined = accentColor
    ? ({ ["--av-scrubber-accent" as string]: accentColor } as CSSProperties)
    : undefined;

  return (
    <div
      className={["av-agent-scrubber", className].filter(Boolean).join(" ")}
      data-dragging={dragging ? "true" : "false"}
      data-editing={editing ? "true" : "false"}
      data-disabled={disabled ? "true" : "false"}
      data-accented={accentColor ? "true" : "false"}
      style={rootStyle}
    >
      {label && <span className="av-agent-scrubber-label">{label}</span>}
      {editing ? (
        <input
          type="text"
          inputMode="decimal"
          className="av-agent-scrubber-input"
          aria-label={accessibleName}
          value={draft}
          autoFocus
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commitEdit}
          onKeyDown={handleInputKeyDown}
        />
      ) : (
        <div
          role="spinbutton"
          className="av-agent-scrubber-track"
          tabIndex={disabled ? -1 : 0}
          aria-label={accessibleName}
          aria-valuenow={value}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuetext={unit ? `${formatted} ${unit}` : formatted}
          aria-disabled={disabled || undefined}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onClick={handleClick}
          onKeyDown={handleSpinKeyDown}
        >
          <span className="av-agent-scrubber-value">{formatted}</span>
          {unit && <span className="av-agent-scrubber-unit">{unit}</span>}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* AgentVectorInput                                                           */
/* -------------------------------------------------------------------------- */

export interface AgentVectorInputProps {
  label?: string;
  values: readonly number[];
  onChange: (next: number[]) => void;
  axes?: readonly string[];
  variant?: "xyz" | "rgb";
  min?: number;
  max?: number;
  step?: number;
  precision?: number;
  unit?: string;
  disabled?: boolean;
  className?: string;
}

const XYZ_AXES = ["X", "Y", "Z", "W"] as const;
const RGB_AXES = ["R", "G", "B", "A"] as const;
const AXIS_COLORS = [
  "var(--av-agent-axis-x, #ef4444)",
  "var(--av-agent-axis-y, #22c55e)",
  "var(--av-agent-axis-z, #3b82f6)",
  "var(--av-agent-axis-w, #a855f7)",
] as const;

/** Multi-axis numeric vector control (X/Y/Z/W or R/G/B/A) built from `AgentNumberScrubber` fields. */
export function AgentVectorInput({
  label,
  values,
  onChange,
  axes,
  variant = "xyz",
  min,
  max,
  step = 0.1,
  precision,
  unit,
  disabled = false,
  className,
}: AgentVectorInputProps) {
  const groupId = useId();
  const defaultAxes = variant === "rgb" ? RGB_AXES : XYZ_AXES;
  const resolvedAxes = values.map((_, index) => axes?.[index] ?? defaultAxes[index] ?? String(index));

  function updateAxis(index: number, nextValue: number) {
    const next = [...values];
    next[index] = nextValue;
    onChange(next);
  }

  return (
    <div
      className={["av-agent-vector", className].filter(Boolean).join(" ")}
      role="group"
      aria-labelledby={label ? groupId : undefined}
      aria-label={label ? undefined : "Vector"}
      data-dims={String(values.length)}
    >
      {label && <span id={groupId} className="av-agent-vector-label">{label}</span>}
      <div className="av-agent-vector-grid">
        {values.map((val, index) => {
          const axisLabel = resolvedAxes[index];
          return (
            <AgentNumberScrubber
              key={`${axisLabel}-${index}`}
              label={axisLabel}
              ariaLabel={label ? `${label} ${axisLabel}` : axisLabel}
              value={val}
              onChange={(nextVal) => updateAxis(index, nextVal)}
              min={min}
              max={max}
              step={step}
              precision={precision}
              unit={unit}
              accentColor={AXIS_COLORS[index]}
              disabled={disabled}
            />
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* AgentSceneOutliner                                                         */
/* -------------------------------------------------------------------------- */

export interface AgentSceneNode {
  id: string;
  name: string;
  kind?: string;
  visible?: boolean;
  locked?: boolean;
  children?: readonly AgentSceneNode[];
}

export interface AgentSceneOutlinerLabels {
  heading: string;
  searchPlaceholder: string;
  searchLabel: string;
  expand: string;
  collapse: string;
  mention: string;
  showNode: string;
  hideNode: string;
  locked: string;
  empty: string;
  noMatches: string;
}

const defaultOutlinerLabels: AgentSceneOutlinerLabels = {
  heading: "Scene Outliner",
  searchPlaceholder: "Filter nodes…",
  searchLabel: "Filter scene nodes",
  expand: "Expand",
  collapse: "Collapse",
  mention: "Mention node",
  showNode: "Show node",
  hideNode: "Hide node",
  locked: "Locked",
  empty: "Empty scene",
  noMatches: "No matching nodes",
};

export interface AgentSceneOutlinerProps {
  nodes: readonly AgentSceneNode[];
  selectedId?: string;
  onSelect?: (node: AgentSceneNode) => void;
  onMentionNode?: (node: AgentSceneNode) => void;
  onToggleVisibility?: (node: AgentSceneNode, visible: boolean) => void;
  defaultExpandedIds?: readonly string[];
  defaultExpandAll?: boolean;
  searchable?: boolean;
  title?: string;
  labels?: Partial<AgentSceneOutlinerLabels>;
  className?: string;
}

function collectBranchIds(nodes: readonly AgentSceneNode[], out: Set<string>) {
  for (const node of nodes) {
    if (node.children?.length) {
      out.add(node.id);
      collectBranchIds(node.children, out);
    }
  }
}

function filterSceneTree(nodes: readonly AgentSceneNode[], words: readonly string[]): AgentSceneNode[] {
  const result: AgentSceneNode[] = [];
  for (const node of nodes) {
    const filteredChildren = node.children?.length ? filterSceneTree(node.children, words) : [];
    const haystack = [node.name, node.kind].filter(Boolean).join(" ").toLocaleLowerCase();
    const selfMatches = words.every((word) => haystack.includes(word));
    if (selfMatches || filteredChildren.length > 0) {
      result.push(
        node.children?.length
          ? { ...node, children: selfMatches && !filteredChildren.length ? node.children : filteredChildren }
          : node,
      );
    }
  }
  return result;
}

interface FlatTreeEntry {
  node: AgentSceneNode;
  depth: number;
  parentId?: string;
  hasChildren: boolean;
  expanded: boolean;
}

function flattenVisibleTree(
  nodes: readonly AgentSceneNode[],
  expandedIds: ReadonlySet<string>,
  forceExpand: boolean,
  depth = 0,
  parentId?: string,
  out: FlatTreeEntry[] = [],
): FlatTreeEntry[] {
  for (const node of nodes) {
    const hasChildren = Boolean(node.children && node.children.length > 0);
    const expanded = hasChildren && (forceExpand || expandedIds.has(node.id));
    out.push({ node, depth, parentId, hasChildren, expanded });
    if (expanded && node.children) {
      flattenVisibleTree(node.children, expandedIds, forceExpand, depth + 1, node.id, out);
    }
  }
  return out;
}

/** Accessible collapsible 3D scene hierarchy tree with search, `@` mention, and visibility controls. */
export function AgentSceneOutliner({
  nodes,
  selectedId,
  onSelect,
  onMentionNode,
  onToggleVisibility,
  defaultExpandedIds,
  defaultExpandAll = true,
  searchable = true,
  title,
  labels,
  className,
}: AgentSceneOutlinerProps) {
  const text = { ...defaultOutlinerLabels, ...labels };
  const [query, setQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    if (defaultExpandedIds) return new Set(defaultExpandedIds);
    const initial = new Set<string>();
    if (defaultExpandAll) collectBranchIds(nodes, initial);
    return initial;
  });
  const rowRefs = useRef(new Map<string, HTMLDivElement | null>());

  const words = useMemo(
    () => query.trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean),
    [query],
  );
  const filtering = words.length > 0;

  const visibleNodes = useMemo(
    () => (filtering ? filterSceneTree(nodes, words) : nodes),
    [nodes, words, filtering],
  );

  const flatEntries = useMemo(
    () => flattenVisibleTree(visibleNodes, expandedIds, filtering),
    [visibleNodes, expandedIds, filtering],
  );

  function toggleExpand(nodeId: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }

  function handleRowKeyDown(event: KeyboardEvent<HTMLDivElement>, index: number) {
    const entry = flatEntries[index];
    if (!entry) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = flatEntries[index + 1];
      if (next) rowRefs.current.get(next.node.id)?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const prev = flatEntries[index - 1];
      if (prev) rowRefs.current.get(prev.node.id)?.focus();
    } else if (event.key === "ArrowRight") {
      if (entry.hasChildren && !entry.expanded) {
        event.preventDefault();
        toggleExpand(entry.node.id);
      } else if (entry.hasChildren && entry.expanded) {
        event.preventDefault();
        const firstChild = flatEntries[index + 1];
        if (firstChild) rowRefs.current.get(firstChild.node.id)?.focus();
      }
    } else if (event.key === "ArrowLeft") {
      if (entry.hasChildren && entry.expanded && !filtering) {
        event.preventDefault();
        toggleExpand(entry.node.id);
      } else if (entry.parentId) {
        event.preventDefault();
        rowRefs.current.get(entry.parentId)?.focus();
      }
    } else if (event.key === "Enter" || event.key === " ") {
      if (event.target === event.currentTarget) {
        event.preventDefault();
        onSelect?.(entry.node);
      }
    }
  }

  const headingText = title ?? text.heading;

  return (
    <section
      className={["av-agent-outliner", className].filter(Boolean).join(" ")}
      aria-label={headingText}
    >
      <header className="av-agent-outliner-header">
        <h4 className="av-agent-outliner-title">{headingText}</h4>
        <span className="av-agent-outliner-count">{flatEntries.length}</span>
      </header>

      {searchable && (
        <div className="av-agent-outliner-search">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={text.searchPlaceholder}
            aria-label={text.searchLabel}
          />
        </div>
      )}

      {!nodes.length ? (
        <p className="av-agent-outliner-empty" role="status">{text.empty}</p>
      ) : !flatEntries.length ? (
        <p className="av-agent-outliner-empty" role="status">{text.noMatches}</p>
      ) : (
        <div className="av-agent-outliner-tree" role="tree" aria-label={headingText}>
          {flatEntries.map((entry, index) => {
            const { node, depth, hasChildren, expanded } = entry;
            const selected = node.id === selectedId;
            const visible = node.visible !== false;
            const rowStyle = { ["--av-tree-depth" as string]: depth } as CSSProperties;

            return (
              <div
                key={node.id}
                ref={(el) => {
                  if (el) rowRefs.current.set(node.id, el);
                  else rowRefs.current.delete(node.id);
                }}
                role="treeitem"
                tabIndex={selected || (!selectedId && index === 0) ? 0 : -1}
                aria-level={depth + 1}
                aria-selected={selected}
                aria-expanded={hasChildren ? expanded : undefined}
                className="av-agent-outliner-row"
                data-node-id={node.id}
                data-selected={selected ? "true" : "false"}
                data-visible={visible ? "true" : "false"}
                data-locked={node.locked ? "true" : "false"}
                style={rowStyle}
                onKeyDown={(event) => handleRowKeyDown(event, index)}
              >
                {hasChildren ? (
                  <button
                    type="button"
                    className="av-agent-outliner-toggle"
                    aria-label={`${expanded ? text.collapse : text.expand} ${node.name}`}
                    onClick={() => toggleExpand(node.id)}
                  >
                    <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
                  </button>
                ) : (
                  <span className="av-agent-outliner-spacer" aria-hidden="true" />
                )}

                <button
                  type="button"
                  className="av-agent-outliner-select"
                  onClick={() => onSelect?.(node)}
                >
                  <span className="av-agent-outliner-name" title={node.name}>{node.name}</span>
                  {node.kind && <span className="av-agent-outliner-kind">{node.kind}</span>}
                  {node.locked && (
                    <span className="av-agent-outliner-lock" title={text.locked} aria-label={text.locked}>
                      ⊘
                    </span>
                  )}
                </button>

                <span className="av-agent-outliner-actions">
                  {onMentionNode && (
                    <button
                      type="button"
                      className="av-agent-outliner-btn"
                      aria-label={`${text.mention} ${node.name}`}
                      title={`${text.mention} ${node.name}`}
                      onClick={() => onMentionNode(node)}
                    >
                      @
                    </button>
                  )}
                  {onToggleVisibility && (
                    <button
                      type="button"
                      className="av-agent-outliner-btn"
                      aria-pressed={visible}
                      aria-label={`${visible ? text.hideNode : text.showNode} ${node.name}`}
                      title={visible ? text.hideNode : text.showNode}
                      onClick={() => onToggleVisibility(node, !visible)}
                    >
                      {visible ? "●" : "○"}
                    </button>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* AgentSlideOutlineCard                                                      */
/* -------------------------------------------------------------------------- */

export type AgentSlideStatus = "unchanged" | "modified" | "added" | "review";

export interface AgentSlideOutlineItem {
  id: string;
  number: number;
  title: string;
  subtitle?: string;
  status?: AgentSlideStatus;
  notes?: string;
}

export interface AgentSlideOutlineCardLabels {
  heading: string;
  empty: string;
  unchanged: string;
  modified: string;
  added: string;
  review: string;
}

const defaultSlideLabels: AgentSlideOutlineCardLabels = {
  heading: "Slide Outline",
  empty: "No slides",
  unchanged: "Unchanged",
  modified: "Modified",
  added: "Added",
  review: "Review",
};

export interface AgentSlideOutlineCardProps {
  title?: string;
  slides: readonly AgentSlideOutlineItem[];
  activeSlideId?: string;
  onSelectSlide?: (slide: AgentSlideOutlineItem) => void;
  labels?: Partial<AgentSlideOutlineCardLabels>;
  className?: string;
}

/** Presentation slide outline card with status badges and active slide navigation. */
export function AgentSlideOutlineCard({
  title,
  slides,
  activeSlideId,
  onSelectSlide,
  labels,
  className,
}: AgentSlideOutlineCardProps) {
  const text = { ...defaultSlideLabels, ...labels };
  const heading = title ?? text.heading;

  return (
    <section
      className={["av-agent-slide-outline", className].filter(Boolean).join(" ")}
      aria-label={heading}
    >
      <header className="av-agent-slide-header">
        <h4 className="av-agent-slide-heading">{heading}</h4>
        <span className="av-agent-slide-count">{slides.length}</span>
      </header>

      {!slides.length ? (
        <p className="av-agent-slide-empty" role="status">{text.empty}</p>
      ) : (
        <ol className="av-agent-slide-list">
          {slides.map((slide) => {
            const active = slide.id === activeSlideId;
            const status = slide.status;
            const body = (
              <>
                <span className="av-agent-slide-num">{slide.number}</span>
                <span className="av-agent-slide-main">
                  <span className="av-agent-slide-title">{slide.title}</span>
                  {slide.subtitle && <small className="av-agent-slide-subtitle">{slide.subtitle}</small>}
                </span>
                {status && (
                  <span className="av-agent-slide-status" data-slide-status={status}>
                    {text[status]}
                  </span>
                )}
              </>
            );

            return (
              <li
                key={slide.id}
                className="av-agent-slide-item"
                data-slide-id={slide.id}
                data-active={active ? "true" : "false"}
              >
                {onSelectSlide ? (
                  <button
                    type="button"
                    className="av-agent-slide-btn"
                    aria-current={active ? "true" : undefined}
                    onClick={() => onSelectSlide(slide)}
                  >
                    {body}
                  </button>
                ) : (
                  <div className="av-agent-slide-row" aria-current={active ? "true" : undefined}>
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* AgentDocumentPatchCard                                                     */
/* -------------------------------------------------------------------------- */

export type AgentDocumentPatchStatus = "pending" | "accepted" | "rejected";

export interface AgentDocumentPatchLabels {
  before: string;
  after: string;
  accept: string;
  reject: string;
  pending: string;
  accepted: string;
  rejected: string;
}

const defaultPatchLabels: AgentDocumentPatchLabels = {
  before: "Before",
  after: "After",
  accept: "Accept",
  reject: "Reject",
  pending: "Pending",
  accepted: "Accepted",
  rejected: "Rejected",
};

export interface AgentDocumentPatchCardProps {
  targetLabel: string;
  summary?: string;
  beforeText: string;
  afterText: string;
  status?: AgentDocumentPatchStatus;
  onAccept?: () => void;
  onReject?: () => void;
  disabled?: boolean;
  labels?: Partial<AgentDocumentPatchLabels>;
  className?: string;
}

/** Inline before/after document patch review card with tokenized diff surfaces and accept/reject controls. */
export function AgentDocumentPatchCard({
  targetLabel,
  summary,
  beforeText,
  afterText,
  status = "pending",
  onAccept,
  onReject,
  disabled = false,
  labels,
  className,
}: AgentDocumentPatchCardProps) {
  const text = { ...defaultPatchLabels, ...labels };
  const titleId = useId();
  const isPending = status === "pending";

  return (
    <article
      className={["av-agent-doc-patch", className].filter(Boolean).join(" ")}
      data-status={status}
      aria-labelledby={titleId}
    >
      <header className="av-agent-doc-patch-header">
        <div className="av-agent-doc-patch-titles">
          <h4 id={titleId} className="av-agent-doc-patch-target">{targetLabel}</h4>
          {summary && <small className="av-agent-doc-patch-summary">{summary}</small>}
        </div>
        <span className="av-agent-doc-patch-status" data-status={status} role="status">
          {text[status]}
        </span>
      </header>

      <div className="av-agent-doc-patch-diff">
        <div className="av-agent-doc-patch-block av-agent-doc-patch-before">
          <span className="av-agent-doc-patch-label">{text.before}</span>
          <pre className="av-agent-doc-patch-text">{beforeText}</pre>
        </div>
        <div className="av-agent-doc-patch-block av-agent-doc-patch-after">
          <span className="av-agent-doc-patch-label">{text.after}</span>
          <pre className="av-agent-doc-patch-text">{afterText}</pre>
        </div>
      </div>

      {isPending && (onAccept || onReject) && (
        <footer className="av-agent-doc-patch-actions">
          {onReject && (
            <button
              type="button"
              className="av-agent-doc-patch-btn"
              disabled={disabled}
              onClick={onReject}
            >
              {text.reject}
            </button>
          )}
          {onAccept && (
            <button
              type="button"
              className="av-agent-doc-patch-btn"
              data-primary="true"
              disabled={disabled}
              onClick={onAccept}
            >
              {text.accept}
            </button>
          )}
        </footer>
      )}
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* AgentHostContextBar                                                        */
/* -------------------------------------------------------------------------- */

export interface AgentHostContextItem {
  label: string;
  value: string;
  monospace?: boolean;
}

export interface AgentHostContextBarLabels {
  heading: string;
  empty: string;
}

const defaultHostBarLabels: AgentHostContextBarLabels = {
  heading: "Host context",
  empty: "No host properties",
};

export interface AgentHostContextBarProps {
  hostName: string;
  hostBadge?: string;
  summary?: string;
  items: readonly AgentHostContextItem[];
  defaultOpen?: boolean;
  actions?: ReactNode;
  labels?: Partial<AgentHostContextBarLabels>;
  className?: string;
}

/** Collapsible read-only host context strip displaying DCC or desktop runtime key/value properties. */
export function AgentHostContextBar({
  hostName,
  hostBadge,
  summary,
  items,
  defaultOpen = false,
  actions,
  labels,
  className,
}: AgentHostContextBarProps) {
  const text = { ...defaultHostBarLabels, ...labels };

  return (
    <details
      className={["av-agent-host-bar", className].filter(Boolean).join(" ")}
      open={defaultOpen}
      aria-label={text.heading}
    >
      <summary className="av-agent-host-bar-summary">
        <span className="av-agent-host-badge">{hostBadge ?? hostName}</span>
        {hostBadge && <span className="av-agent-host-name">{hostName}</span>}
        {summary && <span className="av-agent-host-summary-text" title={summary}>{summary}</span>}
        <span className="av-agent-host-count">{items.length}</span>
        {actions && (
          <span
            className="av-agent-host-bar-actions"
            onClick={(event) => event.stopPropagation()}
          >
            {actions}
          </span>
        )}
      </summary>

      <div className="av-agent-host-bar-body">
        {!items.length ? (
          <p className="av-agent-host-empty">{text.empty}</p>
        ) : (
          <dl className="av-agent-host-kv">
            {items.map((item) => (
              <div key={item.label} className="av-agent-host-kv-row">
                <dt className="av-agent-host-kv-key">{item.label}</dt>
                <dd
                  className="av-agent-host-kv-value"
                  data-mono={item.monospace ? "true" : undefined}
                  title={item.value}
                >
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </details>
  );
}
