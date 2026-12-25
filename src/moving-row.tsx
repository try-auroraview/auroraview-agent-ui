"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

export type AgentLeavingPhase = "strike" | "wipe" | "close" | "gone";

export interface AgentRowMotion {
  phase: AgentLeavingPhase;
  struck: boolean;
}

export const LEAVING_TIMES = Object.freeze({
  strike: 160,
  wipe: 180,
  close: 190,
});

interface LeavingEntry<T> {
  item: T;
  index: number;
  phase: AgentLeavingPhase;
  struck: boolean;
  timers: ReturnType<typeof setTimeout>[];
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Coordinates non-jarring exit and entry animations for list rows. */
export class LeavingListController<T> {
  readonly #keyOf: (item: T) => string;
  readonly #entries = new Map<string, LeavingEntry<T>>();
  readonly #coming = new Set<string>();
  readonly #listeners = new Set<() => void>();
  #version = 0;

  constructor(keyOf: (item: T) => string) {
    this.#keyOf = keyOf;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => { this.#listeners.delete(listener); };
  };

  getVersion = (): number => this.#version;

  #emit() {
    this.#version++;
    for (const listener of this.#listeners) listener();
  }

  #clearTimers(entry: LeavingEntry<T>) {
    for (const timer of entry.timers) clearTimeout(timer);
    entry.timers.length = 0;
  }

  /** Starts the strike → wipe → close exit sequence, keeping the row in place until gone. */
  leave(item: T, list: readonly T[], onDone?: () => void, options?: { strike?: boolean; reducedMotion?: boolean }) {
    const key = this.#keyOf(item);
    const existing = this.#entries.get(key);
    if (existing) this.#clearTimers(existing);

    const reduced = options?.reducedMotion ?? prefersReducedMotion();
    if (reduced) {
      this.#entries.set(key, { item, index: Math.max(0, list.findIndex((row) => this.#keyOf(row) === key)), phase: "gone", struck: false, timers: [] });
      this.#emit();
      onDone?.();
      this.#entries.delete(key);
      this.#emit();
      return;
    }

    const index = Math.max(0, list.findIndex((row) => this.#keyOf(row) === key));
    const strike = options?.strike ?? true;
    const entry: LeavingEntry<T> = {
      item,
      index,
      phase: strike ? "strike" : "wipe",
      struck: strike,
      timers: [],
    };
    this.#entries.set(key, entry);
    this.#emit();

    const wipeDelay = strike ? LEAVING_TIMES.strike : 0;
    const closeDelay = wipeDelay + LEAVING_TIMES.wipe;
    const doneDelay = closeDelay + LEAVING_TIMES.close;

    if (strike) {
      entry.timers.push(setTimeout(() => {
        if (this.#entries.get(key) !== entry) return;
        entry.phase = "wipe";
        this.#emit();
      }, wipeDelay));
    }
    entry.timers.push(setTimeout(() => {
      if (this.#entries.get(key) !== entry) return;
      entry.phase = "close";
      this.#emit();
    }, closeDelay));
    entry.timers.push(setTimeout(() => {
      if (this.#entries.get(key) !== entry) return;
      entry.phase = "gone";
      this.#emit();
      onDone?.();
      this.#entries.delete(key);
      this.#emit();
    }, doneDelay));
  }

  /** Marks an incoming row key so it plays an entry transition on next mount. */
  expect(key: string) {
    const existing = this.#entries.get(key);
    if (existing) {
      this.#clearTimers(existing);
      this.#entries.delete(key);
    }
    this.#coming.add(key);
    this.#emit();
  }

  comes(key: string): boolean {
    return this.#coming.has(key);
  }

  came(key: string) {
    if (this.#coming.delete(key)) this.#emit();
  }

  of(key: string): AgentRowMotion | undefined {
    const entry = this.#entries.get(key);
    return entry ? { phase: entry.phase, struck: entry.struck } : undefined;
  }

  /** Returns the visual list with leaving rows retained in slot until exit completes. */
  shown(list: readonly T[]): T[] {
    if (this.#entries.size === 0) return [...list];
    const rows = list.filter((item) => this.#entries.get(this.#keyOf(item))?.phase !== "gone");
    const keys = new Set(rows.map(this.#keyOf));
    const pending = [...this.#entries.entries()]
      .filter(([, entry]) => entry.phase !== "gone")
      .sort((a, b) => a[1].index - b[1].index);
    for (const [key, entry] of pending) {
      if (keys.has(key)) continue;
      rows.splice(Math.min(entry.index, rows.length), 0, entry.item);
      keys.add(key);
    }
    return rows;
  }

  dispose() {
    for (const entry of this.#entries.values()) this.#clearTimers(entry);
    this.#entries.clear();
    this.#coming.clear();
  }
}

export function useLeavingList<T>(keyOf: (item: T) => string): LeavingListController<T> {
  const [controller] = useState(() => new LeavingListController(keyOf));
  useSyncExternalStore(controller.subscribe, controller.getVersion, controller.getVersion);
  useEffect(() => () => controller.dispose(), [controller]);
  return controller;
}

export interface AgentMovingRowProps {
  motion?: AgentRowMotion;
  comes?: boolean;
  onCame?: () => void;
  className?: string;
  children: ReactNode;
}

/** Row wrapper animating strikethrough-exit and incoming appearance smoothly. */
export function AgentMovingRow({ motion, comes = false, onCame, className, children }: AgentMovingRowProps) {
  const [written] = useState(comes);
  const onCameRef = useRef(onCame);
  onCameRef.current = onCame;
  useEffect(() => {
    if (written) onCameRef.current?.();
  }, [written]);

  const style = {
    "--av-leave-strike": `${LEAVING_TIMES.strike}ms`,
    "--av-leave-wipe": `${LEAVING_TIMES.wipe}ms`,
    "--av-leave-close": `${LEAVING_TIMES.close}ms`,
  } as CSSProperties;

  return <div className={["av-agent-moving-row", className].filter(Boolean).join(" ")}
    data-motion={motion?.phase} data-appears={written && !motion ? "written" : undefined} style={style}>
    <div className="av-agent-moving-row-inner">{children}</div>
  </div>;
}

export interface AgentStruckTextProps {
  motion?: AgentRowMotion;
  className?: string;
  children: ReactNode;
}

/** Inline title text showing a smooth horizontal strike-through during row archive. */
export function AgentStruckText({ motion, className, children }: AgentStruckTextProps) {
  return <span className={["av-agent-struck-text", className].filter(Boolean).join(" ")}
    data-struck={motion?.struck ? motion.phase : undefined}>
    {children}
  </span>;
}
