"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import { useOverlayOcclusion } from "./overlay-context.js";
import { useModalSurface } from "./overlays.js";
import type { AgentBadgeTone } from "./collapsible.js";

function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

/* -------------------------------------------------------------------------- */
/* 1. useViewportProfile (Cross-Platform Form-Factor & Pointer Modality Hook) */
/* -------------------------------------------------------------------------- */

export type AgentFormFactor = "mobile" | "tablet" | "desktop" | "dcc-dock";

export interface AgentViewportProfile {
  width: number;
  height: number;
  formFactor: AgentFormFactor;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isCompactDock: boolean;
  pointerCoarse: boolean;
  reducedMotion: boolean;
}

function readViewportProfile(dccMode = false): AgentViewportProfile {
  if (typeof window === "undefined") {
    return {
      width: 1280,
      height: 800,
      formFactor: "desktop",
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      isCompactDock: false,
      pointerCoarse: false,
      reducedMotion: false,
    };
  }
  const width = window.innerWidth || 1280;
  const height = window.innerHeight || 800;
  const pointerCoarse = Boolean(window.matchMedia?.("(pointer: coarse)")?.matches);
  const reducedMotion = Boolean(
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
  );

  let formFactor: AgentFormFactor;
  if (dccMode && width <= 480) {
    formFactor = "dcc-dock";
  } else if (width < 640) {
    formFactor = "mobile";
  } else if (width < 1024) {
    formFactor = "tablet";
  } else {
    formFactor = "desktop";
  }

  return {
    width,
    height,
    formFactor,
    isMobile: formFactor === "mobile",
    isTablet: formFactor === "tablet",
    isDesktop: formFactor === "desktop",
    isCompactDock: formFactor === "dcc-dock",
    pointerCoarse,
    reducedMotion,
  };
}

export function useViewportProfile(options?: { dccMode?: boolean }): AgentViewportProfile {
  const dccMode = Boolean(options?.dccMode);
  const [profile, setProfile] = useState<AgentViewportProfile>(() =>
    readViewportProfile(dccMode),
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const update = () => setProfile(readViewportProfile(dccMode));
    update();
    window.addEventListener("resize", update);
    const coarseMql = window.matchMedia?.("(pointer: coarse)");
    const motionMql = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    coarseMql?.addEventListener?.("change", update);
    motionMql?.addEventListener?.("change", update);
    return () => {
      window.removeEventListener("resize", update);
      coarseMql?.removeEventListener?.("change", update);
      motionMql?.removeEventListener?.("change", update);
    };
  }, [dccMode]);

  return profile;
}

/* -------------------------------------------------------------------------- */
/* 2. AgentNavRail & AgentAppShell                                            */
/* -------------------------------------------------------------------------- */

export interface AgentNavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: number | string;
  active?: boolean;
  disabled?: boolean;
  section?: "primary" | "utility";
  mobileTab?: boolean;
  onClick: () => void;
}

export interface AgentNavRailProps {
  brand?: ReactNode;
  items: readonly AgentNavItem[];
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  ariaLabel?: string;
  className?: string;
}

export function AgentNavRail({
  brand,
  items,
  expanded = false,
  onExpandedChange,
  ariaLabel = "Primary navigation",
  className,
}: AgentNavRailProps) {
  const primaryItems = items.filter((item) => item.section !== "utility");
  const utilityItems = items.filter((item) => item.section === "utility");

  const renderItem = (item: AgentNavItem) => (
    <button
      key={item.id}
      type="button"
      disabled={item.disabled}
      aria-label={item.label}
      aria-current={item.active ? "page" : undefined}
      title={expanded ? undefined : item.label}
      data-active={item.active ? "true" : "false"}
      className="av-shell-nav-btn"
      onClick={item.onClick}
    >
      <span className="av-shell-nav-icon" aria-hidden="true">
        {item.icon}
      </span>
      <span className="av-shell-nav-label">{item.label}</span>
      {item.badge !== undefined && item.badge !== 0 && item.badge !== "" && (
        <span className="av-shell-nav-badge">{item.badge}</span>
      )}
    </button>
  );

  return (
    <aside
      className={cx("av-shell-rail", className)}
      data-expanded={expanded ? "true" : "false"}
      aria-label={ariaLabel}
    >
      {brand && <div className="av-shell-rail-brand">{brand}</div>}
      <nav className="av-shell-rail-group" aria-label={ariaLabel}>
        {primaryItems.map(renderItem)}
      </nav>
      <div className="av-shell-rail-footer">
        {utilityItems.map(renderItem)}
        {onExpandedChange && (
          <button
            type="button"
            className="av-shell-nav-btn av-shell-rail-toggle"
            aria-label={expanded ? "Collapse navigation" : "Expand navigation"}
            aria-expanded={expanded}
            title={expanded ? "Collapse sidebar" : "Expand sidebar"}
            onClick={() => onExpandedChange(!expanded)}
          >
            <span className="av-shell-nav-icon" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                {expanded ? <path d="m10 3-5 5 5 5" /> : <path d="m6 3 5 5-5 5" />}
              </svg>
            </span>
            <span className="av-shell-nav-label">Collapse</span>
          </button>
        )}
      </div>
    </aside>
  );
}

