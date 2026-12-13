"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useOverlayOcclusion } from "./overlay-context.js";

function joinClass(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

const UNSAFE_PREVIEW_SCHEME = /^(?:javascript|vbscript|file):/i;
const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon);/i;
const HAS_URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

function safePreviewUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const compact = trimmed.replace(/[\u0000-\u0020\u007F]+/g, "");
  if (UNSAFE_PREVIEW_SCHEME.test(compact)) return undefined;
  const normalized = trimmed.replace(/[\u0000-\u001F\u007F]+/g, "");
  if (/^data:/i.test(normalized)) {
    return SAFE_DATA_IMAGE.test(normalized) ? trimmed : undefined;
  }
  if (HAS_URL_SCHEME.test(normalized)) {
    return /^(?:https?|blob):/i.test(normalized) ? trimmed : undefined;
  }
  return trimmed;
}

function formatTokenCount(raw: number): string {
  const count = Math.max(0, Number.isFinite(raw) ? raw : 0);
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (count >= 100_000) {
    return `${Math.round(count / 1000)}k`;
  }
  if (count >= 1_000) {
    return `${(count / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `${Math.round(count)}`;
}

function formatUsd(cost: number): string {
  const safe = Math.max(0, Number.isFinite(cost) ? cost : 0);
  if (safe > 0 && safe < 0.01) return `$${safe.toFixed(4)}`;
  return `$${safe.toFixed(2)}`;
}

function ChevronDownIcon() {
  return (
    <svg
      className="av-agent-picker-chevron"
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m2.5 4.5 3.5 3.5 3.5-3.5" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      className="av-agent-picker-check"
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m3.5 8.5 3 3 6-6.5" />
    </svg>
  );
}

function CloseIcon({ size = 12 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="m3.5 3.5 7 7m0-7-7 7" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 1. AgentOptionPicker                                                       */
/* -------------------------------------------------------------------------- */

export interface AgentOptionItem {
  id: string;
  label: string;
  description?: string;
  group?: string;
  badge?: string;
  icon?: ReactNode;
  disabled?: boolean;
  keywords?: readonly string[];
}

export interface AgentOptionPickerProps {
  items: readonly AgentOptionItem[];
  selectedId?: string;
  onSelect: (item: AgentOptionItem) => void;
  triggerLabel?: string;
  triggerIcon?: ReactNode;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyLabel?: string;
  align?: "start" | "end";
  placement?: "top" | "bottom";
  disabled?: boolean;
  ariaLabel?: string;
  header?: ReactNode;
  footer?: ReactNode;
  className?: string;
}

interface OptionGroupBucket {
  name?: string;
  items: { item: AgentOptionItem; flatIndex: number }[];
}

function findNextEnabled(
  items: readonly AgentOptionItem[],
  startIndex: number,
  direction: 1 | -1,
): number {
  const len = items.length;
  if (len === 0) return -1;
  for (let step = 1; step <= len; step++) {
    const idx = (((startIndex + direction * step) % len) + len) % len;
    if (!items[idx]?.disabled) return idx;
  }
  return -1;
}

function findFirstEnabled(items: readonly AgentOptionItem[]): number {
  return items.findIndex((item) => !item.disabled);
}

function findLastEnabled(items: readonly AgentOptionItem[]): number {
  for (let i = items.length - 1; i >= 0; i--) {
    if (!items[i]?.disabled) return i;
  }
  return -1;
}

export function AgentOptionPicker({
  items,
  selectedId,
  onSelect,
  triggerLabel = "Select option",
  triggerIcon,
  searchable,
  searchPlaceholder = "Search...",
  emptyLabel = "No matching options",
  align = "start",
  placement = "top",
  disabled = false,
  ariaLabel,
  header,
  footer,
  className,
}: AgentOptionPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const listboxRef = useRef<HTMLDivElement | null>(null);

  const baseId = useId();
  const listboxId = `${baseId}-listbox`;

  const isSearchable = searchable ?? items.length > 6;
  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedId),
    [items, selectedId],
  );

  useOverlayOcclusion(open);

  const filteredItems = useMemo(() => {
    const trimmed = query.trim().toLocaleLowerCase();
    if (!isSearchable || !trimmed) return items;
    const words = trimmed.split(/\s+/u).filter(Boolean);
    return items.filter((item) => {
      const haystack = [
        item.label,
        item.description,
        item.group,
        item.badge,
        ...(item.keywords ?? []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [items, query, isSearchable]);

  const { groups, orderedItems } = useMemo(() => {
    const bucketMap = new Map<string, AgentOptionItem[]>();
    const ungrouped: AgentOptionItem[] = [];

    for (const item of filteredItems) {
      const groupName = item.group?.trim();
      if (!groupName) {
        ungrouped.push(item);
      } else {
        let list = bucketMap.get(groupName);
        if (!list) {
          list = [];
          bucketMap.set(groupName, list);
        }
        list.push(item);
      }
    }

    const ordered: AgentOptionItem[] = [];
    const buckets: OptionGroupBucket[] = [];

    if (ungrouped.length > 0) {
      const entries = ungrouped.map((item) => {
        const flatIndex = ordered.length;
        ordered.push(item);
        return { item, flatIndex };
      });
      buckets.push({ items: entries });
    }

    for (const [name, groupItems] of bucketMap.entries()) {
      const entries = groupItems.map((item) => {
        const flatIndex = ordered.length;
        ordered.push(item);
        return { item, flatIndex };
      });
      buckets.push({ name, items: entries });
    }

    return { groups: buckets, orderedItems: ordered };
  }, [filteredItems]);

  const closePicker = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    setQuery("");
    if (restoreFocus) {
      triggerRef.current?.focus?.({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    if (disabled && open) {
      setOpen(false);
      setQuery("");
    }
  }, [disabled, open]);

  useEffect(() => {
    if (!open) return;
    const selectedIdx = selectedId
      ? orderedItems.findIndex((item) => item.id === selectedId && !item.disabled)
      : -1;
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : findFirstEnabled(orderedItems));
  }, [open, orderedItems, selectedId]);

  useEffect(() => {
    if (!open) return;
    if (isSearchable) {
      searchRef.current?.focus?.({ preventScroll: true });
    } else {
      listboxRef.current?.focus?.({ preventScroll: true });
    }
  }, [open, isSearchable]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: Event) => {
      const target = event.target as Node | null;
      if (target && rootRef.current?.contains(target)) return;
      closePicker(false);
    };
    const handleDocKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        closePicker(true);
      }
    };
    document.addEventListener("pointerdown", handleOutside, true);
    document.addEventListener("mousedown", handleOutside, true);
    document.addEventListener("keydown", handleDocKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutside, true);
      document.removeEventListener("mousedown", handleOutside, true);
      document.removeEventListener("keydown", handleDocKeyDown);
    };
  }, [open, closePicker]);

  const commitSelection = useCallback(
    (item: AgentOptionItem) => {
      if (item.disabled) return;
      onSelect(item);
      closePicker(true);
    },
    [onSelect, closePicker],
  );

  const handleRootKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!open) {
      if (!disabled && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }

    const target = event.target as HTMLElement | null;
    const inSlot = Boolean(target?.closest?.('[data-picker-slot="header"], [data-picker-slot="footer"]'));

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closePicker(true);
      return;
    }

    if (inSlot) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) =>
        prev < 0 ? findFirstEnabled(orderedItems) : findNextEnabled(orderedItems, prev, 1),
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) =>
        prev < 0 ? findLastEnabled(orderedItems) : findNextEnabled(orderedItems, prev, -1),
      );
    } else if (event.key === "Home" && target !== searchRef.current) {
      event.preventDefault();
      setActiveIndex(findFirstEnabled(orderedItems));
    } else if (event.key === "End" && target !== searchRef.current) {
      event.preventDefault();
      setActiveIndex(findLastEnabled(orderedItems));
    } else if (event.key === "Enter") {
      const activeItem = activeIndex >= 0 ? orderedItems[activeIndex] : undefined;
      if (activeItem && !activeItem.disabled) {
        event.preventDefault();
        commitSelection(activeItem);
      }
    }
  };

  const activeItem = activeIndex >= 0 ? orderedItems[activeIndex] : undefined;
  const optionDomId = (index: number) => `${baseId}-opt-${index}`;
  const activeDescendantId = activeItem ? optionDomId(activeIndex) : undefined;
  const resolvedTriggerIcon = triggerIcon !== undefined ? triggerIcon : selectedItem?.icon;
  const resolvedTriggerText = selectedItem?.label ?? triggerLabel;

  return (
    <div
      ref={rootRef}
      className={joinClass("av-agent-picker", className)}
      data-open={open ? "true" : "false"}
      onKeyDown={handleRootKeyDown}
    >
      <button
        ref={triggerRef}
        type="button"
        className="av-agent-picker-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        title={selectedItem?.description ?? resolvedTriggerText}
        onClick={() => {
          if (disabled) return;
          if (open) {
            closePicker(false);
          } else {
            setOpen(true);
          }
        }}
      >
        {resolvedTriggerIcon && (
          <span className="av-agent-picker-trigger-icon" aria-hidden="true">
            {resolvedTriggerIcon}
          </span>
        )}
        <span className="av-agent-picker-trigger-label">{resolvedTriggerText}</span>
        <ChevronDownIcon />
      </button>

      {open && (
        <div
          className="av-agent-picker-popover"
          data-placement={placement}
          data-align={align}
        >
          {header && (
            <div className="av-agent-picker-header" data-picker-slot="header">
              {header}
            </div>
          )}

          {isSearchable && (
            <div className="av-agent-picker-search-wrap">
              <input
                ref={searchRef}
                type="search"
                className="av-agent-picker-search"
                value={query}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                aria-controls={listboxId}
                aria-activedescendant={activeDescendantId}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          )}

          <div
            ref={listboxRef}
            id={listboxId}
            role="listbox"
            className="av-agent-picker-list"
            aria-label={ariaLabel ?? triggerLabel}
            aria-activedescendant={!isSearchable ? activeDescendantId : undefined}
            tabIndex={isSearchable ? undefined : -1}
          >
            {orderedItems.length === 0 ? (
              <div className="av-agent-picker-empty" role="status">
                {emptyLabel}
              </div>
            ) : (
              groups.map((bucket, groupIdx) => {
                const headingId = bucket.name ? `${baseId}-grp-${groupIdx}` : undefined;
                const listNodes = bucket.items.map(({ item, flatIndex }) => {
                  const isSelected = item.id === selectedId;
                  const isHighlighted = flatIndex === activeIndex;
                  return (
                    <div
                      key={item.id}
                      id={optionDomId(flatIndex)}
                      role="option"
                      className="av-agent-picker-option"
                      aria-selected={isSelected}
                      aria-disabled={item.disabled || undefined}
                      data-highlighted={isHighlighted ? "true" : undefined}
                      data-selected={isSelected ? "true" : undefined}
                      data-disabled={item.disabled ? "true" : undefined}
                      onMouseEnter={() => {
                        if (!item.disabled) setActiveIndex(flatIndex);
                      }}
                      onMouseDown={(event) => {
                        event.preventDefault();
                      }}
                      onClick={() => commitSelection(item)}
                    >
                      {item.icon && (
                        <span className="av-agent-picker-option-icon" aria-hidden="true">
                          {item.icon}
                        </span>
                      )}
                      <span className="av-agent-picker-option-body">
                        <span className="av-agent-picker-option-row">
                          <span className="av-agent-picker-option-label">{item.label}</span>
                          {item.badge && (
                            <span className="av-agent-picker-option-badge">{item.badge}</span>
                          )}
                        </span>
                        {item.description && (
                          <span className="av-agent-picker-option-desc">{item.description}</span>
                        )}
                      </span>
                      <span className="av-agent-picker-option-check" aria-hidden="true">
                        {isSelected ? <CheckIcon /> : null}
                      </span>
                    </div>
                  );
                });

                if (!bucket.name) {
                  return <div key={`ungrouped-${groupIdx}`}>{listNodes}</div>;
                }

                return (
                  <div
                    key={bucket.name}
                    role="group"
                    aria-labelledby={headingId}
                    className="av-agent-picker-group"
                  >
                    <div id={headingId} className="av-agent-picker-group-label">
                      {bucket.name}
                    </div>
                    {listNodes}
                  </div>
                );
              })
            )}
          </div>

          {footer && (
            <div className="av-agent-picker-footer" data-picker-slot="footer">
              {footer}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentEffortSignalBars & AgentEffortPicker                               */
/* -------------------------------------------------------------------------- */

export type AgentEffortLevel = "low" | "medium" | "high" | "xhigh" | "max";

export interface AgentEffortOption {
  id: AgentEffortLevel;
  label: string;
  description?: string;
  bars: 1 | 2 | 3 | 4;
}

export const AGENT_DEFAULT_EFFORT_OPTIONS: readonly AgentEffortOption[] = [
  { id: "low", label: "Low", description: "Fast replies for routine tasks", bars: 1 },
  { id: "medium", label: "Medium", description: "Balanced reasoning and latency", bars: 2 },
  { id: "high", label: "High", description: "Deeper reasoning for complex changes", bars: 3 },
  { id: "xhigh", label: "Extra High", description: "Maximum reasoning depth", bars: 4 },
];

const EFFORT_LEVEL_TO_BARS: Record<AgentEffortLevel, 1 | 2 | 3 | 4> = {
  low: 1,
  medium: 2,
  high: 3,
  xhigh: 4,
  max: 4,
};

export interface AgentEffortSignalBarsProps {
  level?: AgentEffortLevel;
  activeBars?: 1 | 2 | 3 | 4;
  className?: string;
}

const SIGNAL_BAR_RECTS = [
  { x: 1.5, y: 10, width: 2.2, height: 4 },
  { x: 5, y: 7.5, width: 2.2, height: 6.5 },
  { x: 8.5, y: 5, width: 2.2, height: 9 },
  { x: 12, y: 2, width: 2.2, height: 12 },
] as const;

export function AgentEffortSignalBars({
  level,
  activeBars,
  className,
}: AgentEffortSignalBarsProps) {
  const count = activeBars ?? (level ? EFFORT_LEVEL_TO_BARS[level] : 2);
  return (
    <svg
      className={joinClass("av-agent-effort-bars", className)}
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      data-active-bars={count}
      aria-hidden="true"
    >
      {SIGNAL_BAR_RECTS.map((bar, index) => {
        const active = index < count;
        return (
          <rect
            key={index}
            x={bar.x}
            y={bar.y}
            width={bar.width}
            height={bar.height}
            rx="0.75"
            fill="currentColor"
            opacity={active ? 1 : 0.24}
            className={
              active
                ? "av-agent-effort-bar av-agent-effort-bar-active"
                : "av-agent-effort-bar"
            }
          />
        );
      })}
    </svg>
  );
}

export interface AgentEffortPickerProps {
  value: AgentEffortLevel;
  onChange: (level: AgentEffortLevel) => void;
  options?: readonly AgentEffortOption[];
  disabled?: boolean;
  align?: "start" | "end";
  placement?: "top" | "bottom";
  ariaLabel?: string;
  className?: string;
}

export function AgentEffortPicker({
  value,
  onChange,
  options = AGENT_DEFAULT_EFFORT_OPTIONS,
  disabled = false,
  align = "start",
  placement = "top",
  ariaLabel = "Reasoning effort",
  className,
}: AgentEffortPickerProps) {
  const activeOption = useMemo(
    () => options.find((option) => option.id === value),
    [options, value],
  );

  const pickerItems = useMemo<readonly AgentOptionItem[]>(
    () =>
      options.map((option) => ({
        id: option.id,
        label: option.label,
        description: option.description,
        icon: <AgentEffortSignalBars level={option.id} activeBars={option.bars} />,
      })),
    [options],
  );

  return (
    <AgentOptionPicker
      className={joinClass("av-agent-effort-picker", className)}
      items={pickerItems}
      selectedId={value}
      onSelect={(item) => onChange(item.id as AgentEffortLevel)}
      triggerLabel={activeOption?.label ?? value}
      triggerIcon={
        <AgentEffortSignalBars level={value} activeBars={activeOption?.bars} />
      }
      searchable={false}
      align={align}
      placement={placement}
      disabled={disabled}
      ariaLabel={ariaLabel}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentModeSelector                                                       */
/* -------------------------------------------------------------------------- */

export interface AgentExecutionModeOption {
  id: string;
  label: string;
  description?: string;
  badge?: string;
  icon?: ReactNode;
  tone?: "neutral" | "info" | "warning" | "danger";
}

export interface AgentModeSelectorProps {
  modes: readonly AgentExecutionModeOption[];
  value: string;
  onChange: (modeId: string) => void;
  variant?: "segmented" | "picker";
  disabled?: boolean;
  align?: "start" | "end";
  placement?: "top" | "bottom";
  ariaLabel?: string;
  className?: string;
}

function ModeToneDot({ tone = "neutral" }: { tone?: AgentExecutionModeOption["tone"] }) {
  return <span className="av-agent-mode-dot" data-tone={tone} aria-hidden="true" />;
}

export function AgentModeSelector({
  modes,
  value,
  onChange,
  variant = "picker",
  disabled = false,
  align = "start",
  placement = "top",
  ariaLabel = "Execution mode",
  className,
}: AgentModeSelectorProps) {
  const activeMode = useMemo(
    () => modes.find((mode) => mode.id === value),
    [modes, value],
  );
  const activeTone = activeMode?.tone ?? "neutral";

  const pickerItems = useMemo<readonly AgentOptionItem[]>(
    () =>
      modes.map((mode) => ({
        id: mode.id,
        label: mode.label,
        description: mode.description,
        badge: mode.badge,
        icon: mode.icon ?? <ModeToneDot tone={mode.tone} />,
      })),
    [modes],
  );

  if (variant === "segmented") {
    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
      if (disabled || modes.length === 0) return;
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const currentIdx = modes.findIndex((mode) => mode.id === value);
      const delta = event.key === "ArrowRight" ? 1 : -1;
      const nextIdx = (((currentIdx < 0 ? 0 : currentIdx) + delta) % modes.length + modes.length) % modes.length;
      const nextMode = modes[nextIdx];
      if (nextMode) onChange(nextMode.id);
    };

    return (
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        data-tone={activeTone}
        className={joinClass("av-agent-mode-segmented", className)}
        onKeyDown={handleKeyDown}
      >
        {modes.map((mode) => {
          const selected = mode.id === value;
          return (
            <button
              key={mode.id}
              type="button"
              role="radio"
              aria-checked={selected}
              data-selected={selected ? "true" : undefined}
              data-tone={mode.tone ?? "neutral"}
              disabled={disabled}
              title={mode.description ?? mode.label}
              className="av-agent-mode-segment"
              onClick={() => onChange(mode.id)}
            >
              {mode.icon ? (
                <span className="av-agent-mode-segment-icon" aria-hidden="true">
                  {mode.icon}
                </span>
              ) : mode.tone && mode.tone !== "neutral" ? (
                <ModeToneDot tone={mode.tone} />
              ) : null}
              <span>{mode.label}</span>
              {mode.badge && <span className="av-agent-mode-badge">{mode.badge}</span>}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className={joinClass("av-agent-mode-picker-wrap", className)}
      data-tone={activeTone}
    >
      <AgentOptionPicker
        className="av-agent-mode-picker"
        items={pickerItems}
        selectedId={value}
        onSelect={(item) => onChange(item.id)}
        triggerLabel={activeMode?.label ?? ariaLabel}
        triggerIcon={activeMode?.icon ?? <ModeToneDot tone={activeTone} />}
        searchable={false}
        align={align}
        placement={placement}
        disabled={disabled}
        ariaLabel={ariaLabel}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. AgentContextMeter                                                       */
/* -------------------------------------------------------------------------- */

export interface AgentContextUsage {
  usedTokens: number;
  maxTokens: number;
  inputTokens?: number;
  outputTokens?: number;
  cachedTokens?: number;
  reasoningTokens?: number;
  estimatedCostUsd?: number;
  sessionTotalTokens?: number;
  rateLimitPercent?: number;
  rateLimitLabel?: string;
}

export interface AgentContextMeterLabels {
  triggerAriaLabel: string;
  title: string;
  inputTokens: string;
  outputTokens: string;
  cachedTokens: string;
  cacheHit: string;
  reasoningTokens: string;
  sessionTotal: string;
  estimatedCost: string;
  rateLimit: string;
  autoCompact: string;
  compact: string;
  compacting: string;
  openMemory: string;
}

const DEFAULT_CONTEXT_LABELS: AgentContextMeterLabels = {
  triggerAriaLabel: "Context window usage",
  title: "Context Window",
  inputTokens: "Input",
  outputTokens: "Output",
  cachedTokens: "Cached",
  cacheHit: "Cache hit",
  reasoningTokens: "Reasoning",
  sessionTotal: "Session total",
  estimatedCost: "Estimated cost",
  rateLimit: "Rate limit",
  autoCompact: "Auto-compact",
  compact: "Compact context",
  compacting: "Compacting...",
  openMemory: "Memory",
};

export interface AgentContextMeterProps {
  usage: AgentContextUsage;
  autoCompact?: boolean;
  onToggleAutoCompact?: (enabled: boolean) => void;
  onCompact?: () => void;
  compacting?: boolean;
  onOpenMemory?: () => void;
  placement?: "top" | "bottom";
  align?: "start" | "end";
  labels?: Partial<AgentContextMeterLabels>;
  className?: string;
}

const RING_RADIUS = 6;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function AgentContextMeter({
  usage,
  autoCompact = false,
  onToggleAutoCompact,
  onCompact,
  compacting = false,
  onOpenMemory,
  placement = "top",
  align = "end",
  labels,
  className,
}: AgentContextMeterProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverId = useId();

  useOverlayOcclusion(open);

  const l = { ...DEFAULT_CONTEXT_LABELS, ...labels };

  const used = Math.max(0, Number.isFinite(usage.usedTokens) ? usage.usedTokens : 0);
  const max = Math.max(0, Number.isFinite(usage.maxTokens) ? usage.maxTokens : 0);
  const rawPercent = max > 0 ? (used / max) * 100 : 0;
  const displayPercent = Math.min(100, Math.max(0, Math.round(rawPercent)));
  const clampedRatio = Math.min(1, Math.max(0, rawPercent / 100));
  const dashOffset = RING_CIRCUMFERENCE * (1 - clampedRatio);
  const tone: "normal" | "warning" | "danger" =
    rawPercent >= 90 ? "danger" : rawPercent >= 80 ? "warning" : "normal";

  const cacheBase =
    typeof usage.inputTokens === "number" && usage.inputTokens > 0
      ? usage.inputTokens
      : used > 0
        ? used
        : 0;
  const cacheHitPercent =
    typeof usage.cachedTokens === "number" && cacheBase > 0
      ? Math.min(100, Math.max(0, Math.round((usage.cachedTokens / cacheBase) * 100)))
      : undefined;

  const rateLimitPercent =
    typeof usage.rateLimitPercent === "number" && Number.isFinite(usage.rateLimitPercent)
      ? Math.min(100, Math.max(0, Math.round(usage.rateLimitPercent)))
      : undefined;
  const rateLimitTone: "normal" | "warning" | "danger" =
    rateLimitPercent !== undefined
      ? rateLimitPercent >= 90
        ? "danger"
        : rateLimitPercent >= 80
          ? "warning"
          : "normal"
      : "normal";

  const closePopover = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus?.({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: Event) => {
      const target = event.target as Node | null;
      if (target && rootRef.current?.contains(target)) return;
      closePopover(false);
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        closePopover(true);
      }
    };
    document.addEventListener("pointerdown", handleOutside, true);
    document.addEventListener("mousedown", handleOutside, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutside, true);
      document.removeEventListener("mousedown", handleOutside, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, closePopover]);

  const tokenSummary = `${formatTokenCount(used)} / ${formatTokenCount(max)}`;

  return (
    <div
      ref={rootRef}
      className={joinClass("av-agent-context-meter", className)}
      data-tone={tone}
      data-open={open ? "true" : "false"}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closePopover(true);
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="av-agent-context-trigger"
        data-tone={tone}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-label={`${l.triggerAriaLabel}: ${displayPercent}% (${tokenSummary})`}
        title={`${l.title} · ${tokenSummary} (${displayPercent}%)`}
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg
          className="av-agent-context-ring"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          aria-hidden="true"
        >
          <circle
            className="av-agent-context-ring-track"
            cx="8"
            cy="8"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="2"
          />
          <circle
            className="av-agent-context-ring-fill"
            cx="8"
            cy="8"
            r={RING_RADIUS}
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 8 8)"
          />
        </svg>
        <span className="av-agent-context-percent">{displayPercent}%</span>
      </button>

      {open && (
        <div
          id={popoverId}
          role="region"
          aria-label={l.title}
          className="av-agent-context-popover"
          data-placement={placement}
          data-align={align}
          data-tone={tone}
        >
          <div className="av-agent-context-head">
            <span className="av-agent-context-title">{l.title}</span>
            <span className="av-agent-context-summary">{tokenSummary}</span>
          </div>

          <div
            className="av-agent-context-bar"
            role="progressbar"
            aria-label={l.title}
            aria-valuenow={displayPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            data-tone={tone}
          >
            <div
              className="av-agent-context-bar-fill"
              style={{ width: `${Math.min(100, Math.max(0, rawPercent))}%` }}
            />
          </div>

          <dl className="av-agent-context-stats">
            {typeof usage.inputTokens === "number" && (
              <div className="av-agent-context-stat">
                <dt>{l.inputTokens}</dt>
                <dd>{formatTokenCount(usage.inputTokens)}</dd>
              </div>
            )}
            {typeof usage.outputTokens === "number" && (
              <div className="av-agent-context-stat">
                <dt>{l.outputTokens}</dt>
                <dd>{formatTokenCount(usage.outputTokens)}</dd>
              </div>
            )}
            {typeof usage.cachedTokens === "number" && (
              <div className="av-agent-context-stat">
                <dt>{l.cachedTokens}</dt>
                <dd>
                  {formatTokenCount(usage.cachedTokens)}
                  {cacheHitPercent !== undefined ? ` (${cacheHitPercent}%)` : ""}
                </dd>
              </div>
            )}
            {typeof usage.reasoningTokens === "number" && (
              <div className="av-agent-context-stat">
                <dt>{l.reasoningTokens}</dt>
                <dd>{formatTokenCount(usage.reasoningTokens)}</dd>
              </div>
            )}
            {typeof usage.sessionTotalTokens === "number" && (
              <div className="av-agent-context-stat">
                <dt>{l.sessionTotal}</dt>
                <dd>{formatTokenCount(usage.sessionTotalTokens)}</dd>
              </div>
            )}
            {typeof usage.estimatedCostUsd === "number" && (
              <div className="av-agent-context-stat">
                <dt>{l.estimatedCost}</dt>
                <dd>{formatUsd(usage.estimatedCostUsd)}</dd>
              </div>
            )}
          </dl>

          {rateLimitPercent !== undefined && (
            <div className="av-agent-context-rate" data-tone={rateLimitTone}>
              <div className="av-agent-context-rate-head">
                <span>{usage.rateLimitLabel ?? l.rateLimit}</span>
                <span className="av-agent-context-rate-val">{rateLimitPercent}%</span>
              </div>
              <div
                className="av-agent-context-bar av-agent-context-bar-thin"
                role="progressbar"
                aria-label={usage.rateLimitLabel ?? l.rateLimit}
                aria-valuenow={rateLimitPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                data-tone={rateLimitTone}
              >
                <div
                  className="av-agent-context-bar-fill"
                  style={{ width: `${rateLimitPercent}%` }}
                />
              </div>
            </div>
          )}

          {onToggleAutoCompact && (
            <div className="av-agent-context-toggle-row">
              <span className="av-agent-context-toggle-label">{l.autoCompact}</span>
              <button
                type="button"
                role="switch"
                aria-checked={autoCompact}
                aria-label={l.autoCompact}
                className="av-agent-switch"
                data-checked={autoCompact ? "true" : "false"}
                onClick={() => onToggleAutoCompact(!autoCompact)}
              >
                <span className="av-agent-switch-thumb" aria-hidden="true" />
              </button>
            </div>
          )}

          {(onCompact || onOpenMemory) && (
            <div className="av-agent-context-actions">
              {onCompact && (
                <button
                  type="button"
                  className="av-agent-context-action av-agent-context-action-primary"
                  disabled={compacting}
                  onClick={onCompact}
                >
                  {compacting ? l.compacting : l.compact}
                </button>
              )}
              {onOpenMemory && (
                <button
                  type="button"
                  className="av-agent-context-action"
                  onClick={() => {
                    closePopover(false);
                    onOpenMemory();
                  }}
                >
                  {l.openMemory}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. AgentPromptQueue                                                        */
/* -------------------------------------------------------------------------- */

export interface AgentQueuedPrompt {
  id: string;
  text: string;
  createdAt?: Date;
  badge?: string;
}

export interface AgentPromptQueueLabels {
  queued: (count: number) => string;
  steer: string;
  edit: string;
  remove: string;
  clearAll: string;
  regionLabel: string;
}

const DEFAULT_QUEUE_LABELS: AgentPromptQueueLabels = {
  queued: (count) => `Queued (${count})`,
  steer: "Steer",
  edit: "Edit",
  remove: "Remove",
  clearAll: "Clear all",
  regionLabel: "Queued prompts",
};

export interface AgentPromptQueueProps {
  items: readonly AgentQueuedPrompt[];
  onSteer?: (item: AgentQueuedPrompt) => void;
  onEdit?: (item: AgentQueuedPrompt) => void;
  onRemove?: (item: AgentQueuedPrompt) => void;
  onClearAll?: () => void;
  defaultExpanded?: boolean;
  labels?: Partial<AgentPromptQueueLabels>;
  className?: string;
}

export function AgentPromptQueue({
  items,
  onSteer,
  onEdit,
  onRemove,
  onClearAll,
  defaultExpanded = true,
  labels,
  className,
}: AgentPromptQueueProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const listId = useId();

  if (items.length === 0) return null;

  const l = { ...DEFAULT_QUEUE_LABELS, ...labels };

  return (
    <section
      className={joinClass("av-agent-queue", className)}
      aria-label={l.regionLabel}
      data-expanded={expanded ? "true" : "false"}
    >
      <div className="av-agent-queue-head">
        <button
          type="button"
          className="av-agent-queue-toggle"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((prev) => !prev)}
        >
          <span className="av-agent-queue-pill">{l.queued(items.length)}</span>
          <ChevronDownIcon />
        </button>
        {onClearAll && (
          <button
            type="button"
            className="av-agent-queue-clear"
            onClick={onClearAll}
          >
            {l.clearAll}
          </button>
        )}
      </div>

      {expanded && (
        <ol id={listId} className="av-agent-queue-list">
          {items.map((item, idx) => (
            <li key={item.id} className="av-agent-queue-item">
              <span className="av-agent-queue-index" aria-hidden="true">
                {idx + 1}
              </span>
              <span className="av-agent-queue-body">
                <span className="av-agent-queue-text" title={item.text}>
                  {item.text}
                </span>
                {item.badge && (
                  <span className="av-agent-queue-badge">{item.badge}</span>
                )}
              </span>
              {(onSteer || onEdit || onRemove) && (
                <span className="av-agent-queue-actions">
                  {onSteer && (
                    <button
                      type="button"
                      className="av-agent-queue-btn av-agent-queue-steer"
                      data-queue-action="steer"
                      onClick={() => onSteer(item)}
                    >
                      {l.steer}
                    </button>
                  )}
                  {onEdit && (
                    <button
                      type="button"
                      className="av-agent-queue-btn"
                      data-queue-action="edit"
                      onClick={() => onEdit(item)}
                    >
                      {l.edit}
                    </button>
                  )}
                  {onRemove && (
                    <button
                      type="button"
                      className="av-agent-queue-btn av-agent-queue-remove"
                      data-queue-action="remove"
                      aria-label={`${l.remove}: ${item.text}`}
                      title={l.remove}
                      onClick={() => onRemove(item)}
                    >
                      <CloseIcon size={11} />
                    </button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. AgentComposerChips                                                      */
/* -------------------------------------------------------------------------- */

export type AgentComposerChipKind =
  | "file"
  | "image"
  | "target"
  | "skill"
  | "quote"
  | "scene"
  | "thread";

export interface AgentComposerChip {
  id: string;
  kind: AgentComposerChipKind;
  label: string;
  detail?: string;
  badge?: string;
  previewUrl?: string;
  online?: boolean;
  removable?: boolean;
}

export interface AgentComposerChipsLabels {
  regionLabel: string;
  remove: (label: string) => string;
  inspect: (label: string) => string;
  more: (count: number) => string;
  less: string;
}

const DEFAULT_CHIPS_LABELS: AgentComposerChipsLabels = {
  regionLabel: "Attached context",
  remove: (label) => `Remove ${label}`,
  inspect: (label) => `Inspect ${label}`,
  more: (count) => `+${count} more`,
  less: "Show less",
};

export interface AgentComposerChipsProps {
  chips: readonly AgentComposerChip[];
  onInspect?: (chip: AgentComposerChip) => void;
  onRemove?: (chip: AgentComposerChip) => void;
  maxVisible?: number;
  labels?: Partial<AgentComposerChipsLabels>;
  className?: string;
}

function ChipKindIcon({ kind }: { kind: AgentComposerChipKind }) {
  switch (kind) {
    case "image":
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <rect x="2" y="2.5" width="12" height="11" rx="2" />
          <circle cx="5.7" cy="6" r="1.1" fill="currentColor" stroke="none" />
          <path d="m3 11.5 3.3-3.2 2.4 2.3 1.8-1.8 2.5 2.7" />
        </svg>
      );
    case "target":
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="8" cy="8" r="5.5" />
          <circle cx="8" cy="8" r="2" />
        </svg>
      );
    case "skill":
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
          <path d="M8.8 1.8 3.5 9h4.2L7.2 14.2 12.5 7H8.3l.5-5.2Z" />
        </svg>
      );
    case "quote":
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M3 4.5h10M3 8h7M3 11.5h5" />
        </svg>
      );
    case "scene":
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
          <path d="M8 2 13.5 5v6L8 14 2.5 11V5L8 2Z" />
          <path d="M8 8v6M8 8l5.5-3M8 8 2.5 5" />
        </svg>
      );
    case "thread":
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 3.5h10a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H6.5L3 14v-2.5H3a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1Z" />
        </svg>
      );
    case "file":
    default:
      return (
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 2h5.5L13 5.5V14H4V2Z" />
          <path d="M9.5 2v3.5H13" />
        </svg>
      );
  }
}

export function AgentComposerChips({
  chips,
  onInspect,
  onRemove,
  maxVisible,
  labels,
  className,
}: AgentComposerChipsProps) {
  const [showAll, setShowAll] = useState(false);

  if (chips.length === 0) return null;

  const l = { ...DEFAULT_CHIPS_LABELS, ...labels };
  const limit =
    typeof maxVisible === "number" && maxVisible > 0 ? Math.floor(maxVisible) : undefined;
  const hasOverflow = Boolean(limit && chips.length > limit);
  const visibleChips = hasOverflow && !showAll ? chips.slice(0, limit) : chips;
  const hiddenCount = hasOverflow ? chips.length - visibleChips.length : 0;

  return (
    <div
      className={joinClass("av-agent-chips", className)}
      role="list"
      aria-label={l.regionLabel}
    >
      {visibleChips.map((chip) => {
        const preview = safePreviewUrl(chip.previewUrl);
        const canRemove = Boolean(onRemove) && chip.removable !== false;

        const content = (
          <>
            {preview ? (
              <img
                src={preview}
                alt=""
                className="av-agent-chip-thumb"
              />
            ) : (
              <span className="av-agent-chip-icon" aria-hidden="true">
                <ChipKindIcon kind={chip.kind} />
              </span>
            )}
            {typeof chip.online === "boolean" && (
              <span
                className="av-agent-chip-dot"
                data-online={chip.online ? "true" : "false"}
                aria-hidden="true"
              />
            )}
            <span className="av-agent-chip-label" title={chip.label}>
              {chip.label}
            </span>
            {chip.badge && <span className="av-agent-chip-badge">{chip.badge}</span>}
            {chip.detail && (
              <span className="av-agent-chip-detail" title={chip.detail}>
                {chip.detail}
              </span>
            )}
          </>
        );

        return (
          <div
            key={chip.id}
            role="listitem"
            className="av-agent-chip"
            data-kind={chip.kind}
          >
            {onInspect ? (
              <button
                type="button"
                className="av-agent-chip-body av-agent-chip-interactive"
                aria-label={l.inspect(chip.label)}
                onClick={() => onInspect(chip)}
              >
                {content}
              </button>
            ) : (
              <span className="av-agent-chip-body">{content}</span>
            )}
            {canRemove && (
              <button
                type="button"
                className="av-agent-chip-remove"
                aria-label={l.remove(chip.label)}
                onClick={() => onRemove?.(chip)}
              >
                <CloseIcon size={11} />
              </button>
            )}
          </div>
        );
      })}

      {hasOverflow && (
        <button
          type="button"
          className="av-agent-chip-overflow"
          aria-expanded={showAll}
          onClick={() => setShowAll((prev) => !prev)}
        >
          {showAll ? l.less : l.more(hiddenCount)}
        </button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. AgentPromptSuggestions                                                  */
/* -------------------------------------------------------------------------- */

export interface AgentPromptSuggestion {
  id: string;
  label: string;
  prompt: string;
  description?: string;
  category?: string;
  icon?: ReactNode;
}

export interface AgentPromptSuggestionsProps {
  suggestions: readonly AgentPromptSuggestion[];
  onSelect: (suggestion: AgentPromptSuggestion) => void;
  variant?: "cards" | "pills";
  title?: string;
  disabled?: boolean;
  className?: string;
}

export function AgentPromptSuggestions({
  suggestions,
  onSelect,
  variant = "pills",
  title,
  disabled = false,
  className,
}: AgentPromptSuggestionsProps) {
  if (suggestions.length === 0) return null;

  return (
    <section
      className={joinClass(
        "av-agent-suggestions",
        `av-agent-suggestions-${variant}`,
        className,
      )}
      data-variant={variant}
      aria-label={title ?? "Prompt suggestions"}
    >
      {title && <div className="av-agent-suggestions-title">{title}</div>}
      <div className="av-agent-suggestions-grid">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion.id}
            type="button"
            className="av-agent-suggestion"
            disabled={disabled}
            title={suggestion.description ?? suggestion.prompt}
            onClick={() => onSelect(suggestion)}
          >
            {variant === "cards" && suggestion.category && (
              <span className="av-agent-suggestion-category">{suggestion.category}</span>
            )}
            <span className="av-agent-suggestion-head">
              {suggestion.icon && (
                <span className="av-agent-suggestion-icon" aria-hidden="true">
                  {suggestion.icon}
                </span>
              )}
              <span className="av-agent-suggestion-label">{suggestion.label}</span>
            </span>
            {variant === "cards" && suggestion.description && (
              <span className="av-agent-suggestion-desc">{suggestion.description}</span>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
