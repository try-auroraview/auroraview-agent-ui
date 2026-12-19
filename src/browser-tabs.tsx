"use client";

import { useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { AgentBrowserLabels, AgentBrowserTab } from "./browser-model.js";
import { horizontalFocusIndex } from "./input-boundary.js";

export interface AgentBrowserTabItem {
  id: string;
  title: string;
  url?: string;
  status?: AgentBrowserTab["status"];
  icon?: ReactNode;
  badge?: ReactNode;
  closable?: boolean;
  /** DOM ids supplied when the host renders the panels itself. */
  panelId?: string;
  tabId?: string;
}

export interface AgentBrowserTabStripProps {
  tabs: readonly AgentBrowserTabItem[];
  activeTabId?: string;
  onSelect: (id: string) => void;
  onClose?: (id: string) => void;
  onNew?: () => void;
  onTabContextMenu?: (id: string, event: MouseEvent<HTMLButtonElement>) => void;
  activation?: "automatic" | "manual";
  actions?: ReactNode;
  labels?: Partial<AgentBrowserLabels>;
  className?: string;
}

export function AgentBrowserTabStrip({
  tabs, activeTabId, onSelect, onNew, onClose, onTabContextMenu, actions,
  activation = "automatic", labels, className,
}: AgentBrowserTabStripProps) {
  const base = useId();
  const list = useRef<HTMLDivElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const pendingClose = useRef<string | null>(null);
  const [overflow, setOverflow] = useState(false);
  const active = tabs.find(tab => tab.id === activeTabId) ?? tabs[0];
  const [focusId, setFocusId] = useState<string>();
  const stop = tabs.find(tab => tab.id === focusId) ?? active;
  const title = (item: AgentBrowserTabItem) => item.title || item.url || labels?.newTab || "New tab";
  const button = (index: number) => list.current?.children[index]?.querySelector<HTMLButtonElement>('[role="tab"]');
  const reveal = (index: number) => {
    const row = list.current!;
    const item = row.children[index];
    if (!item) return;
    const rect = item.getBoundingClientRect();
    const viewport = row.getBoundingClientRect();
    if (rect.left < viewport.left) row.scrollLeft += rect.left - viewport.left;
    else if (rect.right > viewport.right) row.scrollLeft += rect.right - viewport.right;
  };

  useLayoutEffect(() => {
    const row = list.current;
    if (!row) return;
    const measure = () => {
      const picker = row.nextElementSibling as HTMLElement | null;
      const reserved = picker?.matches(".av-browser-picker") ? picker.offsetWidth + (parseFloat(getComputedStyle(row.parentElement!).columnGap) || 0) : 0;
      const hasOverflow = row.scrollWidth > row.clientWidth + reserved + 1;
      // Keep the picker stable even when the remaining track is narrower than one button.
      setOverflow(tabs.length > 1 && (hasOverflow || (reserved > 0 && row.clientWidth <= reserved)));
      reveal(tabs.indexOf(stop));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    for (const item of Array.from(row.children)) observer.observe(item);
    return () => observer.disconnect();
  }, [tabs, stop, overflow]);

  useLayoutEffect(() => {
    if (pendingClose.current && !tabs.some(tab => tab.id === pendingClose.current)) {
      pendingClose.current = null;
      const focused = document.activeElement;
      if (focused === document.body || !focused || list.current?.contains(focused)) {
        (button(tabs.indexOf(active)) ?? add.current)?.focus({ preventScroll: true });
      }
    }
  }, [tabs, active]);

  return <div className={["av-agent-browser-tabbar", className].filter(Boolean).join(" ")}>
    <div className="av-browser-track">
      <div ref={list} className="av-agent-browser-tabs" role="tablist" aria-label={labels?.tabs ?? "Browser tabs"}
        onBlur={event => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setFocusId(undefined);
        }}>
        {tabs.map((tab, index) => {
          const selected = tab === active;
          const closable = onClose && tab.closable !== false;
          const close = () => {
            if (!closable) return;
            pendingClose.current = tab.id;
            onClose(tab.id);
          };
          const closeLabel = (labels?.closeTab ?? "Close tab") + ": " + title(tab);
          return <div className="av-agent-browser-tab" key={tab.id} data-active={selected} role="presentation"
            onAuxClick={event => {
              if (event.button === 1) { event.preventDefault(); close(); }
            }}>
            <button type="button" role="tab" id={tab.tabId ?? base + "-tab-" + index}
              aria-controls={tab.panelId} aria-selected={selected} tabIndex={tab === stop ? 0 : -1}
              title={tab.url && tab.title ? tab.title + "\n" + tab.url : title(tab)}
              onContextMenu={event => onTabContextMenu?.(tab.id, event)}
              onClick={() => onSelect(tab.id)}
              onFocus={() => { setFocusId(tab.id); reveal(index); }}
              onKeyDown={event => {
                if (event.altKey || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing) return;
                if (event.key === "Delete" && closable) { event.preventDefault(); close(); return; }
                const next = horizontalFocusIndex(event.key, index, tabs.length, list.current!);
                if (next === undefined) return;
                event.preventDefault();
                button(next)?.focus({ preventScroll: true });
                if (activation === "automatic") onSelect(tabs[next].id);
              }}>
              {tab.icon ? <span aria-hidden="true">{tab.icon}</span> :
                tab.status && <span aria-hidden="true" className="av-agent-browser-tab-dot" data-status={tab.status} />}
              <span className="av-browser-tab-text">{title(tab)}</span>
              {tab.badge}
            </button>
            {closable && <button type="button" className="av-agent-browser-close" title={closeLabel}
              tabIndex={selected ? 0 : -1} aria-label={closeLabel} onClick={close}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>}
          </div>;
        })}
      </div>
      {overflow && <label className="av-browser-picker" title={labels?.allTabs ?? "All tabs"}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="m3 6 5 5 5-5" />
        </svg>
        <select aria-label={labels?.allTabs ?? "All tabs"} value={active?.id ?? ""}
          onChange={event => onSelect(event.currentTarget.value)}>
          {tabs.map(tab => <option key={tab.id} value={tab.id}>{title(tab)}</option>)}
        </select>
      </label>}
    </div>
    {onNew && <button ref={add} type="button" className="av-agent-browser-new"
      aria-label={labels?.newTab ?? "New tab"} title={labels?.newTab ?? "New tab"} onClick={onNew}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M12 5v14M5 12h14" />
      </svg>
    </button>}
    {actions && <div className="av-browser-actions">{actions}</div>}
  </div>;
}