export interface AgentAppShellProps {
  brand?: ReactNode;
  title?: string;
  subtitle?: string;
  navItems: readonly AgentNavItem[];
  topBarStart?: ReactNode;
  topBarCenter?: ReactNode;
  topBarEnd?: ReactNode;
  banner?: ReactNode;
  bottomPanel?: ReactNode;
  rightPanel?: ReactNode;
  defaultRailExpanded?: boolean;
  dccMode?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Cross-platform responsive application shell:
 * - Desktop (>=1024px): persistent collapsible NavRail + sticky top bar + main canvas
 * - Tablet (640-1023px): compact icon NavRail + main canvas
 * - Mobile (<640px): compact Top AppBar + slide-over navigation drawer + bottom tab bar
 * - Embedded DCC Dock: compact header + zero horizontal overflow
 */
export function AgentAppShell({
  brand,
  title,
  subtitle,
  navItems,
  topBarStart,
  topBarCenter,
  topBarEnd,
  banner,
  bottomPanel,
  rightPanel,
  defaultRailExpanded = false,
  dccMode = false,
  className,
  children,
}: AgentAppShellProps) {
  const profile = useViewportProfile({ dccMode });
  const [railExpanded, setRailExpanded] = useState(defaultRailExpanded);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileDrawerRef = useRef<HTMLDivElement | null>(null);
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  useOverlayOcclusion(mobileMenuOpen);
  useModalSurface(mobileMenuOpen, mobileDrawerRef, closeMobileMenu, true);

  const mobileTabs = useMemo(() => {
    const flagged = navItems.filter((item) => item.mobileTab);
    return (flagged.length > 0 ? flagged : navItems).slice(0, 5);
  }, [navItems]);

  return (
    <div
      className={cx("av-shell", className)}
      data-form-factor={profile.formFactor}
      data-rail-expanded={railExpanded ? "true" : "false"}
    >
      {/* Desktop / Tablet Persistent Navigation Rail */}
      <div className="av-shell-rail-wrap">
        <AgentNavRail
          brand={brand}
          items={navItems}
          expanded={profile.isDesktop ? railExpanded : false}
          onExpandedChange={profile.isDesktop ? setRailExpanded : undefined}
        />
      </div>

      {/* Main Column */}
      <div className="av-shell-main-col">
        {banner && <div className="av-shell-banner-slot">{banner}</div>}

        <header className="av-shell-topbar">
          <div className="av-shell-topbar-start">
            <button
              type="button"
              className="av-shell-mobile-menu-btn"
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
            >
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M3 5h14M3 10h14M3 15h14" />
              </svg>
            </button>
            {topBarStart}
            {(title || subtitle) && (
              <div className="av-shell-heading">
                {title && <h1 className="av-shell-title">{title}</h1>}
                {subtitle && <p className="av-shell-subtitle">{subtitle}</p>}
              </div>
            )}
          </div>
          {topBarCenter && <div className="av-shell-topbar-center">{topBarCenter}</div>}
          {topBarEnd && <div className="av-shell-topbar-end">{topBarEnd}</div>}
        </header>

        <div className="av-shell-workspace">
          <main className="av-shell-content">{children}</main>
          {rightPanel && <aside className="av-shell-right-panel">{rightPanel}</aside>}
        </div>

        {bottomPanel && <div className="av-shell-bottom-panel">{bottomPanel}</div>}
      </div>

      {/* Mobile Bottom Tab Bar */}
      {mobileTabs.length > 0 && (
        <nav className="av-shell-bottom-nav" aria-label="Bottom navigation">
          {mobileTabs.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={item.disabled}
              aria-current={item.active ? "page" : undefined}
              data-active={item.active ? "true" : "false"}
              className="av-shell-bottom-tab"
              onClick={item.onClick}
            >
              <span className="av-shell-bottom-tab-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span className="av-shell-bottom-tab-label">{item.label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="av-shell-mobile-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            tabIndex={-1}
            className="av-shell-mobile-drawer"
          >
            <div className="av-shell-mobile-drawer-head">
              <div className="av-shell-mobile-drawer-brand">
                {brand}
                {title && <span className="av-shell-mobile-drawer-title">{title}</span>}
              </div>
              <button
                type="button"
                className="av-shell-mobile-drawer-close"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
              >
                ×
              </button>
            </div>
            <nav className="av-shell-mobile-drawer-nav" aria-label="Mobile menu">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={item.disabled}
                  aria-current={item.active ? "page" : undefined}
                  data-active={item.active ? "true" : "false"}
                  className="av-shell-mobile-drawer-item"
                  onClick={() => {
                    item.onClick();
                    setMobileMenuOpen(false);
                  }}
                >
                  <span className="av-shell-nav-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="av-shell-mobile-drawer-label">{item.label}</span>
                  {item.badge !== undefined && item.badge !== 0 && item.badge !== "" && (
                    <span className="av-shell-nav-badge">{item.badge}</span>
                  )}
                </button>
              ))}
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentProcessConsole (Live Log & Running Process Console Primitive)      */
/* -------------------------------------------------------------------------- */

export type AgentConsoleStream = "stdout" | "stderr" | "info" | "warn" | "error" | "exit";

export interface AgentConsoleEntry {
  id: string | number;
  timestamp?: number | string;
  stream: AgentConsoleStream;
  source?: string;
  message: string;
}

export interface AgentConsoleProcess {
  pid: number;
  label?: string;
  running: boolean;
}

export interface AgentProcessConsoleProps {
  title?: string;
  entries: readonly AgentConsoleEntry[];
  processes?: readonly AgentConsoleProcess[];
  onClear?: () => void;
  onKillProcess?: (pid: number) => void;
  onCopyLogs?: () => void;
  emptyMessage?: string;
  maxHeight?: string;
  className?: string;
}

function formatEntryTime(ts?: number | string): string {
  if (ts === undefined || ts === null) return "";
  if (typeof ts === "string") return ts;
  const date = new Date(ts > 1e12 ? ts : ts * 1000);
  return date.toLocaleTimeString("en-US", { hour12: false });
}

export function AgentProcessConsole({
  title = "Process Output",
  entries,
  processes = [],
  onClear,
  onKillProcess,
  onCopyLogs,
  emptyMessage = "No log output yet.",
  maxHeight = "18rem",
  className,
}: AgentProcessConsoleProps) {
  const [streamFilter, setStreamFilter] = useState<"all" | "stdout" | "stderr">("all");
  const [query, setQuery] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const logRef = useRef<HTMLDivElement | null>(null);

  const runningProcesses = useMemo(
    () => processes.filter((p) => p.running),
    [processes],
  );

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      const matchesStream =
        streamFilter === "all" ||
        (streamFilter === "stdout" && (entry.stream === "stdout" || entry.stream === "info")) ||
        (streamFilter === "stderr" && (entry.stream === "stderr" || entry.stream === "error" || entry.stream === "warn"));
      if (!matchesStream) return false;
      if (!q) return true;
      return (
        entry.message.toLowerCase().includes(q) ||
        (entry.source ?? "").toLowerCase().includes(q)
      );
    });
  }, [entries, streamFilter, query]);

  useEffect(() => {
    if (autoScroll && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [filteredEntries, autoScroll]);

  const handleScroll = useCallback(() => {
    if (!logRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = logRef.current;
    setAutoScroll(scrollHeight - scrollTop - clientHeight < 48);
  }, []);

  return (
    <section className={cx("av-shell-console", className)} aria-label={title}>
      <div className="av-shell-console-toolbar">
        <div className="av-shell-console-filters" role="group" aria-label="Stream filter">
          {(["all", "stdout", "stderr"] as const).map((stream) => (
            <button
              key={stream}
              type="button"
              aria-pressed={streamFilter === stream}
              data-active={streamFilter === stream ? "true" : "false"}
              className="av-shell-console-pill"
              onClick={() => setStreamFilter(stream)}
            >
              {stream === "all" ? `All (${entries.length})` : stream}
            </button>
          ))}
        </div>

        <div className="av-shell-console-controls">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter logs..."
            aria-label="Filter console logs"
            className="av-shell-console-search"
          />
          <button
            type="button"
            aria-pressed={autoScroll}
            data-active={autoScroll ? "true" : "false"}
            className="av-shell-console-action"
            onClick={() => setAutoScroll((v) => !v)}
          >
            Auto-scroll
          </button>
          {onCopyLogs && (
            <button
              type="button"
              className="av-shell-console-action"
              onClick={onCopyLogs}
            >
              Copy
            </button>
          )}
          {onClear && (
            <button
              type="button"
              className="av-shell-console-action"
              onClick={onClear}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        onScroll={handleScroll}
        className="av-shell-console-log"
        style={{ maxHeight }}
      >
        {filteredEntries.length === 0 ? (
          <div className="av-shell-console-empty">{emptyMessage}</div>
        ) : (
          filteredEntries.map((entry) => (
            <div
              key={entry.id}
              className="av-shell-console-line"
              data-stream={entry.stream}
            >
              {entry.timestamp !== undefined && (
                <span className="av-shell-console-time">
                  {formatEntryTime(entry.timestamp)}
                </span>
              )}
              {entry.source && (
                <span className="av-shell-console-source">[{entry.source}]</span>
              )}
              <span className="av-shell-console-stream" data-stream={entry.stream}>
                {entry.stream.toUpperCase()}
              </span>
              <span className="av-shell-console-msg">{entry.message}</span>
            </div>
          ))
        )}
      </div>

      {runningProcesses.length > 0 && (
        <div className="av-shell-console-procs">
          <span className="av-shell-console-procs-label">Running:</span>
          {runningProcesses.map((proc) => (
            <span key={proc.pid} className="av-shell-console-proc-chip">
              <span className="av-shell-console-proc-dot" aria-hidden="true" />
              <span>{proc.label ?? `PID ${proc.pid}`}</span>
              {onKillProcess && (
                <button
                  type="button"
                  className="av-shell-console-proc-kill"
                  aria-label={`Terminate ${proc.label ?? `process ${proc.pid}`}`}
                  onClick={() => onKillProcess(proc.pid)}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. AgentDropZone                                                           */
/* -------------------------------------------------------------------------- */

export interface AgentDropZoneProps {
  title: string;
  description?: string;
  accept?: string;
  icon?: ReactNode;
  dragging?: boolean;
  disabled?: boolean;
  statusTone?: AgentBadgeTone;
  statusMessage?: string;
  onFiles?: (files: FileList | File[]) => void;
  onDragOver?: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave?: (event: DragEvent<HTMLDivElement>) => void;
  onDrop?: (event: DragEvent<HTMLDivElement>) => void;
  actions?: ReactNode;
  className?: string;
}

export function AgentDropZone({
  title,
  description,
  accept,
  icon,
  dragging: controlledDragging,
  disabled = false,
  statusTone,
  statusMessage,
  onFiles,
  onDragOver,
  onDragLeave,
  onDrop,
  actions,
  className,
}: AgentDropZoneProps) {
  const [internalDragging, setInternalDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const inputId = useId();
  const isDragging = controlledDragging ?? internalDragging;

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!disabled) setInternalDragging(true);
    onDragOver?.(event);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setInternalDragging(false);
    onDragLeave?.(event);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setInternalDragging(false);
    if (disabled) return;
    if (onDrop) {
      onDrop(event);
    } else if (onFiles && event.dataTransfer.files.length > 0) {
      onFiles(event.dataTransfer.files);
    }
  };

  return (
    <div
      className={cx("av-shell-dropzone", className)}
      data-dragging={isDragging ? "true" : "false"}
      data-disabled={disabled ? "true" : undefined}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {onFiles && (
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          disabled={disabled}
          className="av-shell-sr-only"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />
      )}
      {icon && (
        <div className="av-shell-dropzone-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      <div className="av-shell-dropzone-title">{title}</div>
      {description && <p className="av-shell-dropzone-desc">{description}</p>}
      <div className="av-shell-dropzone-actions">
        {onFiles && (
          <button
            type="button"
            disabled={disabled}
            className="av-shell-dropzone-btn"
            data-variant="secondary"
            data-size="sm"
            onClick={() => inputRef.current?.click()}
          >
            Choose file
          </button>
        )}
        {actions}
      </div>
      {statusMessage && (
        <p
          role={statusTone === "danger" ? "alert" : "status"}
          data-tone={statusTone ?? "info"}
          className="av-shell-dropzone-status"
        >
          {statusMessage}
        </p>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. AgentKeyValueList & AgentShortcutList                                   */
/* -------------------------------------------------------------------------- */

export interface AgentKeyValueRow {
  label: string;
  value: ReactNode;
  mono?: boolean;
}

export interface AgentKeyValueListProps {
  items: readonly AgentKeyValueRow[];
  className?: string;
}

export function AgentKeyValueList({ items, className }: AgentKeyValueListProps) {
  return (
    <dl className={cx("av-shell-kv", className)}>
      {items.map((item) => (
        <div key={item.label} className="av-shell-kv-row">
          <dt className="av-shell-kv-key">{item.label}</dt>
          <dd className={cx("av-shell-kv-val", item.mono && "av-shell-kv-mono")}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export interface AgentShortcutItem {
  keys: readonly string[];
  description: string;
}

export interface AgentShortcutListProps {
  items: readonly AgentShortcutItem[];
  className?: string;
}

export function AgentShortcutList({ items, className }: AgentShortcutListProps) {
  return (
    <ul className={cx("av-shell-shortcuts", className)}>
      {items.map((item) => (
        <li key={item.description} className="av-shell-shortcut-row">
          <span className="av-shell-shortcut-desc">{item.description}</span>
          <span className="av-shell-shortcut-keys">
            {item.keys.map((key) => (
              <kbd key={key} className="av-ui-kbd">
                {key}
              </kbd>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}
