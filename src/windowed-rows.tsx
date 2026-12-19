"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";

export const WINDOWING_THRESHOLD = 100;

export interface WindowedRow {
  key: string;
  estimate: number;
  render: () => ReactNode;
  focusable?: boolean;
}

interface WindowedRowsProps {
  rows: readonly WindowedRow[];
  selectedKey?: string | null;
  className?: string;
  scrollRef?: RefObject<HTMLDivElement | null>;
  followBottom?: boolean;
  gap?: string;
}

/** A single measured window across groups, sharing the host's scroll viewport. */
export function WindowedRows({ rows, selectedKey, className, scrollRef, followBottom = false, gap }: WindowedRowsProps) {
  const ownScrollRef = useRef<HTMLDivElement>(null);
  const viewportRef = scrollRef ?? ownScrollRef;
  const contentRef = useRef<HTMLDivElement>(null);
  const heights = useRef(new Map<string, number>());
  const [position, setPosition] = useState({ top: 0, height: 600 });
  const [, invalidate] = useState(0);
  const pinned = useRef(followBottom);
  const pendingFocus = useRef<string | null>(null);
  const previousSelection = useRef<string | null | undefined>(undefined);
  const previous = useRef<{ keys: string[]; offsets: number[]; top: number } | null>(null);
  const offsets = [0];
  for (const row of rows) offsets.push(offsets[offsets.length - 1] + (heights.current.get(row.key) ?? row.estimate));
  const total = offsets[rows.length];
  const top = Math.min(position.top, Math.max(0, total - position.height));
  let first = 0;
  while (first < rows.length && offsets[first + 1] <= top) first++;
  let last = first;
  while (last < rows.length && offsets[last] < top + position.height) last++;
  const start = Math.max(0, first - 5);
  const end = Math.min(rows.length, last + 5);

  function sync() {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const next = { top: viewport.scrollTop, height: viewport.clientHeight || 600 };
    setPosition((old) => old.top === next.top && old.height === next.height ? old : next);
  }

  function reveal(index: number, focus = false) {
    const viewport = viewportRef.current;
    if (!viewport || index < 0 || index >= rows.length) return;
    const height = viewport.clientHeight || position.height;
    const next = offsets[index] < viewport.scrollTop ? offsets[index]
      : offsets[index + 1] > viewport.scrollTop + height ? offsets[index + 1] - height : viewport.scrollTop;
    if (focus) {
      pendingFocus.current = rows[index].key;
      invalidate((value) => value + 1);
    }
    viewport.scrollTop = Math.max(0, next);
    if (previous.current) previous.current.top = viewport.scrollTop;
    pinned.current = false;
    sync();
  }

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onScroll = () => {
      pinned.current = followBottom && viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 88;
      if (previous.current) previous.current.top = viewport.scrollTop;
      sync();
    };
    viewport.addEventListener("scroll", onScroll, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(sync);
    observer?.observe(viewport);
    sync();
    return () => { viewport.removeEventListener("scroll", onScroll); observer?.disconnect(); };
  }, [viewportRef, followBottom]);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const old = previous.current;
    const selectionChanged = selectedKey !== previousSelection.current;
    if (selectedKey == null || rows.some((row) => row.key === selectedKey)) previousSelection.current = selectedKey;
    if (selectionChanged && selectedKey != null) {
      reveal(rows.findIndex((row) => row.key === selectedKey));
    } else if (followBottom && pinned.current) {
      viewport.scrollTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
    } else if (old) {
      // Preserve the first visible stable key, including its offset within a tall row.
      let anchor = 0;
      while (anchor < old.keys.length - 1 && old.offsets[anchor + 1] <= old.top) anchor++;
      const next = rows.findIndex((row) => row.key === old.keys[anchor]);
      if (next >= 0) viewport.scrollTop = Math.max(0, old.top + offsets[next] - old.offsets[anchor]);
    }
    previous.current = { keys: rows.map((row) => row.key), offsets, top: viewport.scrollTop };
    const liveKeys = new Set(rows.map((row) => row.key));
    for (const key of heights.current.keys()) if (!liveKeys.has(key)) heights.current.delete(key);
    sync();
    const content = contentRef.current;
    if (pendingFocus.current && content) {
      const row = [...content.querySelectorAll<HTMLElement>("[data-window-key]")]
        .find((element) => element.dataset.windowKey === pendingFocus.current);
      const target = row?.querySelector<HTMLElement>("[data-window-focus], button, [tabindex='0']");
      if (target) { target.focus({ preventScroll: true }); pendingFocus.current = null; }
    }
  });

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const measure = () => {
      let changed = false;
      for (const element of content.querySelectorAll<HTMLElement>("[data-window-key]")) {
        const height = element.getBoundingClientRect().height;
        if (height > 0 && heights.current.get(element.dataset.windowKey!) !== height) {
          heights.current.set(element.dataset.windowKey!, height);
          changed = true;
        }
      }
      if (changed) invalidate((value) => value + 1);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    for (const element of content.querySelectorAll("[data-window-key]")) observer?.observe(element);
    return () => observer?.disconnect();
  }, [rows, start, end]);

  const window = <div ref={contentRef} data-windowed-rows="true" style={{ overflowAnchor: "none" }}
    onKeyDown={(event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement;
      if (target.matches("input, textarea, select, [contenteditable='true']")) return;
      const key = target.closest<HTMLElement>("[data-window-key]")?.dataset.windowKey;
      const index = rows.findIndex((row) => row.key === key);
      if (index < 0) return;
      const tabbables = [...(target.closest("[data-window-key]")?.querySelectorAll<HTMLElement>("button, [tabindex='0']") ?? [])];
      const tabBoundary = event.key === "Tab" && (event.shiftKey ? target === tabbables[0] : target === tabbables.at(-1));
      const direction = event.key === "ArrowDown" || (tabBoundary && !event.shiftKey) ? 1
        : event.key === "ArrowUp" || tabBoundary ? -1 : 0;
      let next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : index + direction;
      if (!direction && event.key !== "Home" && event.key !== "End") return;
      while (next >= 0 && next < rows.length && !rows[next].focusable) next += event.key === "End" ? -1 : direction || 1;
      if (next >= 0 && next < rows.length) { event.preventDefault(); reveal(next, true); }
    }}>
    <div aria-hidden="true" style={{ height: offsets[start] }} />
    {rows.slice(start, end).map((row) => <div key={row.key} data-window-key={row.key} data-turn-anchor={row.key}
      style={{ display: "flex", flexDirection: "column", paddingBottom: gap }}>{row.render()}</div>)}
    <div aria-hidden="true" style={{ height: total - offsets[end] }} />
  </div>;
  return scrollRef ? window : <div ref={ownScrollRef} className={className}
    style={{ overflowY: "auto", minHeight: 0, maxHeight: 600, flex: 1 }}>{window}</div>;
}
