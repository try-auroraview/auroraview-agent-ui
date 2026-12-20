"use client";

import { useLayoutEffect, useRef } from "react";
import type { AgentBrowserTab } from "./browser-model.js";

export interface AgentBrowserSurfaceState {
  tabId: string;
  url: string;
  visible: boolean;
  /** CSS pixels relative to the Web UI viewport. The native host maps these into its child-window coordinates. */
  bounds: { x: number; y: number; width: number; height: number };
}

export interface AgentBrowserNativeSurfaceProps {
  tab: AgentBrowserTab;
  active: boolean;
  /** Hide native children while a host modal or overlay is above them. */
  suspended?: boolean;
  onSurfaceChange: (state: AgentBrowserSurfaceState) => void;
  label?: string;
}

/** A native child does not inherit CSS clipping from the scrollports above it. */
function visibleBounds(node: HTMLElement) {
  const rect = node.getBoundingClientRect();
  const view = window.visualViewport;
  const x = view?.offsetLeft ?? 0;
  const y = view?.offsetTop ?? 0;
  let left = Math.max(x, rect.left);
  let top = Math.max(y, rect.top);
  let right = Math.min(x + (view?.width || window.innerWidth), rect.right);
  let bottom = Math.min(y + (view?.height || window.innerHeight), rect.bottom);
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    const clipX = /^(auto|scroll|hidden|clip)$/.test(style.overflowX);
    const clipY = /^(auto|scroll|hidden|clip)$/.test(style.overflowY);
    if (!clipX && !clipY) continue;
    const box = parent.getBoundingClientRect();
    const scaleX = parent.offsetWidth ? box.width / parent.offsetWidth : 1;
    const scaleY = parent.offsetHeight ? box.height / parent.offsetHeight : 1;
    if (clipX) {
      left = Math.max(left, box.left + parent.clientLeft * scaleX);
      right = Math.min(right, box.left + (parent.clientLeft + parent.clientWidth) * scaleX);
    }
    if (clipY) {
      top = Math.max(top, box.top + parent.clientTop * scaleY);
      bottom = Math.min(bottom, box.top + (parent.clientTop + parent.clientHeight) * scaleY);
    }
  }
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** Geometry/visibility slot for an existing host WebView. It never launches or owns a browser engine. */
export function AgentBrowserNativeSurface({ tab, active, suspended = false, onSurfaceChange, label }: AgentBrowserNativeSurfaceProps) {
  const element = useRef<HTMLDivElement>(null);
  const current = useRef({ tab, active, suspended, onSurfaceChange });
  const refresh = useRef<() => void>(() => {});
  current.current = { tab, active, suspended, onSurfaceChange };

  useLayoutEffect(() => {
    const node = element.current;
    if (!node) return;
    const mountedId = tab.id;
    let lastUrl = tab.url;
    let frame = 0;
    let previous = "";
    function publish() {
      const { tab, active, suspended, onSurfaceChange } = current.current;
      if (tab.id !== mountedId) return;
      lastUrl = tab.url;
      const bounds = visibleBounds(node!);
      const state: AgentBrowserSurfaceState = { tabId: tab.id, url: tab.url,
        visible: active && !suspended && document.visibilityState !== "hidden" &&
          bounds.width > 0 && bounds.height > 0 && getComputedStyle(node!).visibility !== "hidden",
        bounds };
      const fingerprint = JSON.stringify(state);
      if (fingerprint !== previous) { previous = fingerprint; onSurfaceChange(state); }
    }
    function schedule() { cancelAnimationFrame(frame); frame = requestAnimationFrame(publish); }
    refresh.current = publish;
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(schedule);
    observer?.observe(node);
    if (node.parentElement) observer?.observe(node.parentElement);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    document.addEventListener("visibilitychange", publish);
    return () => {
      cancelAnimationFrame(frame); observer?.disconnect(); refresh.current = () => {};
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      document.removeEventListener("visibilitychange", publish);
      current.current.onSurfaceChange({ tabId: mountedId, url: lastUrl, visible: false, bounds: { x: 0, y: 0, width: 0, height: 0 } });
    };
  }, [tab.id]);

  // A sibling can move the pane without resizing it. Identical snapshots are deduplicated above.
  useLayoutEffect(() => { refresh.current(); });
  return <div ref={element} className="av-agent-browser-native" aria-label={label ?? tab.title} />;
}
