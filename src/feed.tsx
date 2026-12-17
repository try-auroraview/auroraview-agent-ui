"use client";

import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

/* -------------------------------------------------------------------------- */
/* Module-Level SWR Image & View Caches (Zero-Flash Across View Switches)     */
/* -------------------------------------------------------------------------- */

const MAX_DECODED_IMAGES = 1024;
const decodedImages = new Set<string>();

/**
 * Bounded cache tracking image URLs that have already decoded in this session.
 * Components initialize `loaded = AgentDecodedImageCache.has(url)` so switching
 * tabs/views back to a feed renders cached thumbnails immediately with zero blink.
 */
export const AgentDecodedImageCache = {
  has(url?: string | null): boolean {
    return Boolean(url && decodedImages.has(url));
  },
  markLoaded(url?: string | null): void {
    if (!url) return;
    if (decodedImages.has(url)) return;
    if (decodedImages.size >= MAX_DECODED_IMAGES) {
      const oldest = decodedImages.values().next().value;
      if (oldest !== undefined) decodedImages.delete(oldest);
    }
    decodedImages.add(url);
  },
  clear(): void {
    decodedImages.clear();
  },
};

export interface AgentFeedViewSnapshot {
  scrollTop: number;
  visibleCount: number;
  meta?: Record<string, unknown>;
}

const MAX_FEED_SNAPSHOTS = 64;
const feedSnapshots = new Map<string, AgentFeedViewSnapshot>();

/**
 * Module-level view-state cache keyed by `cacheKey` so unmounting and remounting
 * a feed preserves scroll offset, revealed batch count, and active topic filter.
 */
export const AgentFeedViewCache = {
  get(key?: string): AgentFeedViewSnapshot | undefined {
    return key ? feedSnapshots.get(key) : undefined;
  },
  set(key: string, patch: Partial<AgentFeedViewSnapshot>): void {
    const prev = feedSnapshots.get(key) ?? { scrollTop: 0, visibleCount: 24 };
    if (!feedSnapshots.has(key) && feedSnapshots.size >= MAX_FEED_SNAPSHOTS) {
      const oldest = feedSnapshots.keys().next().value;
      if (oldest !== undefined) feedSnapshots.delete(oldest);
    }
    feedSnapshots.set(key, {
      ...prev,
      ...patch,
      meta: patch.meta ? { ...(prev.meta ?? {}), ...patch.meta } : prev.meta,
    });
  },
  clear(key?: string): void {
    if (key) feedSnapshots.delete(key);
    else feedSnapshots.clear();
  },
};

/* -------------------------------------------------------------------------- */
/* Prefix-Stable Balanced Masonry Column Distribution                         */
/* -------------------------------------------------------------------------- */

export interface MasonryEntry<T> {
  item: T;
  index: number;
  estimatedHeight: number;
}

/**
 * Greedily assigns items `0..N-1` to the currently shortest column.
 *
 * Prefix-stability invariant: appending new items `N..N+K` NEVER alters the
 * column placement of any earlier item `0..N-1`, eliminating the column-reflow
 * jumps inherent in CSS `columns-*` layouts during infinite scrolling.
 */
export function distributeMasonryColumns<T>(
  items: readonly T[],
  columnCount: number,
  estimateItemHeight?: (item: T, index: number) => number,
): MasonryEntry<T>[][] {
  const cols = Math.max(1, Math.floor(columnCount));
  const buckets: MasonryEntry<T>[][] = Array.from({ length: cols }, () => []);
  const heights = new Array<number>(cols).fill(0);

  for (let index = 0; index < items.length; index++) {
    const item = items[index]!;
    const rawEst = estimateItemHeight ? estimateItemHeight(item, index) : 320;
    const est = Number.isFinite(rawEst) && rawEst > 40 ? rawEst : 320;

    let shortestCol = 0;
    let minHeight = heights[0]!;
    for (let c = 1; c < cols; c++) {
      if (heights[c]! < minHeight) {
        minHeight = heights[c]!;
        shortestCol = c;
      }
    }

    buckets[shortestCol]!.push({ item, index, estimatedHeight: est });
    heights[shortestCol] = minHeight + est;
  }

  return buckets;
}

/* -------------------------------------------------------------------------- */
/* AgentProgressiveFeed Component                                             */
/* -------------------------------------------------------------------------- */

export type AgentFeedLayout = "stream" | "masonry";

export interface AgentProgressiveFeedLabels {
  loadMore: string;
  loadingMore: string;
  showingCount: (visible: number, total: number) => string;
  freshBanner: (count: number) => string;
  revalidating: string;
}

const DEFAULT_FEED_LABELS: AgentProgressiveFeedLabels = {
  loadMore: "Load more",
  loadingMore: "Loading…",
  showingCount: (visible, total) => `${visible} / ${total}`,
  freshBanner: (count) => `↑ ${count} new`,
  revalidating: "Updating feed…",
};

