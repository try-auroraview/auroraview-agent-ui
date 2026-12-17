"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from "react";
import { resolveAgentBrowserAddress, type AgentBrowserNavigation, type AgentBrowserTab } from "./browser-model.js";

export interface AgentBrowserLabels {
  browser: string;
  tabs: string;
  newTab: string;
  closeTab: string;
  back: string;
  forward: string;
  reload: string;
  stop: string;
  address: string;
  navigate: string;
  openExternal: string;
  quote: string;
  loading: string;
  invalidAddress: string;
  empty: string;
  frameBlocked: string;
  zoomOut?: string;
  zoomIn?: string;
  zoomReset?: string;
}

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

export interface AgentBrowserProps {
  tabs: readonly AgentBrowserTab[];
  activeTabId?: string;
  onSelect: (tabId: string) => void;
  onNavigate: (navigation: AgentBrowserNavigation) => void;
  /** The host renders an actual WebView or an explicitly permitted frame. Keep inactive native surfaces hidden. */
  renderSurface: (context: { tab: AgentBrowserTab; active: boolean }) => ReactNode;
  onNew?: () => void;
  onClose?: (tabId: string) => void;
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

function BrowserToolbar({
  tab,
  labels,
  ...props
}: AgentBrowserProps & { tab: AgentBrowserTab; labels: AgentBrowserLabels }) {
  const [draft, setDraft] = useState(tab.url);
  const editing = useRef(false);
  const [error, setError] = useState(false);
  const errorId = useId();
  useEffect(() => {
    if (!editing.current) setDraft(tab.url);
  }, [tab.url]);
  const loading = tab.status === "loading";
  const originKind = classifyOrigin(tab.url);
  const zoomPct =
    typeof props.zoomLevel === "number" && Number.isFinite(props.zoomLevel)
      ? Math.round(props.zoomLevel * 100)
      : null;

  return (
    <>
      <div className="av-agent-browser-toolbar">
        <button
          type="button"
          className="av-agent-browser-icon-btn"
          aria-label={labels.back}
          title={labels.back}
          disabled={!tab.canGoBack || !props.onBack}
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
          disabled={!tab.canGoForward || !props.onForward}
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
          disabled={loading ? !props.onStop : !props.onReload}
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
        {props.toolbarStart}
        <form
          className="av-agent-browser-address"
          onSubmit={(event) => {
            event.preventDefault();
            const resolved = (props.resolveAddress ?? resolveAgentBrowserAddress)(draft);
            // Custom search resolvers still cannot introduce executable or credential-bearing URLs.
            const url = resolved && resolveAgentBrowserAddress(resolved);
            setError(!url);
            if (url) {
              editing.current = false;
              setDraft(url);
              props.onNavigate({ tabId: tab.id, url });
            }
          }}
        >
          <span className="av-agent-browser-origin" data-origin={originKind} aria-hidden="true">
            <BrowserOriginIcon kind={originKind} />
          </span>
          <input
            aria-label={labels.address}
            aria-invalid={error}
            aria-describedby={error ? errorId : undefined}
            value={draft}
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            onFocus={() => {
              editing.current = true;
            }}
            onBlur={() => {
              editing.current = false;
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
  const tabButtons = useRef(new Map<string, HTMLButtonElement>());
  const active = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0];
  return (
    <section className={`av-agent-browser ${className ?? ""}`} aria-label={labels.browser}>
      <div className="av-agent-browser-tabbar">
        <div className="av-agent-browser-tabs" role="tablist" aria-label={labels.tabs}>
          {tabs.map((tab, index) => (
            <div className="av-agent-browser-tab" key={tab.id} data-active={tab.id === active?.id}>
              <button
                type="button"
                role="tab"
                id={`${id}-tab-${index}`}
                aria-controls={`${id}-page-${index}`}
                aria-selected={tab.id === active?.id}
                tabIndex={tab.id === active?.id ? 0 : -1}
                ref={(element) => {
                  if (element) tabButtons.current.set(tab.id, element);
                  else tabButtons.current.delete(tab.id);
                }}
                title={tab.title || tab.url}
                onClick={() => onSelect(tab.id)}
                onKeyDown={(event) => {
                  let next: number | undefined;
                  if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
                  if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
                  if (event.key === "Home") next = 0;
                  if (event.key === "End") next = tabs.length - 1;
                  if (next !== undefined) {
                    event.preventDefault();
                    onSelect(tabs[next].id);
                    tabButtons.current.get(tabs[next].id)?.focus();
                  }
                }}
              >
                <span
                  aria-hidden="true"
                  className="av-agent-browser-tab-dot"
                  data-status={tab.status ?? "ready"}
                />
                <span>{tab.title || tab.url || labels.newTab}</span>
              </button>
              {onClose && (
                <button
                  type="button"
                  className="av-agent-browser-close"
                  aria-label={`${labels.closeTab}: ${tab.title || tab.url}`}
                  onClick={() => onClose(tab.id)}
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          ))}
        </div>
        {onNew && (
          <button
            type="button"
            className="av-agent-browser-new"
            aria-label={labels.newTab}
            title={labels.newTab}
            onClick={onNew}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        )}
      </div>
      {active ? (
        <>
          <BrowserToolbar {...props} key={active.id} tab={active} labels={labels} />
          <div className="av-agent-browser-progress-track" aria-hidden={active.status !== "loading"}>
            {active.status === "loading" && (
              <>
                <span className="av-agent-browser-progress-bar" />
                <span className="av-sr-only" role="status">
                  {labels.loading}
                </span>
              </>
            )}
          </div>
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
