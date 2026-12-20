"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import { ActionRow } from "./action-row.js";
import { horizontalFocusIndex } from "./input-boundary.js";
import { AgentBrowserTabStrip, type AgentBrowserTabStripProps } from "./browser-tabs.js";
import { resolveAgentBrowserAddress, type AgentBrowserLabels, type AgentBrowserNavigation, type AgentBrowserTab } from "./browser-model.js";

export * from "./browser-model.js";
export * from "./browser-surface.js";
export * from "./browser-tabs.js";

const english: AgentBrowserLabels = {
  browser: "Browser",
  tabs: "Browser tabs",
  newTab: "New tab",
  closeTab: "Close tab",
  back: "Back",
  forward: "Forward",
  reload: "Reload",
  stop: "Stop loading",
  address: "Page address",
  navigate: "Go",
  openExternal: "Open externally",
  quote: "Add page to conversation",
  loading: "Loading page…",
  invalidAddress: "Enter an HTTP or HTTPS address.",
  empty: "Open a page to start browsing.",
  frameBlocked: "This address is not allowed in this embedded frame.",
  zoomOut: "Zoom out",
  zoomIn: "Zoom in",
  zoomReset: "Reset zoom",
};

export interface AgentBrowserToolbarProps {
  tab: AgentBrowserTab;
  onNavigate: (navigation: AgentBrowserNavigation) => void;
  /** Hosts may focus the field from their own scoped shortcut handler. */
  addressRef?: Ref<HTMLInputElement>;
  onBack?: (tabId: string) => void;
  onForward?: (tabId: string) => void;
  onReload?: (tabId: string) => void;
  onStop?: (tabId: string) => void;
  onOpenExternal?: (tabId: string) => void;
  onQuote?: (tabId: string) => void;
  /** Optional host controls placed before the omnibox (e.g. element picker icon). */
  toolbarStart?: ReactNode;
  /** Optional host controls placed after the omnibox (e.g. auth profile lock, DevTools). */
  toolbarEnd?: ReactNode;
  /** Optional page zoom factor (e.g. 1.0 = 100%). */
  zoomLevel?: number;
  onZoomChange?: (tabId: string, nextZoom: number) => void;
  resolveAddress?: (address: string) => string | undefined;
  labels?: Partial<AgentBrowserLabels>;
  className?: string;
  formatAddress?: (url: string) => string;
  onOverflowChange?: (open: boolean) => void;
}

export interface AgentBrowserProps extends AgentBrowserTabStripProps, Omit<AgentBrowserToolbarProps, "tab"> {
  tabs: readonly AgentBrowserTab[];
  /** The host renders an actual WebView or an explicitly permitted frame. Keep inactive native surfaces hidden. */
  renderSurface: (context: { tab: AgentBrowserTab; active: boolean }) => ReactNode;
}

function classifyOrigin(url: string): "secure" | "local" | "http" | "blank" {
  if (!url || url === "about:blank") return "blank";
  try {
    const parsed = new URL(url);
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "[::1]"
    ) {
      return "local";
    }
    return parsed.protocol === "https:" ? "secure" : "http";
  } catch {
    return "blank";
  }
}

function BrowserOriginIcon({ kind }: { kind: "secure" | "local" | "http" | "blank" }) {
  if (kind === "secure") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="11" width="16" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
    );
  }
  if (kind === "local") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="14" rx="2" />
        <path d="m7 9 3 3-3 3M13 15h4" />
      </svg>
    );
  }
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </svg>
  );
}

export function AgentBrowserToolbar(props: AgentBrowserToolbarProps) {
  return <BrowserToolbar key={props.tab.id} {...props} />;
}

