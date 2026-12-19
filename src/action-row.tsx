"use client";

import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AgentIconButton } from "./collapsible.js";

export interface ActionRowProps {
  controls?: ReactNode;
  secondary?: ReactNode;
  children?: ReactNode;
  moreLabel?: string;
  onOverflowChange?: (open: boolean) => void;
  className?: string;
}

/** Inline disclosure keeps native surfaces below the controls and preserves mounted pickers. */
export function ActionRow({
  controls, secondary, children, moreLabel = "More actions", onOverflowChange, className,
}: ActionRowProps) {
  const root = useRef<HTMLDivElement>(null);
  const extras = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [compact, setCompact] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const hasExtra = Boolean(secondary);
  const collapsed = hasExtra && compact;
  const open = collapsed && expanded;
  const id = useId();
  const callback = useRef(onOverflowChange);
  callback.current = onOverflowChange;

  useLayoutEffect(() => {
    const row = root.current!;
    const group = extras.current;
    if (!group) return;
    const measure = () => {
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      const items = Array.from(group.children);
      const extraGap = parseFloat(getComputedStyle(group).columnGap) || 0;
      const width = items.reduce((sum, node) => sum + (node as HTMLElement).offsetWidth, 0)
        + Math.max(0, items.length - 1) * extraGap;
      const primary = row.querySelector<HTMLElement>(".av-action-primary")!;
      const controls = row.querySelector<HTMLElement>(".av-action-controls");
      const basis = controls ? getComputedStyle(controls).flexBasis : "";
      const reserve = (parseFloat(basis) || 0) * (basis.endsWith("%") ? row.clientWidth / 100 : 1);
      const narrow = row.clientWidth > 0 &&
        width + primary.offsetWidth + reserve + (controls ? 2 : 1) * gap > row.clientWidth;
      setCompact(narrow);
      if (!narrow) setExpanded(false);
      else if (group.contains(document.activeElement)) setExpanded(true);
    };
    if (typeof ResizeObserver === "undefined") { measure(); return; }
    const observer = new ResizeObserver(measure);
    const observe = () => {
      observer.disconnect();
      for (const element of [row, ...Array.from(row.children), ...Array.from(group.children)])
        observer.observe(element);
      measure();
    };
    observe();
    const mutation = new MutationObserver(observe);
    mutation.observe(group, { childList: true });
    return () => { mutation.disconnect(); observer.disconnect(); };
  }, [hasExtra]);

  useLayoutEffect(() => {
    if (!open) return;
    callback.current?.(true);
    return () => callback.current?.(false);
  }, [open]);

  return <div className={["av-action-row", className].filter(Boolean).join(" ")}
    ref={root} data-compact={collapsed || undefined} data-expanded={open || undefined}
    onKeyDown={(event) => {
      if (open && event.key === "Escape" && !event.defaultPrevented && !event.nativeEvent.isComposing) {
        event.preventDefault();
        setExpanded(false);
        trigger.current?.focus();
      }
    }}>
    {controls && <div className="av-action-controls">{controls}</div>}
    {collapsed && <AgentIconButton ref={trigger} label={moreLabel} aria-expanded={open}
      aria-controls={id} onClick={() => setExpanded(!open)}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        {[3, 8, 13].map(cx => <circle key={cx} cx={cx} cy="8" r="1.4" />)}
      </svg>
    </AgentIconButton>}
    {hasExtra && <div id={id} className="av-action-extra" ref={extras} inert={collapsed && !open}>
      {secondary}
    </div>}
    <div className="av-action-primary">{children}</div>
  </div>;
}
