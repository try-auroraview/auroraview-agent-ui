"use client";

import { useEffect, useRef, useState } from "react";

/** Shared roving-focus convention for horizontal tab lists and navigation toolbars. */
export function horizontalFocusIndex(key: string, index: number, length: number, group: HTMLElement) {
  if (index < 0 || !length) return;
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  if (key !== "ArrowLeft" && key !== "ArrowRight") return;
  const rtl = getComputedStyle(group).direction === "rtl";
  const step = (key === "ArrowRight") !== rtl ? 1 : -1;
  return (index + step + length) % length;
}

/** Keyboard ownership is local to the active editor, never the entire DCC dock. */
export type AgentInputKeyEvent = Pick<
  KeyboardEvent,
  "key" | "ctrlKey" | "metaKey" | "altKey" | "timeStamp" | "isComposing" | "keyCode"
>;

/**
 * Returns true when a keyboard event edits text inside an input/textarea,
 * so embedded DCC hosts know not to steal the keystroke for viewport shortcuts.
 */
export function editsText(event: AgentInputKeyEvent): boolean {
  if (event.isComposing || event.keyCode === 229) return true;
  if (event.ctrlKey || event.metaKey) {
    return (
      !event.altKey &&
      [
        "a",
        "c",
        "v",
        "x",
        "y",
        "z",
        "backspace",
        "delete",
        "arrowleft",
        "arrowright",
        "home",
        "end",
      ].includes(event.key.toLowerCase())
    );
  }
  if (event.altKey) return false;
  return (
    event.key.length === 1 ||
    [
      "Space",
      "Spacebar",
      "Backspace",
      "Delete",
      "Home",
      "End",
      "ArrowLeft",
      "ArrowRight",
      "ArrowUp",
      "ArrowDown",
      "Enter",
    ].includes(event.key)
  );
}

/**
 * Some WebViews emit compositionend immediately BEFORE the trailing Return keydown.
 * Consumes only that trailing key (<32ms after compositionend), never the IME's own accept event.
 */
export class CompositionBoundary {
  private composing = false;
  private ended = -Infinity;

  start(): void {
    this.composing = true;
    this.ended = -Infinity;
  }

  finish(at: number): void {
    this.composing = false;
    this.ended = at;
  }

  release(): void {
    this.ended = -Infinity;
  }

  reset(): void {
    this.composing = false;
    this.release();
  }

  key(event: AgentInputKeyEvent): "candidate" | "committed" | "ordinary" {
    if (event.isComposing || event.keyCode === 229 || this.composing) return "candidate";
    const elapsed = event.timeStamp - this.ended;
    this.release();
    return event.key === "Enter" && elapsed >= 0 && elapsed < 32 ? "committed" : "ordinary";
  }
}

/** Formats elapsed milliseconds into a calm, tabular duration string (e.g. "0.4s", "1m 05s"). */
export function formatElapsedDuration(ms: number): string {
  const safe = Math.max(0, Number.isFinite(ms) ? ms : 0);
  if (safe < 60_000) {
    const seconds = safe / 1000;
    return seconds < 10 ? `${seconds.toFixed(1)}s` : `${Math.round(seconds)}s`;
  }
  const totalSeconds = Math.floor(safe / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const remainder = totalSeconds % 60;
  return `${minutes}m ${String(remainder).padStart(2, "0")}s`;
}

/**
 * Live elapsed-time counter (200ms cadence) that resets on `resetKey` change
 * and pauses ticking when the host document is hidden.
 */
export function useActivityClock(active: boolean, resetKey?: string | number, initialMs = 0): number {
  const [elapsedMs, setElapsedMs] = useState(initialMs);
  const startRef = useRef<number>(Date.now() - initialMs);

  useEffect(() => {
    startRef.current = Date.now() - initialMs;
    setElapsedMs(initialMs);
  }, [resetKey, initialMs]);

  useEffect(() => {
    if (!active) return;
    startRef.current = Date.now() - elapsedMs;
    const tick = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      setElapsedMs(Math.max(0, Date.now() - startRef.current));
    };
    const interval = setInterval(tick, 200);
    const onVisibility = () => {
      if (typeof document !== "undefined" && !document.hidden) tick();
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }
    return () => {
      clearInterval(interval);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, resetKey]);

  return elapsedMs;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Smoothly reveals streaming text in short visual bursts without dropping trailing characters.
 * Immediately snaps to the full string when `streaming` is false or reduced motion is preferred.
 */
export function useSmoothStreamedText(text: string, streaming: boolean): string {
  const [shown, setShown] = useState(text);
  const targetRef = useRef(text);
  targetRef.current = text;

  useEffect(() => {
    if (!streaming || prefersReducedMotion()) {
      setShown(text);
      return;
    }
    if (shown.length > text.length || !text.startsWith(shown)) {
      setShown(text);
      return;
    }
    if (shown.length === text.length) return;

    let rafId = 0;
    const step = () => {
      setShown((prev) => {
        const target = targetRef.current;
        if (!target.startsWith(prev) || prev.length >= target.length) return target;
        const backlog = target.length - prev.length;
        const stride = backlog > 240 ? Math.ceil(backlog / 4) : backlog > 48 ? Math.ceil(backlog / 6) : Math.max(2, Math.ceil(backlog / 3));
        const nextLen = Math.min(target.length, prev.length + stride);
        if (nextLen < target.length && typeof requestAnimationFrame === "function") {
          rafId = requestAnimationFrame(step);
        }
        return target.slice(0, nextLen);
      });
    };
    if (typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(step);
    } else {
      setShown(text);
    }
    return () => {
      if (rafId && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
    };
  }, [text, streaming, shown]);

  return streaming ? shown : text;
}