export interface AgentProgressiveFeedProps<T> {
  items: readonly T[];
  getKey: (item: T, index: number) => string | number;
  renderItem: (item: T, index: number) => ReactNode;
  layout?: AgentFeedLayout;
  /** Fixed column override for masonry mode; otherwise derived responsively from container width. */
  columns?: number;
  /** Minimum column width in pixels for responsive masonry calculation (default 280). */
  minColumnWidth?: number;
  /** Maximum column count for responsive masonry (default 3). */
  maxColumns?: number;
  /** Estimated card height in px for balanced column distribution and `contain-intrinsic-size`. */
  estimateItemHeight?: (item: T, index: number) => number;
  /** Initial batch rendered on mount so 10,000-item lists paint immediately (default 24). */
  initialBatchSize?: number;
  /** Additional items revealed per scroll step (default 24). */
  batchSize?: number;
  /** IntersectionObserver rootMargin for smooth pre-fetching (default "600px"). */
  rootMargin?: string;
  /** Cache key for zero-flash scroll & revealed-count restoration across view switches. */
  cacheKey?: string;
  /** True while background SWR revalidation is running (shows subtle 2px top shimmer, never blanks content). */
  revalidating?: boolean;
  /** Newly discovered item count queued for non-disruptive top banner insertion. */
  freshItemsCount?: number;
  onApplyFreshItems?: () => void;
  /** True when the remote source has additional pages beyond `items.length`. */
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  /** Optional external scroll container ref if an ancestor owns overflow scrolling. */
  scrollContainerRef?: RefObject<HTMLElement | null>;
  emptyState?: ReactNode;
  labels?: Partial<AgentProgressiveFeedLabels>;
  className?: string;
}

const FeedCell = memo(function FeedCell({
  estimatedHeight,
  children,
}: {
  estimatedHeight: number;
  children: ReactNode;
}) {
  return (
    <div
      className="av-agent-feed-cell"
      style={{ containIntrinsicSize: `auto ${Math.round(estimatedHeight)}px` }}
    >
      {children}
    </div>
  );
});

/**
 * High-performance progressive feed supporting single-column streams and
 * prefix-stable multi-column waterfall masonry for thousands of items.
 *
 * Features:
 * - Bounded initial batch + IntersectionObserver infinite progressive loading
 * - CSS `content-visibility: auto` + `contain-intrinsic-size` offscreen skipping
 * - Zero-flash SWR revalidation bar + non-disruptive "+N new" banner
 * - Synchronous scrollTop + revealed-batch restoration via `AgentFeedViewCache`
 */
