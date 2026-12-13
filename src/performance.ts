import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

const LINK_REF_DEF_RE = /^[ \t]{0,3}\[[^\]]+\]:/m;
const FOOTNOTE_DEF_RE = /^[ \t]{0,3}\[\^[^\]]+\]:/m;
const FENCE_OPEN_RE = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/;
const BLANK_LINE_RE = /^[ \t]*$/;

/** Target size for sealing consecutive completed top-level Markdown blocks. */
const SETTLED_CHUNK_TARGET_CHARS = 1600;

export interface MarkdownBlockSplit {
  settled: string[];
  tail: string;
}

interface CompletedBlock {
  end: number;
  nextStart: number;
}

/**
 * Incrementally splits streaming Markdown along top-level blank-line boundaries
 * into immutable `settled` chunks and an active `tail` chunk.
 *
 * Never splits inside fenced code blocks (```` ``` ```` / `~~~`) and bails out
 * to a single `tail` when CommonMark link-reference or footnote definitions are
 * present so cross-document reference resolution remains exact.
 */
export function splitMarkdownBlocks(content: string): MarkdownBlockSplit {
  if (!content) return { settled: [], tail: "" };
  if (LINK_REF_DEF_RE.test(content) || FOOTNOTE_DEF_RE.test(content)) {
    return { settled: [], tail: content };
  }

  const completed: CompletedBlock[] = [];
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  let hasBlockContent = false;
  let lastContentEnd = 0;
  let pos = 0;

  while (pos < content.length) {
    const nlIdx = content.indexOf("\n", pos);
    const hasNewline = nlIdx !== -1;
    const rawLineEnd = hasNewline ? nlIdx : content.length;
    const lineEnd = rawLineEnd > pos && content[rawLineEnd - 1] === "\r" ? rawLineEnd - 1 : rawLineEnd;
    const line = content.slice(pos, lineEnd);
    const nextPos = hasNewline ? nlIdx + 1 : content.length;

    if (inFence) {
      hasBlockContent = true;
      lastContentEnd = lineEnd;
      const trimmed = line.replace(/^[ \t]{0,3}/, "");
      if (trimmed.length >= fenceLen && trimmed[0] === fenceChar) {
        let count = 0;
        while (count < trimmed.length && trimmed[count] === fenceChar) count += 1;
        if (count >= fenceLen && BLANK_LINE_RE.test(trimmed.slice(count))) {
          inFence = false;
          fenceChar = "";
          fenceLen = 0;
        }
      }
      pos = nextPos;
      continue;
    }

    if (BLANK_LINE_RE.test(line)) {
      if (hasNewline && hasBlockContent) {
        completed.push({ end: lastContentEnd, nextStart: nextPos });
        hasBlockContent = false;
      }
      pos = nextPos;
      continue;
    }

    const fenceMatch = FENCE_OPEN_RE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const info = fenceMatch[2];
      // CommonMark: backtick fence info strings cannot contain backticks.
      if (marker[0] !== "`" || !info.includes("`")) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      }
    }

    hasBlockContent = true;
    lastContentEnd = lineEnd;
    pos = nextPos;
  }

  if (completed.length === 0) {
    return { settled: [], tail: content };
  }

  const settled: string[] = [];
  let chunkStart = 0;
  for (const block of completed) {
    if (block.end - chunkStart >= SETTLED_CHUNK_TARGET_CHARS) {
      settled.push(content.slice(chunkStart, block.end));
      chunkStart = block.nextStart;
    }
  }

  return {
    settled,
    tail: content.slice(chunkStart),
  };
}

function getStreamingThrottleMs(length: number): number {
  if (length < 2048) return 32;
  if (length < 8192) return 80;
  if (length < 32768) return 160;
  return 240;
}

/**
 * Adaptively throttles rapid string updates while `streaming` is true and snaps
 * synchronously to the latest `value` as soon as `streaming` becomes false.
 */
export function useThrottledStreamingValue<T>(value: T, streaming: boolean): T {
  const [throttled, setThrottled] = useState<T>(value);
  const latestRef = useRef<T>(value);
  const lastEmitRef = useRef<number>(Date.now());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  latestRef.current = value;

  useEffect(() => {
    if (!streaming || typeof value !== "string") {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      lastEmitRef.current = Date.now();
      setThrottled((prev) => (Object.is(prev, value) ? prev : value));
      return;
    }

    if (Object.is(throttled, value)) {
      return;
    }

    if (timerRef.current !== null) {
      return;
    }

    const intervalMs = getStreamingThrottleMs(value.length);
    const elapsed = Date.now() - lastEmitRef.current;
    const delayMs = Math.max(0, intervalMs - elapsed);

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      lastEmitRef.current = Date.now();
      const next = latestRef.current;
      setThrottled((prev) => (Object.is(prev, next) ? prev : next));
    }, delayMs);
  }, [value, streaming, throttled]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  if (!streaming || typeof value !== "string") {
    return value;
  }
  return throttled;
}