function BrowserToolbar({ tab, labels: messages, ...props }: AgentBrowserToolbarProps) {
  const labels = { ...english, ...messages };
  const [draft, setDraft] = useState(tab.url);
  const [editing, setEditing] = useState(false);
  const composing = useRef(false);
  const [error, setError] = useState(false);
  const errorId = useId();
  useEffect(() => {
    if (!editing) { setDraft(tab.url); setError(false); }
  }, [tab.url]);
  const loading = tab.status === "loading" && Boolean(props.onStop);
  const [historyFocus, setHistoryFocus] = useState(0);
  const enabled = [Boolean(tab.canGoBack && props.onBack), Boolean(tab.canGoForward && props.onForward),
    loading || Boolean(props.onReload)];
  const tabStop = enabled[historyFocus] ? historyFocus : enabled.indexOf(true);
  const originKind = classifyOrigin(tab.url);
  const zoomPct =
    typeof props.zoomLevel === "number" && Number.isFinite(props.zoomLevel)
      ? Math.round(props.zoomLevel * 100)
      : null;

  return (
    <>
      <div className={["av-agent-browser-toolbar", props.className].filter(Boolean).join(" ")}
        role="group" aria-label={labels.browser}>
        <ActionRow
          moreLabel={labels.more}
          onOverflowChange={props.onOverflowChange}
          controls={<>
            <div className="av-browser-history" role="toolbar" aria-label={labels.browser}
              onKeyDown={event => {
                if (event.ctrlKey || event.metaKey || event.altKey) return;
                const group = event.currentTarget;
                const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
                const index = buttons.indexOf(event.target as HTMLButtonElement);
                const next = horizontalFocusIndex(event.key, index, buttons.length, group);
                if (next === undefined) return;
                event.preventDefault();
                buttons[next].focus();
              }}>
              <button
                type="button"
                className="av-agent-browser-icon-btn"
                aria-label={labels.back}
                title={labels.back}
                disabled={!enabled[0]} tabIndex={tabStop === 0 ? 0 : -1} onFocus={() => setHistoryFocus(0)}
                onClick={() => props.onBack?.(tab.id)}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                className="av-agent-browser-icon-btn"
                aria-label={labels.forward}
                title={labels.forward}
                disabled={!enabled[1]} tabIndex={tabStop === 1 ? 0 : -1} onFocus={() => setHistoryFocus(1)}
                onClick={() => props.onForward?.(tab.id)}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
              <button
                type="button"
                className="av-agent-browser-icon-btn"
                aria-label={loading ? labels.stop : labels.reload}
                title={loading ? labels.stop : labels.reload}
                disabled={!enabled[2]} tabIndex={tabStop === 2 ? 0 : -1} onFocus={() => setHistoryFocus(2)}
                onClick={() => (loading ? props.onStop?.(tab.id) : props.onReload?.(tab.id))}
              >
                {loading ? (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                ) : (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                    <path d="M21 3v6h-6" />
                  </svg>
                )}
              </button>
            </div>
            {props.toolbarStart}
            <form
              className="av-agent-browser-address"
              onSubmit={(event) => {
                event.preventDefault();
                if (composing.current) return;
                const resolved = (props.resolveAddress ?? resolveAgentBrowserAddress)(draft);
                // Custom search resolvers still cannot introduce executable or credential-bearing URLs.
                const url = resolved && resolveAgentBrowserAddress(resolved);
                setError(!url);
                if (url) {
                  setDraft(url);
                  props.onNavigate({ tabId: tab.id, url });
                }
              }}
            >
              <span className="av-agent-browser-origin" data-origin={originKind} aria-hidden="true">
                <BrowserOriginIcon kind={originKind} />
              </span>
              <input
                ref={props.addressRef}
                aria-label={labels.address}
                aria-invalid={error}
                aria-describedby={error ? errorId : undefined}
                placeholder={labels.placeholder}
                value={editing || error ? draft : props.formatAddress?.(tab.url) ?? tab.url}
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                onFocus={event => {
                  if (!error) setDraft(tab.url);
                  setEditing(true);
                  const input = event?.currentTarget;
                  if (input) queueMicrotask(() => { if (input.ownerDocument.activeElement === input) input.select(); });
                }}
                onBlur={() => setEditing(false)}
                onCompositionStart={() => { composing.current = true; }}
                onCompositionEnd={() => { composing.current = false; }}
                onKeyDown={event => {
                  if (event.key === "Escape" && !event.nativeEvent.isComposing && !composing.current) {
                    event.preventDefault();
                    setDraft(tab.url);
                    setError(false);
                    event.currentTarget.blur();
                  }
                }}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setError(false);
                }}
              />
              <button
                type="submit"
                className="av-agent-browser-icon-btn"
                aria-label={labels.navigate}
                title={labels.navigate}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <polyline points="9 10 4 15 9 20" />
                  <path d="M20 4v7a4 4 0 0 1-4 4H4" />
                </svg>
              </button>
            </form>
          </>}
          secondary={(props.toolbarEnd || props.onOpenExternal || props.onQuote || (zoomPct !== null && props.onZoomChange)) && <>
            {zoomPct !== null && props.onZoomChange && (
              <div className="av-agent-browser-zoom" role="group" aria-label={labels.zoomReset ?? "Zoom"}>
                <button
                  type="button"
                  className="av-agent-browser-zoom-btn"
                  aria-label={labels.zoomOut ?? "Zoom out"}
                  title={labels.zoomOut ?? "Zoom out"}
                  onClick={() => props.onZoomChange?.(tab.id, Math.max(0.5, Number(((props.zoomLevel ?? 1) - 0.1).toFixed(2))))}
                >
                  −
                </button>
                <button
                  type="button"
                  className="av-agent-browser-zoom-val"
                  title={labels.zoomReset ?? "Reset zoom"}
                  onClick={() => props.onZoomChange?.(tab.id, 1)}
                >
                  {zoomPct}%
                </button>
                <button
                  type="button"
                  className="av-agent-browser-zoom-btn"
                  aria-label={labels.zoomIn ?? "Zoom in"}
                  title={labels.zoomIn ?? "Zoom in"}
                  onClick={() => props.onZoomChange?.(tab.id, Math.min(2.0, Number(((props.zoomLevel ?? 1) + 0.1).toFixed(2))))}
                >
                  +
                </button>
              </div>
            )}
            {props.onQuote && (
              <button
                type="button"
                className="av-agent-browser-icon-btn"
                aria-label={labels.quote}
                title={labels.quote}
                onClick={() => props.onQuote?.(tab.id)}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  <path d="M12 8v4M10 10h4" />
                </svg>
              </button>
            )}
            {props.onOpenExternal && (
              <button
                type="button"
                className="av-agent-browser-icon-btn"
                aria-label={labels.openExternal}
                title={labels.openExternal}
                onClick={() => props.onOpenExternal?.(tab.id)}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" y1="14" x2="21" y2="3" />
                </svg>
              </button>
            )}
            {props.toolbarEnd}
          </>}
        />
      </div>
      <div className="av-agent-browser-progress-track" aria-hidden={tab.status !== "loading"}>
        {tab.status === "loading" && (
          <>
            <span className="av-agent-browser-progress-bar" />
            <span className="av-sr-only" role="status">
              {labels.loading}
            </span>
          </>
        )}
      </div>
      {error && (
        <p className="av-agent-browser-error" role="alert" id={errorId}>
          {labels.invalidAddress}
        </p>
      )}
    </>
  );
}

