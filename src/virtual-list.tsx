import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";

export interface AgentVirtualListHandle {
  scrollToIndex: (index: number, align?: "start" | "center" | "end") => void;
}

export interface AgentVirtualListProps<T> {
  items: readonly T[];
  itemHeight: number;
  height?: number | string;
  overscan?: number;
  getKey: (item: T, index: number) => string | number;
  renderItem: (item: T, index: number) => ReactNode;
  emptyState?: ReactNode;
  ariaLabel?: string;
  className?: string;
  listRef?: Ref<AgentVirtualListHandle>;
}

/**
 * Fixed-height windowed list for large message histories, artifact tables, or
 * picker lists. Mounts only the visible viewport slice plus `overscan` rows
 * with strict CSS layout/paint containment for steady 60 fps scrolling.
 */
export function AgentVirtualList<T>({
  items,
  itemHeight,
  height = 360,
  overscan = 5,
  getKey,
  renderItem,
  emptyState,
  ariaLabel,
  className,
  listRef,
}: AgentVirtualListProps<T>) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [measuredHeight, setMeasuredHeight] = useState(0);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const syncHeight = () => {
      if (el.clientHeight > 0) setMeasuredHeight(el.clientHeight);
    };
    syncHeight();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(syncHeight);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const rootClass = className ? `av-agent-virtual-list ${className}` : "av-agent-virtual-list";
  const safeItemHeight = Math.max(1, itemHeight);
  const safeOverscan = Math.max(0, overscan);
  const fallbackHeight = typeof height === "number" && Number.isFinite(height) && height > 0 ? height : 360;
  const viewportHeight = measuredHeight > 0 ? measuredHeight : fallbackHeight;

  useImperativeHandle(
    listRef,
    () => ({
      scrollToIndex(index: number, align: "start" | "center" | "end" = "start") {
        const el = viewportRef.current;
        if (!el || items.length === 0) return;
        const clamped = Math.max(0, Math.min(items.length - 1, index));
        const itemTop = clamped * safeItemHeight;
        const nextTop =
          align === "center"
            ? itemTop - (viewportHeight - safeItemHeight) * 0.5
            : align === "end"
              ? itemTop - viewportHeight + safeItemHeight
              : itemTop;
        const maxTop = Math.max(0, items.length * safeItemHeight - viewportHeight);
        const bounded = Math.max(0, Math.min(maxTop, nextTop));
        el.scrollTop = bounded;
        setScrollTop(bounded);
      },
    }),
    [items.length, safeItemHeight, viewportHeight],
  );

  if (items.length === 0) {
    return (
      <div
        ref={viewportRef}
        className={rootClass}
        aria-label={ariaLabel}
        style={{ height, overflowY: "auto", position: "relative", contain: "strict" }}
      >
        {emptyState ?? null}
      </div>
    );
  }

  const totalHeight = items.length * safeItemHeight;
  const maxScroll = Math.max(0, totalHeight - viewportHeight);
  const clampedScrollTop = Math.min(Math.max(0, scrollTop), maxScroll);
  const rawStart = Math.floor(clampedScrollTop / safeItemHeight);
  const visibleCount = Math.ceil(viewportHeight / safeItemHeight);
  const startIndex = Math.max(0, rawStart - safeOverscan);
  const endIndex = Math.min(items.length - 1, rawStart + visibleCount + safeOverscan);

  const slice: ReactNode[] = [];
  for (let index = startIndex; index <= endIndex; index += 1) {
    const item = items[index];
    slice.push(
      <div
        key={getKey(item, index)}
        className="av-agent-virtual-list-item"
        data-index={index}
        style={{ height: safeItemHeight, contain: "layout style paint" }}
      >
        {renderItem(item, index)}
      </div>,
    );
  }

  return (
    <div
      ref={viewportRef}
      className={rootClass}
      aria-label={ariaLabel}
      onScroll={(event) => {
        const nextTop = event.currentTarget.scrollTop;
        setScrollTop((prev) => (prev === nextTop ? prev : nextTop));
      }}
      style={{ height, overflowY: "auto", position: "relative", contain: "strict" }}
    >
      <div
        className="av-agent-virtual-list-spacer"
        style={{ height: totalHeight, position: "relative", width: "100%" }}
      >
        <div
          className="av-agent-virtual-list-window"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            willChange: "transform",
            transform: `translateY(${startIndex * safeItemHeight}px)`,
          }}
        >
          {slice}
        </div>
      </div>
    </div>
  );
}