export function AgentProgressiveFeed<T>({
  items,
  getKey,
  renderItem,
  layout = "stream",
  columns: fixedColumns,
  minColumnWidth = 280,
  maxColumns = 3,
  estimateItemHeight,
  initialBatchSize = 24,
  batchSize = 24,
  rootMargin = "600px",
  cacheKey,
  revalidating = false,
  freshItemsCount = 0,
  onApplyFreshItems,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  scrollContainerRef,
  emptyState,
  labels: labelOverrides,
  className,
}: AgentProgressiveFeedProps<T>) {
  const L = { ...DEFAULT_FEED_LABELS, ...labelOverrides };
  const safeInitial = Math.max(1, initialBatchSize);
  const safeBatch = Math.max(1, batchSize);

  const cached = cacheKey ? AgentFeedViewCache.get(cacheKey) : undefined;
  const [visibleCount, setVisibleCount] = useState<number>(() =>
    Math.max(safeInitial, cached?.visibleCount ?? safeInitial),
  );
  const [measuredWidth, setMeasuredWidth] = useState<number>(960);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Restore scrollTop synchronously on remount so switching tabs has zero flash.
  useLayoutEffect(() => {
    if (!cacheKey) return;
    const snap = AgentFeedViewCache.get(cacheKey);
    const scroller = scrollContainerRef?.current;
    if (snap && scroller && snap.scrollTop > 0) {
      scroller.scrollTop = snap.scrollTop;
    }
  }, [cacheKey, scrollContainerRef]);

  // Persist scrollTop passively without causing React re-renders.
  useEffect(() => {
    if (!cacheKey) return;
    const scroller = scrollContainerRef?.current;
    if (!scroller) return;
    const onScroll = () => {
      AgentFeedViewCache.set(cacheKey, { scrollTop: scroller.scrollTop });
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      AgentFeedViewCache.set(cacheKey, { scrollTop: scroller.scrollTop });
      scroller.removeEventListener("scroll", onScroll);
    };
  }, [cacheKey, scrollContainerRef]);

  // Keep revealed batch count synced to cacheKey.
  useEffect(() => {
    if (!cacheKey) return;
    AgentFeedViewCache.set(cacheKey, { visibleCount });
  }, [cacheKey, visibleCount]);

  // Measure container width for responsive masonry columns.
  useEffect(() => {
    if (layout !== "masonry" || fixedColumns !== undefined) return;
    const el = rootRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) setMeasuredWidth(el.clientWidth);
    };
    updateWidth();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, [layout, fixedColumns]);

  const effectiveVisible = Math.min(items.length, visibleCount);
  const hasLocalMore = effectiveVisible < items.length;
  const canLoadMore = hasLocalMore || hasMore;

  const advance = useCallback(() => {
    if (hasLocalMore) {
      setVisibleCount((prev) => Math.min(items.length, prev + safeBatch));
      return;
    }
    if (hasMore && !loadingMore && onLoadMore) {
      onLoadMore();
    }
  }, [hasLocalMore, items.length, safeBatch, hasMore, loadingMore, onLoadMore]);

  // Progressive infinite loading via IntersectionObserver sentinel.
  useEffect(() => {
    if (!canLoadMore) return;
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          advance();
        }
      },
      {
        root: scrollContainerRef?.current ?? null,
        rootMargin,
      },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [canLoadMore, advance, rootMargin, scrollContainerRef]);

  const columnCount = useMemo(() => {
    if (layout !== "masonry") return 1;
    if (typeof fixedColumns === "number" && fixedColumns >= 1) {
      return Math.floor(fixedColumns);
    }
    const safeMin = Math.max(160, minColumnWidth);
    return Math.max(1, Math.min(maxColumns, Math.floor((measuredWidth + 16) / (safeMin + 16))));
  }, [layout, fixedColumns, minColumnWidth, maxColumns, measuredWidth]);

  const visibleSlice = useMemo(
    () => items.slice(0, effectiveVisible),
    [items, effectiveVisible],
  );

  const masonryColumns = useMemo(() => {
    if (layout !== "masonry") return null;
    return distributeMasonryColumns(visibleSlice, columnCount, estimateItemHeight);
  }, [layout, visibleSlice, columnCount, estimateItemHeight]);

  return (
    <div
      ref={rootRef}
      className={`av-agent-feed${className ? ` ${className}` : ""}`}
      data-testid="agent-progressive-feed"
      data-layout={layout}
      data-columns={columnCount}
      data-visible-count={effectiveVisible}
      data-total-count={items.length}
    >
      {/* Subtle 2px SWR Background Revalidation Track (Never Blanks Existing Items) */}
      <div className="av-agent-feed-swr-track" aria-hidden={!revalidating}>
        {revalidating && (
          <>
            <span className="av-agent-feed-swr-bar" />
            <span className="av-sr-only" role="status">
              {L.revalidating}
            </span>
          </>
        )}
      </div>

      {/* Non-Disruptive Fresh Items Pill */}
      {freshItemsCount > 0 && onApplyFreshItems && (
        <div className="av-agent-feed-fresh-wrap">
          <button
            type="button"
            className="av-agent-feed-fresh-pill"
            data-testid="btn-feed-apply-fresh"
            onClick={() => {
              onApplyFreshItems();
              if (scrollContainerRef?.current) {
                scrollContainerRef.current.scrollTop = 0;
              }
            }}
          >
            {L.freshBanner(freshItemsCount)}
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="av-agent-feed-empty">{emptyState ?? null}</div>
      ) : layout === "masonry" && masonryColumns ? (
        <div
          className="av-agent-feed-masonry"
          style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}
        >
          {masonryColumns.map((col, colIdx) => (
            <div key={colIdx} className="av-agent-feed-col" data-col-index={colIdx}>
              {col.map((entry) => (
                <FeedCell
                  key={getKey(entry.item, entry.index)}
                  estimatedHeight={entry.estimatedHeight}
                >
                  {renderItem(entry.item, entry.index)}
                </FeedCell>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="av-agent-feed-stream">
          {visibleSlice.map((item, index) => {
            const est = estimateItemHeight ? estimateItemHeight(item, index) : 280;
            return (
              <FeedCell key={getKey(item, index)} estimatedHeight={est}>
                {renderItem(item, index)}
              </FeedCell>
            );
          })}
        </div>
      )}

      {/* Progressive Infinite Scroll Sentinel & Compact Manual Fallback */}
      {canLoadMore && (
        <div ref={sentinelRef} className="av-agent-feed-sentinel" data-testid="feed-load-sentinel">
          <button
            type="button"
            className="av-agent-feed-more-btn"
            data-testid="btn-feed-load-more"
            disabled={loadingMore}
            onClick={advance}
          >
            <span>{loadingMore ? L.loadingMore : L.loadMore}</span>
            {hasLocalMore && (
              <span className="av-agent-feed-more-count">
                {L.showingCount(effectiveVisible, items.length)}
              </span>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