/** Host-controlled browser chrome. Navigation state and actual browser engines belong to the host. */
export function AgentBrowser(props: AgentBrowserProps) {
  const { tabs, activeTabId, onSelect, onNew, onClose, renderSurface, className } = props;
  const labels = { ...english, ...props.labels };
  const id = useId();
  const items = useMemo(() => tabs.map((tab, index) => ({
    ...tab, tabId: id + "-tab-" + index, panelId: id + "-page-" + index,
  })), [id, tabs]);
  const active = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0];
  return (
    <section className={`av-agent-browser ${className ?? ""}`} aria-label={labels.browser}>
      <AgentBrowserTabStrip
        tabs={items}
        activeTabId={active?.id} onSelect={onSelect} onNew={onNew} onClose={onClose}
        onTabContextMenu={props.onTabContextMenu} actions={props.actions} labels={labels} activation={props.activation} />
      {active ? (
        <>
          <AgentBrowserToolbar {...props} className={undefined} tab={active} labels={labels} />
          {active.status === "error" && (
            <p className="av-agent-browser-error" role="alert">
              {active.error || labels.frameBlocked}
            </p>
          )}
          <div className="av-agent-browser-pages">
            {tabs.map((tab, index) => (
              <div
                key={tab.id}
                className="av-agent-browser-page"
                role="tabpanel"
                id={`${id}-page-${index}`}
                aria-labelledby={`${id}-tab-${index}`}
                hidden={tab.id !== active.id}
              >
                {renderSurface({ tab, active: tab.id === active.id })}
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="av-agent-browser-empty">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" style={{ margin: "0 auto 0.5rem", opacity: 0.6 }}>
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
          </svg>
          <p>{labels.empty}</p>
          {onNew && (
            <button type="button" onClick={onNew}>
              {labels.newTab}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export interface AgentBrowserFrameProps {
  url: string;
  title: string;
  /** Permitted initial navigation origins. This does not enforce policy on redirects or page-initiated navigation. */
  allowedOrigins: readonly string[];
  onLoad?: () => void;
  iframeRef?: Ref<HTMLIFrameElement>;
  blockedLabel?: string;
}

/** Explicit limited web fallback. Full external browsing uses a host WebView, not a framing proxy. */
export function AgentBrowserFrame({
  url,
  title,
  allowedOrigins,
  onLoad,
  iframeRef,
  blockedLabel,
}: AgentBrowserFrameProps) {
  const address = resolveAgentBrowserAddress(url);
  let allowed = false;
  if (address && address !== "about:blank") {
    const origin = new URL(address).origin;
    allowed = allowedOrigins.some((item) => {
      try {
        return new URL(item).origin === origin;
      } catch {
        return false;
      }
    });
  }
  if (!allowed) {
    return (
      <p className="av-agent-browser-error" role="alert">
        {blockedLabel ?? english.frameBlocked}
      </p>
    );
  }
  return (
    <iframe
      ref={iframeRef}
      className="av-agent-browser-frame"
      title={title}
      src={address}
      sandbox="allow-scripts allow-forms"
      referrerPolicy="no-referrer"
      onLoad={onLoad}
    />
  );
}