export interface UseConversationScrollOptions {
  thresholdPx?: number;
  active?: boolean;
}

export interface UseConversationScrollResult {
  pinned: boolean;
  scrollToBottom: (behavior?: ScrollBehavior) => void;
  beforePrepend: () => void;
}

interface PendingPrependAnchor {
  element: Element | null;
  topOffset: number;
  prevScrollHeight: number;
  prevScrollTop: number;
}

function isNearBottom(el: HTMLElement, thresholdPx: number): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= thresholdPx;
}

/**
 * Keeps a conversation scroll container pinned to the bottom during streaming
 * when within `thresholdPx`, pauses auto-scroll when the user scrolls up, and
 * preserves viewport position across prepended history batches.
 */
export function useConversationScroll(
  scrollRef: RefObject<HTMLElement | null>,
  contentRef: RefObject<HTMLElement | null>,
  options: UseConversationScrollOptions = {},
): UseConversationScrollResult {
  const thresholdPx = options.thresholdPx ?? 88;
  const active = options.active ?? true;
  const [pinned, setPinned] = useState(true);
  const pinnedRef = useRef(true);
  const pendingPrependRef = useRef<PendingPrependAnchor | null>(null);

  const scrollToBottom = (behavior: ScrollBehavior = "auto") => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const targetTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    if (behavior !== "auto" && typeof scroller.scrollTo === "function") {
      scroller.scrollTo({ top: targetTop, behavior });
    } else {
      scroller.scrollTop = targetTop;
    }
    pinnedRef.current = true;
    setPinned(true);
  };

  const beforePrepend = () => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const scope = contentRef.current ?? scroller;
    const anchors = scope.querySelectorAll("[data-turn-anchor]");
    const scrollerTop = scroller.getBoundingClientRect().top;
    let chosen: Element | null = anchors[0] ?? null;
    for (const candidate of anchors) {
      if (candidate.getBoundingClientRect().bottom >= scrollerTop) {
        chosen = candidate;
        break;
      }
    }
    pendingPrependRef.current = {
      element: chosen,
      topOffset: chosen ? chosen.getBoundingClientRect().top - scrollerTop : 0,
      prevScrollHeight: scroller.scrollHeight,
      prevScrollTop: scroller.scrollTop,
    };
  };

  useLayoutEffect(() => {
    const pending = pendingPrependRef.current;
    if (!pending) return;
    pendingPrependRef.current = null;
    const scroller = scrollRef.current;
    if (!scroller) return;

    const scrollerTop = scroller.getBoundingClientRect().top;
    let delta = 0;
    if (pending.element && pending.element.isConnected) {
      const nextOffset = pending.element.getBoundingClientRect().top - scrollerTop;
      delta = nextOffset - pending.topOffset;
    }
    if (delta === 0 && scroller.scrollHeight !== pending.prevScrollHeight) {
      delta = scroller.scrollHeight - pending.prevScrollHeight;
    }
    if (delta !== 0) {
      scroller.scrollTop = pending.prevScrollTop + delta;
    }
    const near = isNearBottom(scroller, thresholdPx);
    if (near !== pinnedRef.current) {
      pinnedRef.current = near;
      setPinned(near);
    }
  });

  useEffect(() => {
    if (!active) return;
    const scroller = scrollRef.current;
    if (!scroller) return;

    const handleScroll = () => {
      const near = isNearBottom(scroller, thresholdPx);
      if (near !== pinnedRef.current) {
        pinnedRef.current = near;
        setPinned(near);
      }
    };

    scroller.addEventListener("scroll", handleScroll, { passive: true });

    const content = contentRef.current;
    let observer: ResizeObserver | null = null;
    if (content && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        if (pinnedRef.current && pendingPrependRef.current === null) {
          scroller.scrollTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        }
      });
      observer.observe(content);
    }

    return () => {
      scroller.removeEventListener("scroll", handleScroll);
      observer?.disconnect();
    };
  }, [active, scrollRef, contentRef, thresholdPx]);

  return { pinned, scrollToBottom, beforePrepend };
}
