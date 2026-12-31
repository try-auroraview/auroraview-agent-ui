"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";

interface OverlayOcclusionContextValue {
  acquire: () => () => void;
}

const OverlayOcclusionContext = createContext<OverlayOcclusionContextValue | null>(null);

export interface AgentOverlayProviderProps {
  /** Called whenever the active overlay count transitions between 0 and >0.
   * Native desktop / WebView2 / DCC hosts can hide child native surfaces while occluded. */
  onOcclusionChange?: (occluded: boolean, activeCount: number) => void;
  children: ReactNode;
}

/**
 * Tracks open popovers, dialogs, drawers, context menus, and lightboxes inside an
 * agent workspace so native HWND/WebView surfaces never paint over HTML overlays.
 */
export function AgentOverlayProvider({ onOcclusionChange, children }: AgentOverlayProviderProps) {
  const countRef = useRef(0);
  const callbackRef = useRef(onOcclusionChange);
  callbackRef.current = onOcclusionChange;

  const acquire = useCallback(() => {
    let released = false;
    countRef.current += 1;
    callbackRef.current?.(true, countRef.current);
    return () => {
      if (released) return;
      released = true;
      countRef.current = Math.max(0, countRef.current - 1);
      callbackRef.current?.(countRef.current > 0, countRef.current);
    };
  }, []);

  // A streamed parent render must not release and reacquire an existing native occlusion.
  const value = useMemo(() => ({ acquire }), [acquire]);
  return (
    <OverlayOcclusionContext.Provider value={value}>
      {children}
    </OverlayOcclusionContext.Provider>
  );
}

/** Acquires an overlay occlusion lease while `active` is true and releases on close/unmount. */
export function useOverlayOcclusion(active: boolean): void {
  const ctx = useContext(OverlayOcclusionContext);
  useEffect(() => {
    if (!active || !ctx) return;
    return ctx.acquire();
  }, [active, ctx]);
}
