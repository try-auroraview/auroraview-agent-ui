"use client";

import { WindowedRows, WINDOWING_THRESHOLD, type WindowedRow } from "./windowed-rows.js";
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react";
import { AgentStatusDot } from "./collapsible.js";
import { CompositionBoundary } from "./input-boundary.js";
import { useOverlayOcclusion } from "./overlay-context.js";
import { AgentVirtualList, type AgentVirtualListHandle } from "./virtual-list.js";

function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== "string") return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* 1. AgentFederatedThreadHub (Multi-Agent Conversation Aggregator)           */
/* -------------------------------------------------------------------------- */

export type AgentPlatformKind =
  | "cuemesh"
  | "codex"
  | "claude-code"
  | "antigravity"
  | "workbuddy"
  | "codebuddy"
  | "cursor"
  | "copilot"
  | "openclaw"
  | "custom"
  | (string & {});

export interface AgentFederatedThread {
  id: string;
  title: string;
  platform: AgentPlatformKind;
  origin: "native" | "discovered";
  projectDir: string;
  projectName?: string;
  worktreePath?: string | null;
  gitBranch?: string | null;
  updatedAt?: string | null;
  running?: boolean;
  messageCount?: number;
  alreadyImported?: boolean;
}

export interface AgentFederatedThreadHubProps {
  threads: readonly AgentFederatedThread[];
  selectedThreadId?: string | null;
  /** Map of canonical projectDir -> custom display alias (never mutates disk path). */
  projectAliases?: Readonly<Record<string, string>>;
  onSelectThread?: (thread: AgentFederatedThread) => void;
  onContinueThread?: (thread: AgentFederatedThread) => void;
  onImportThread?: (thread: AgentFederatedThread) => void;
  onRenameProjectAlias?: (projectDir: string, alias: string) => void;
  onRefresh?: () => void;
  className?: string;
}

const PLATFORM_SHORT: Record<string, string> = {
  cuemesh: "CM",
  codex: "CDX",
  "claude-code": "CLD",
  antigravity: "AGY",
  workbuddy: "WB",
  codebuddy: "CB",
  cursor: "CUR",
  copilot: "GH",
  openclaw: "OC",
  custom: "EXT",
};

function folderBasename(dir: string): string {
  const parts = dir.replace(/[\\/]+$/, "").split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] || dir || "Workspace";
}

export function AgentFederatedThreadHub({
  threads,
  selectedThreadId = null,
  projectAliases = {},
  onSelectThread,
  onContinueThread,
  onImportThread,
  onRenameProjectAlias,
  onRefresh,
  className,
}: AgentFederatedThreadHubProps) {
  const [query, setQuery] = useState("");
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [renamingDir, setRenamingDir] = useState<string | null>(null);
  const [aliasDraft, setAliasDraft] = useState("");

  const platforms = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of threads) {
      counts.set(t.platform, (counts.get(t.platform) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [threads]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, { projectDir: string; defaultName: string; items: AgentFederatedThread[] }>();
    for (const t of threads) {
      if (platformFilter !== "all" && t.platform !== platformFilter) continue;
      if (q) {
        const hay = [t.title, t.platform, t.projectDir, t.projectName, t.gitBranch, projectAliases[t.projectDir]]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) continue;
      }
      const key = t.projectDir || "default";
      let grp = map.get(key);
      if (!grp) {
        grp = {
          projectDir: key,
          defaultName: t.projectName || folderBasename(key),
          items: [],
        };
        map.set(key, grp);
      }
      grp.items.push(t);
    }
    return [...map.values()];
  }, [threads, platformFilter, query, projectAliases]);

  useEffect(() => {
    const selected = threads.find((thread) => thread.id === selectedThreadId);
    if (selected) setCollapsed((old) => old[selected.projectDir] ? { ...old, [selected.projectDir]: false } : old);
  }, [selectedThreadId, threads]);

  const commitAlias = (projectDir: string) => {
    if (onRenameProjectAlias) {
      onRenameProjectAlias(projectDir, aliasDraft.trim());
    }
    setRenamingDir(null);
  };

  function renderThread(thread: AgentFederatedThread) {
                  const selected = selectedThreadId === thread.id;
                  const shortTag = PLATFORM_SHORT[thread.platform] ?? thread.platform.slice(0, 3).toUpperCase();
                  return (
                    <div
                      key={thread.id}
                      role="button"
                      tabIndex={0}
                      className="av-agent-hub-row"
                      data-thread-id={thread.id}
                      data-selected={selected}
                      onClick={() => onSelectThread?.(thread)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectThread?.(thread);
                        }
                      }}
                    >
                      <div className="av-agent-hub-row-main">
                        <div className="av-agent-hub-row-title" title={thread.title}>
                          {thread.title}
                        </div>
                        <div className="av-agent-hub-row-sub">
                          <span className="av-agent-hub-platform-tag" title={thread.platform}>
                            {shortTag}
                          </span>
                          {thread.running && (
                            <AgentStatusDot tone="info" pulse label="Running" size="sm" />
                          )}
                          {thread.gitBranch && (
                            <span
                              className="av-agent-hub-worktree-pill"
                              title={thread.worktreePath || thread.gitBranch}
                            >
                              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <line x1="6" y1="3" x2="6" y2="15" />
                                <circle cx="18" cy="6" r="3" />
                                <circle cx="6" cy="18" r="3" />
                                <path d="M18 9a9 9 0 0 1-9 9" />
                              </svg>
                              <span>{thread.gitBranch}</span>
                            </span>
                          )}
                          {thread.origin === "discovered" && !thread.alreadyImported && (
                            <span title="Read-only discovered session" aria-label="Read-only" style={{ display: "inline-flex", opacity: 0.72 }}>
                              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <rect x="4" y="11" width="16" height="10" rx="2" />
                                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                              </svg>
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "0.25rem", flex: "none" }}>
                        {thread.origin === "discovered" && !thread.alreadyImported && onImportThread && (
                          <button
                            type="button"
                            className="av-agent-hub-mini-btn"
                            data-icon="true"
                            aria-label="Import"
                            title="Import"
                            onClick={(e) => {
                              e.stopPropagation();
                              onImportThread(thread);
                            }}
                          >
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                              <polyline points="7 10 12 15 17 10" />
                              <line x1="12" y1="15" x2="12" y2="3" />
                            </svg>
                            <span className="av-sr-only">Import</span>
                          </button>
                        )}
                        {thread.origin === "discovered" && onContinueThread && (
                          <button
                            type="button"
                            className="av-agent-hub-mini-btn"
                            data-icon="true"
                            aria-label="Continue"
                            title="Continue"
                            onClick={(e) => {
                              e.stopPropagation();
                              onContinueThread(thread);
                            }}
                          >
                            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <polygon points="6 4 20 12 6 20 6 4" />
                            </svg>
                            <span className="av-sr-only">Continue</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
  }

  function renderGroupHead(group: typeof grouped[number]) {
    const isCollapsed = Boolean(collapsed[group.projectDir]);
    const displayLabel = projectAliases[group.projectDir] || group.defaultName;
    return (
              <div className="av-agent-hub-group-head">
                {renamingDir === group.projectDir ? (
                  <input
                    className="av-agent-hub-search"
                    style={{ height: "1.6rem", flex: 1 }}
                    autoFocus
                    value={aliasDraft}
                    onChange={(e) => setAliasDraft(e.target.value)}
                    onBlur={() => commitAlias(group.projectDir)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitAlias(group.projectDir);
                      if (e.key === "Escape") setRenamingDir(null);
                    }}
                    aria-label="Project alias"
                  />
                ) : (
                  <button
                    type="button"
                    className="av-agent-hub-group-toggle"
                    aria-expanded={!isCollapsed}
                    onClick={() =>
                      setCollapsed((prev) => ({
                        ...prev,
                        [group.projectDir]: !prev[group.projectDir],
                      }))
                    }
                  >
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      style={{
                        flex: "none",
                        transform: isCollapsed ? "rotate(0deg)" : "rotate(90deg)",
                        transition: "transform 130ms ease",
                      }}
                    >
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                    <span className="av-agent-hub-group-name" title={group.projectDir}>
                      {displayLabel}
                    </span>
                    <span style={{ opacity: 0.7 }}>{group.items.length}</span>
                  </button>
                )}
                {onRenameProjectAlias && renamingDir !== group.projectDir && (
                  <button
                    type="button"
                    className="av-agent-hub-mini-btn"
                    data-icon="true"
                    data-testid={`btn-rename-project-${group.defaultName}`}
                    aria-label="Rename"
                    title="Rename"
                    onClick={() => {
                      setAliasDraft(displayLabel);
                      setRenamingDir(group.projectDir);
                    }}
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                    </svg>
                    <span className="av-sr-only">Rename</span>
                  </button>
                )}
              </div>
    );
  }

  const windowRows: WindowedRow[] = grouped.flatMap((group) => [
    { key: `group:${group.projectDir}`, estimate: 32, focusable: true, render: () => renderGroupHead(group) },
    ...(collapsed[group.projectDir] ? [] : group.items.map((thread) => ({
      key: `thread:${thread.id}`, estimate: 64, focusable: true, render: () => renderThread(thread),
    }))),
  ]);

  return (
    <section
      className={`av-agent-hub-root${className ? ` ${className}` : ""}`}
      data-testid="agent-federated-thread-hub"
      aria-label="Multi-Agent Thread Hub"
    >
      <div className="av-agent-hub-toolbar">
        <div style={{ display: "flex", gap: "0.35rem" }}>
          <input
            type="search"
            className="av-agent-hub-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter threads across agents & worktrees..."
            aria-label="Filter threads"
          />
          {onRefresh && (
            <button
              type="button"
              className="av-agent-hub-mini-btn"
              data-icon="true"
              aria-label="Sync"
              title="Sync"
              onClick={onRefresh}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <path d="M21 3v6h-6" />
              </svg>
              <span className="av-sr-only">Sync</span>
            </button>
          )}
        </div>

        <div className="av-agent-hub-pills" role="tablist" aria-label="Agent platforms">
          <button
            type="button"
            role="tab"
            aria-selected={platformFilter === "all"}
            className="av-agent-hub-pill"
            data-active={platformFilter === "all"}
            onClick={() => setPlatformFilter("all")}
          >
            All ({threads.length})
          </button>
          {platforms.map(([plat, count]) => (
            <button
              key={plat}
              type="button"
              role="tab"
              aria-selected={platformFilter === plat}
              className="av-agent-hub-pill"
              data-active={platformFilter === plat}
              onClick={() => setPlatformFilter(plat)}
            >
              <span>{plat}</span>
              <span>{count}</span>
            </button>
          ))}
        </div>
      </div>

      {grouped.length === 0 ? (
        <div style={{ padding: "1.2rem 0.6rem", textAlign: "center", color: "var(--av-agent-muted, #9a9aa4)", fontSize: "0.75rem" }}>
          No matching threads found.
        </div>
      ) : (
        threads.length > WINDOWING_THRESHOLD ? (
          <WindowedRows rows={windowRows} selectedKey={selectedThreadId ? `thread:${selectedThreadId}` : undefined} />
        ) : grouped.map((group) => {
          const isCollapsed = Boolean(collapsed[group.projectDir]);
          const displayLabel = projectAliases[group.projectDir] || group.defaultName;
          return (
            <div key={group.projectDir} className="av-agent-hub-group" data-project-dir={group.projectDir}>
              {renderGroupHead(group)}

              {!isCollapsed &&
                group.items.map((thread) => {
                  return renderThread(thread);
                })}
            </div>
          );
        })
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentInstanceGroupList (Spaces DCC Multi-Instance Collapsible Grouping) */
/* -------------------------------------------------------------------------- */

export interface AgentDccInstanceItem {
  id: string;
  dccApp: string;
  displayName: string;
  instanceLabel: string;
  scene?: string | null;
  port?: number | null;
  online: boolean;
}

export interface AgentInstanceGroupListProps {
  instances: readonly AgentDccInstanceItem[];
  selectedInstanceId?: string | null;
  /** Highlight & pin the active embedded DCC host at top (AuroraView Dock mode). */
  activeHostInstanceId?: string | null;
  onSelectInstance?: (instance: AgentDccInstanceItem) => void;
  className?: string;
}

export function AgentInstanceGroupList({
  instances,
  selectedInstanceId = null,
  activeHostInstanceId = null,
  onSelectInstance,
  className,
}: AgentInstanceGroupListProps) {
  const [expandedApps, setExpandedApps] = useState<Record<string, boolean>>({});

  const { activeHost, groups } = useMemo(() => {
    const host = activeHostInstanceId
      ? instances.find((i) => i.id === activeHostInstanceId) ?? null
      : null;
    const map = new Map<string, { dccApp: string; displayName: string; items: AgentDccInstanceItem[] }>();
    for (const inst of instances) {
      if (host && inst.id === host.id) continue;
      const key = inst.dccApp.toLowerCase();
      let g = map.get(key);
      if (!g) {
        g = { dccApp: key, displayName: inst.displayName, items: [] };
        map.set(key, g);
      }
      g.items.push(inst);
    }
    return { activeHost: host, groups: [...map.values()] };
  }, [instances, activeHostInstanceId]);

  useEffect(() => {
    const selected = instances.find((instance) => instance.id === selectedInstanceId);
    if (selected) setExpandedApps((old) => old[selected.dccApp.toLowerCase()] ? old : { ...old, [selected.dccApp.toLowerCase()]: true });
  }, [selectedInstanceId, instances]);

  function renderInstanceGroup(grp: typeof groups[number]) {
    if (grp.items.length === 1) return renderSingle(grp.items[0]);
    return <div key={grp.dccApp} data-instance-group={grp.dccApp}>
      {renderInstanceHeading(grp)}
      {expandedApps[grp.dccApp] && <div>
        {grp.items.map((instance) => <Fragment key={instance.id}>{renderInstance(instance)}</Fragment>)}
      </div>}
    </div>;
  }
  function renderSingle(single: AgentDccInstanceItem) { return (
            <button
              key={single.id}
              type="button"
              className="av-agent-inst-row"
              data-instance-id={single.id}
              data-selected={selectedInstanceId === single.id}
              onClick={() => onSelectInstance?.(single)}
            >
              <span style={{ display: "flex", alignItems: "center", gap: "0.45rem", minWidth: 0, flex: 1 }}>
                <span className="av-agent-inst-dot" data-online={single.online} aria-hidden="true" />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {single.displayName} · {single.scene || single.instanceLabel}
                </span>
              </span>
              {single.port && (
                <span style={{ fontFamily: "var(--av-agent-font-mono, monospace)", fontSize: "0.66rem", opacity: 0.7 }}>
                  :{single.port}
                </span>
              )}
            </button>); }
  function renderInstanceHeading(grp: typeof groups[number]) {
    const isExpanded = Boolean(expandedApps[grp.dccApp]);
    const anyOnline = grp.items.some((instance) => instance.online);
    return (            <button
              type="button"
              className="av-agent-inst-row"
              aria-expanded={isExpanded}
              onClick={() =>
                setExpandedApps((prev) => ({ ...prev, [grp.dccApp]: !prev[grp.dccApp] }))
              }
            >
              <span style={{ display: "flex", alignItems: "center", gap: "0.4rem", minWidth: 0, flex: 1 }}>
                <svg
                  width="11"
                  height="11"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  style={{
                    flex: "none",
                    transform: isExpanded ? "rotate(90deg)" : "rotate(0deg)",
                    transition: "transform 130ms ease",
                  }}
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
                <span className="av-agent-inst-dot" data-online={anyOnline} aria-hidden="true" />
                <span style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {grp.displayName}
                </span>
              </span>
              <span className="av-agent-hub-platform-tag">{grp.items.length}</span>
            </button>);
  }
  function renderInstance(inst: AgentDccInstanceItem) { return (
    <div className="av-agent-inst-children">                  <button
                    key={inst.id}
                    type="button"
                    className="av-agent-inst-row"
                    data-instance-id={inst.id}
                    data-selected={selectedInstanceId === inst.id}
                    onClick={() => onSelectInstance?.(inst)}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: "0.4rem", minWidth: 0, flex: 1 }}>
                      <span className="av-agent-inst-dot" data-online={inst.online} aria-hidden="true" />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {inst.scene || inst.instanceLabel}
                      </span>
                    </span>
                    {inst.port && (
                      <span style={{ fontFamily: "var(--av-agent-font-mono, monospace)", fontSize: "0.66rem", opacity: 0.7 }}>
                        :{inst.port}
                      </span>
                    )}
                  </button></div>);
  }
  const instanceRows: WindowedRow[] = groups.flatMap((grp) => grp.items.length === 1
    ? [{ key: `instance:${grp.items[0].id}`, estimate: 36, focusable: true, render: () => renderSingle(grp.items[0]) }]
    : [{ key: `app:${grp.dccApp}`, estimate: 36, focusable: true, render: () => renderInstanceHeading(grp) },
      ...(expandedApps[grp.dccApp] ? grp.items.map((inst) => ({ key: `instance:${inst.id}`, estimate: 36,
        focusable: true, render: () => renderInstance(inst) })) : [])]);

  return (
    <div
      className={`av-agent-inst-groups${className ? ` ${className}` : ""}`}
      data-testid="agent-instance-group-list"
    >
      {activeHost && (
        <button
          type="button"
          className="av-agent-inst-row"
          data-active-host="true"
          data-instance-id={activeHost.id}
          onClick={() => onSelectInstance?.(activeHost)}
        >
          <span style={{ display: "flex", alignItems: "center", gap: "0.45rem", minWidth: 0, flex: 1 }}>
            <span className="av-agent-inst-dot" data-online={activeHost.online} aria-hidden="true" />
            <span style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {activeHost.displayName} · {activeHost.scene || activeHost.instanceLabel}
            </span>
          </span>
          <span className="av-agent-hub-platform-tag">HOST</span>
        </button>
      )}

      {instances.length > WINDOWING_THRESHOLD ? <WindowedRows rows={instanceRows}
        selectedKey={selectedInstanceId ? `instance:${selectedInstanceId}` : undefined} /> : groups.map((grp) => renderInstanceGroup(grp))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentEnginePicker (Orca 3-Column Platform / Model / Effort Picker)      */
/* -------------------------------------------------------------------------- */

export type AgentEngineOpenMode = "chat" | "terminal";
export type AgentEngineEffort = "default" | "low" | "medium" | "high" | "xhigh";

export interface AgentEngineModelItem {
  id: string;
  label: string;
  badge?: string;
}

export interface AgentEngineProvider {
  id: string;
  displayName: string;
  available: boolean;
  models: readonly AgentEngineModelItem[];
  effortLevels?: readonly AgentEngineEffort[];
  supportsTerminal?: boolean;
  downloadUrl?: string | null;
}

export interface AgentEngineSelection {
  providerId: string;
  modelId: string;
  effort: AgentEngineEffort;
  openMode: AgentEngineOpenMode;
}

export interface AgentEnginePickerProps {
  providers: readonly AgentEngineProvider[];
  value: AgentEngineSelection;
  onChange: (next: AgentEngineSelection) => void;
  onRefresh?: () => void;
  onOpenUrl?: (url: string) => void;
  className?: string;
}

const DEFAULT_EFFORTS: readonly AgentEngineEffort[] = ["default", "low", "medium", "high", "xhigh"];

export function AgentEnginePicker({
  providers,
  value,
  onChange,
  onRefresh,
  onOpenUrl,
  className,
}: AgentEnginePickerProps) {
  const [search, setSearch] = useState("");
  const activeProvider =
    providers.find((p) => p.id === value.providerId) ?? providers[0] ?? null;

  const filteredModels = useMemo(() => {
    if (!activeProvider) return [];
    const q = search.trim().toLowerCase();
    if (!q) return activeProvider.models;
    return activeProvider.models.filter((m) =>
      `${m.label} ${m.id} ${m.badge ?? ""}`.toLowerCase().includes(q),
    );
  }, [activeProvider, search]);

  const efforts = activeProvider?.effortLevels?.length
    ? activeProvider.effortLevels
    : DEFAULT_EFFORTS;

  return (
    <section
      className={`av-agent-engine-picker${className ? ` ${className}` : ""}`}
      data-testid="agent-engine-picker"
      aria-label="Agent Engine Picker"
    >
      <div className="av-agent-engine-head">
        <input
          type="search"
          className="av-agent-hub-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search engines and models..."
          aria-label="Search engines and models"
        />
        {onRefresh && (
          <button type="button" className="av-agent-hub-mini-btn" onClick={onRefresh}>
            Refresh
          </button>
        )}
      </div>

      <div className="av-agent-engine-cols">
        {/* Column 1: Platforms */}
        <div className="av-agent-engine-col av-agent-scroll-thin" role="listbox" aria-label="Agent engines">
          <div className="av-agent-engine-col-label">Engine</div>
          {providers.map((p) => (
            <button
              key={p.id}
              type="button"
              role="option"
              aria-selected={activeProvider?.id === p.id}
              className="av-agent-engine-item"
              data-provider-id={p.id}
              data-selected={activeProvider?.id === p.id}
              data-available={p.available}
              onClick={() => {
                onChange({
                  ...value,
                  providerId: p.id,
                  modelId: p.models[0]?.id ?? "",
                });
              }}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {p.displayName}
              </span>
              <span
                className="av-agent-inst-dot"
                data-online={p.available}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>

        {/* Column 2: Models (or Official Download fallback when unavailable) */}
        <div className="av-agent-engine-col av-agent-scroll-thin" role="listbox" aria-label="Models">
          <div className="av-agent-engine-col-label">Model</div>
          {!activeProvider ? null : !activeProvider.available ? (
            <div style={{ padding: "1rem 0.5rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <span style={{ fontSize: "0.75rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                {activeProvider.displayName} is not detected on this workstation.
              </span>
              {isSafeHttpUrl(activeProvider.downloadUrl) && onOpenUrl && (
                <button
                  type="button"
                  role="link"
                  className="av-agent-hub-mini-btn"
                  style={{ alignSelf: "flex-start", padding: "0.35rem 0.65rem" }}
                  onClick={() => onOpenUrl(activeProvider.downloadUrl!)}
                >
                  Official Download ↗
                </button>
              )}
            </div>
          ) : (
            filteredModels.map((m) => (
              <button
                key={m.id}
                type="button"
                role="option"
                aria-selected={value.modelId === m.id}
                className="av-agent-engine-item"
                data-model-id={m.id}
                data-selected={value.modelId === m.id}
                onClick={() => onChange({ ...value, providerId: activeProvider.id, modelId: m.id })}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {m.label}
                </span>
                {m.badge && <span className="av-agent-hub-platform-tag">{m.badge}</span>}
              </button>
            ))
          )}
        </div>

        {/* Column 3: Reasoning Effort */}
        <div className="av-agent-engine-col av-agent-scroll-thin" role="listbox" aria-label="Reasoning effort">
          <div className="av-agent-engine-col-label">Effort</div>
          {efforts.map((eff) => (
            <button
              key={eff}
              type="button"
              role="option"
              aria-selected={value.effort === eff}
              className="av-agent-engine-item"
              data-effort={eff}
              data-selected={value.effort === eff}
              onClick={() => onChange({ ...value, effort: eff })}
            >
              <span>{eff}</span>
            </button>
          ))}
        </div>
      </div>

      <footer className="av-agent-engine-foot">
        <span style={{ color: "var(--av-agent-muted, #9a9aa4)" }}>Open mode</span>
        <div style={{ display: "flex", gap: "0.3rem" }}>
          <button
            type="button"
            className="av-agent-hub-pill"
            data-active={value.openMode === "chat"}
            onClick={() => onChange({ ...value, openMode: "chat" })}
          >
            Chat
          </button>
          <button
            type="button"
            className="av-agent-hub-pill"
            data-active={value.openMode === "terminal"}
            disabled={activeProvider ? activeProvider.supportsTerminal === false : false}
            onClick={() => onChange({ ...value, openMode: "terminal" })}
          >
            Terminal
          </button>
        </div>
      </footer>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. AgentCommandPalette (Orca / Linear Cmd+K Command Palette)               */
/* -------------------------------------------------------------------------- */

export interface AgentCommandHighlightSegment {
  text: string;
  matched: boolean;
}

export interface AgentCommandCategory {
  /** Stable host-supplied category identifier. */
  id: string;
  /** Human-readable category label. */
  label: string;
  /** Optional prefix shortcut typed in the search input (e.g. "c:", "t:"). */
  shortcut?: string;
  description?: string;
}

export type AgentCommandPaletteStatus =
  | "ready"
  | "loading"
  | "denied"
  | "missing-provider"
  | "empty"
  | "error";

export interface AgentCommandPaletteScope {
  /** Active host identity ID used to filter scoped items. */
  identityId?: string;
  /** Active workspace ID used to filter scoped items. */
  workspaceId?: string;
}

export interface AgentCommandAsyncResult {
  items: readonly AgentCommandItem[];
  status?: AgentCommandPaletteStatus;
  message?: string;
}

export interface AgentCommandItem {
  id: string;
  label: string;
  section: string;
  /** Optional stable category identifier (defaults to lowercase section for filtering). */
  category?: string;
  detail?: string;
  shortcut?: string;
  keywords?: readonly string[];
  /** Optional scope restrictions checked against palette `scope`. */
  workspaceId?: string;
  identityId?: string;
  disabled?: boolean;
  onSelect: () => void;
}

export interface AgentRankedCommandItem {
  item: AgentCommandItem;
  score: number;
  labelSegments: AgentCommandHighlightSegment[];
}

export interface AgentCommandPaletteProps {
  open: boolean;
  items: readonly AgentCommandItem[];
  categories?: readonly AgentCommandCategory[];
  activeCategory?: string | null;
  onCategoryChange?: (categoryId: string | null) => void;
  scope?: AgentCommandPaletteScope;
  status?: AgentCommandPaletteStatus;
  statusMessage?: string;
  placeholder?: string;
  emptyText?: string;
  loadingText?: string;
  deniedText?: string;
  missingProviderText?: string;
  errorText?: string;
  /** Optional host-backed async search; stale responses are dropped by revision. */
  onSearch?: (
    query: string,
    meta: { revision: number; category: string | null; signal: AbortSignal },
  ) => Promise<readonly AgentCommandItem[] | AgentCommandAsyncResult>;
  /** Debounce delay in ms before triggering `onSearch`. Defaults to 120ms. */
  debounceMs?: number;
  /** Row count threshold at which results switch to fixed-height virtualization. */
  virtualizeThreshold?: number;
  /** Fixed row height (px) used in virtualized mode. */
  itemHeight?: number;
  /** Fixed viewport height (px) used in virtualized mode. */
  listHeight?: number;
  /** Set false to avoid stealing focus when mounted inside a paused or embedded surface. */
  autoFocus?: boolean;
  /** When true, suppresses entrance motion and transitions. */
  paused?: boolean;
  ariaLabel?: string;
  className?: string;
  onSelectItem?: (item: AgentCommandItem) => void;
  onClose: () => void;
}

function isWordBoundary(text: string, index: number): boolean {
  if (index === 0) return true;
  const prev = text.charCodeAt(index - 1);
  return prev === 32 || prev === 45 || prev === 95 || prev === 47 || prev === 46;
}

/** Deduplicates command items by stable `id`, preserving first-seen order. */
export function dedupeCommandItems(items: readonly AgentCommandItem[]): AgentCommandItem[] {
  const seen = new Set<string>();
  const out: AgentCommandItem[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]!;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

/** Computes a fast fuzzy/prefix/substring score (0 means no match). */
export function scoreCommandMatch(item: AgentCommandItem, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;

  const label = item.label.toLowerCase();
  if (label === q) return 1000;
  if (label.startsWith(q)) return 800 - Math.min(label.length, 200) * 0.1;

  const subIdx = label.indexOf(q);
  if (subIdx >= 0) {
    return (isWordBoundary(label, subIdx) ? 650 : 550) - subIdx * 0.25;
  }

  // Fuzzy ordered subsequence scan on label
  let qi = 0;
  let score = 0;
  let consecutive = 0;
  for (let li = 0; li < label.length && qi < q.length; li += 1) {
    if (label.charCodeAt(li) === q.charCodeAt(qi)) {
      score += 12 + consecutive * 8 + (isWordBoundary(label, li) ? 10 : 0);
      consecutive += 1;
      qi += 1;
    } else {
      consecutive = 0;
    }
  }
  if (qi === q.length) {
    return 250 + score - Math.min(label.length, 200) * 0.05;
  }

  // Fallback substring scan on metadata fields
  const section = item.section.toLowerCase();
  if (section.includes(q)) return 180;
  if (item.category && item.category.toLowerCase().includes(q)) return 170;
  if (item.detail && item.detail.toLowerCase().includes(q)) return 140;
  if (item.keywords) {
    for (let i = 0; i < item.keywords.length; i += 1) {
      if (item.keywords[i]!.toLowerCase().includes(q)) return 160;
    }
  }
  return 0;
}

/** Splits `text` into matched/unmatched segments for accessible `<mark>` highlighting. */
export function splitCommandHighlightSegments(
  text: string,
  rawQuery: string,
): AgentCommandHighlightSegment[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q || !text) return [{ text, matched: false }];

  const lower = text.toLowerCase();
  const subIdx = lower.indexOf(q);
  if (subIdx >= 0) {
    const out: AgentCommandHighlightSegment[] = [];
    if (subIdx > 0) out.push({ text: text.slice(0, subIdx), matched: false });
    out.push({ text: text.slice(subIdx, subIdx + q.length), matched: true });
    if (subIdx + q.length < text.length) out.push({ text: text.slice(subIdx + q.length), matched: false });
    return out;
  }

  // Subsequence highlight fallback
  const matchedIdx: number[] = [];
  let qi = 0;
  for (let i = 0; i < lower.length && qi < q.length; i += 1) {
    if (lower.charCodeAt(i) === q.charCodeAt(qi)) {
      matchedIdx.push(i);
      qi += 1;
    }
  }
  if (qi < q.length || matchedIdx.length === 0) return [{ text, matched: false }];

  const out: AgentCommandHighlightSegment[] = [];
  let cursor = 0;
  let runStart = matchedIdx[0]!;
  let runEnd = runStart + 1;
  for (let i = 1; i < matchedIdx.length; i += 1) {
    const idx = matchedIdx[i]!;
    if (idx === runEnd) {
      runEnd += 1;
    } else {
      if (runStart > cursor) out.push({ text: text.slice(cursor, runStart), matched: false });
      out.push({ text: text.slice(runStart, runEnd), matched: true });
      cursor = runEnd;
      runStart = idx;
      runEnd = idx + 1;
    }
  }
  if (runStart > cursor) out.push({ text: text.slice(cursor, runStart), matched: false });
  out.push({ text: text.slice(runStart, runEnd), matched: true });
  if (runEnd < text.length) out.push({ text: text.slice(runEnd), matched: false });
  return out;
}

/** Filters by scope/category/query, deduplicates by stable ID, and ranks deterministically. */
export function filterAndRankCommandItems(
  items: readonly AgentCommandItem[],
  rawQuery: string,
  options?: { category?: string | null; scope?: AgentCommandPaletteScope; trustOrder?: boolean },
): AgentRankedCommandItem[] {
  const q = rawQuery.trim();
  const activeCat = options?.category ? options.category.toLowerCase() : null;
  const scopeIdentity = options?.scope?.identityId;
  const scopeWorkspace = options?.scope?.workspaceId;
  const trustOrder = Boolean(options?.trustOrder);

  const seen = new Set<string>();
  const ranked: Array<{ item: AgentCommandItem; score: number; index: number }> = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]!;
    if (seen.has(item.id)) continue;
    seen.add(item.id);

    if (scopeIdentity && item.identityId && item.identityId !== scopeIdentity) continue;
    if (scopeWorkspace && item.workspaceId && item.workspaceId !== scopeWorkspace) continue;

    if (activeCat) {
      const itemCat = (item.category ?? item.section).toLowerCase();
      if (itemCat !== activeCat) continue;
    }

    if (trustOrder) {
      ranked.push({ item, score: 1, index: i });
    } else {
      const score = q ? scoreCommandMatch(item, q) : 1;
      if (score > 0) {
        ranked.push({ item, score, index: i });
      }
    }
  }

  if (q && !trustOrder) {
    ranked.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));
  }

  return ranked.map((entry) => ({
    item: entry.item,
    score: entry.score,
    labelSegments: q ? splitCommandHighlightSegments(entry.item.label, q) : [{ text: entry.item.label, matched: false }],
  }));
}

function renderHighlightedLabel(segments: readonly AgentCommandHighlightSegment[]) {
  if (segments.length === 1 && !segments[0]!.matched) return segments[0]!.text;
  return segments.map((seg, i) =>
    seg.matched ? (
      <mark key={i} className="av-agent-cmdk-mark">
        {seg.text}
      </mark>
    ) : (
      <Fragment key={i}>{seg.text}</Fragment>
    ),
  );
}

function commandOptionDomId(prefix: string, itemId: string): string {
  return `${prefix}-opt-${encodeURIComponent(itemId)}`;
}

export function AgentCommandPalette({
  open,
  items,
  categories,
  activeCategory: controlledCategory,
  onCategoryChange,
  scope,
  status = "ready",
  statusMessage,
  placeholder = "Jump to thread, issue, DCC instance, or action...",
  emptyText = "No matching commands.",
  loadingText = "Searching...",
  deniedText = "Access denied for the current identity or workspace.",
  missingProviderText = "No search provider is authorized for this host.",
  errorText = "Unable to load search results.",
  onSearch,
  debounceMs = 120,
  virtualizeThreshold = 60,
  itemHeight = 52,
  listHeight = 340,
  autoFocus = true,
  paused = false,
  ariaLabel = "Command Palette",
  className,
  onSelectItem,
  onClose,
}: AgentCommandPaletteProps) {
  useOverlayOcclusion(open);

  const listboxId = useId();
  const optionPrefix = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const compositionRef = useRef(new CompositionBoundary());
  const virtualListRef = useRef<AgentVirtualListHandle | null>(null);
  const revisionRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const [query, setQuery] = useState("");
  const [internalCategory, setInternalCategory] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [asyncState, setAsyncState] = useState<{
    items: readonly AgentCommandItem[] | null;
    status: AgentCommandPaletteStatus | null;
    message?: string;
    loading: boolean;
  }>({ items: null, status: null, loading: false });

  const activeCategory = controlledCategory !== undefined ? controlledCategory : internalCategory;
  const setCategory = (next: string | null) => {
    if (controlledCategory === undefined) setInternalCategory(next);
    onCategoryChange?.(next);
  };

  // Cancel any in-flight host search when closing or unmounting
  useEffect(() => {
    if (!open) {
      revisionRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
      compositionRef.current.reset();
      setAsyncState({ items: null, status: null, loading: false });
    }
    return () => {
      revisionRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [open]);

  // Debounced host-side async search with strict stale-revision drop
  useEffect(() => {
    if (!open) return;
    if (!onSearch) {
      setAsyncState({ items: null, status: null, loading: false });
      return;
    }
    const rev = revisionRef.current + 1;
    revisionRef.current = rev;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const trimmed = query.trim();
    if (!trimmed) {
      setAsyncState({ items: null, status: null, loading: false });
      return;
    }

    setAsyncState((prev) => ({ ...prev, loading: true }));
    const timer = setTimeout(() => {
      onSearch(trimmed, { revision: rev, category: activeCategory, signal: controller.signal })
        .then((res) => {
          if (rev !== revisionRef.current || controller.signal.aborted) return;
          if (Array.isArray(res)) {
            setAsyncState({ items: res, status: "ready", loading: false });
          } else {
            const asyncRes = res as AgentCommandAsyncResult;
            setAsyncState({
              items: asyncRes.items,
              status: asyncRes.status ?? "ready",
              message: asyncRes.message,
              loading: false,
            });
          }
        })
        .catch(() => {
          if (rev !== revisionRef.current || controller.signal.aborted) return;
          setAsyncState({ items: [], status: "error", loading: false });
        });
    }, Math.max(0, debounceMs));

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, onSearch, query, activeCategory, debounceMs]);

  const effectiveItems = asyncState.items ?? items;
  const effectiveStatus: AgentCommandPaletteStatus =
    status !== "ready"
      ? status
      : asyncState.loading
        ? "loading"
        : (asyncState.status ?? "ready");
  const effectiveStatusMessage = statusMessage ?? asyncState.message;

  const hasAsyncItems = asyncState.items !== null;
  const matches = useMemo(
    () =>
      filterAndRankCommandItems(effectiveItems, query, {
        category: activeCategory,
        scope,
        trustOrder: hasAsyncItems,
      }),
    [effectiveItems, query, activeCategory, scope, hasAsyncItems],
  );

  const scopeIdentity = scope?.identityId ?? null;
  const scopeWorkspace = scope?.workspaceId ?? null;

  useEffect(() => {
    setHighlightedId(null);
  }, [query, activeCategory, open, scopeIdentity, scopeWorkspace]);

  const resolvedHighlightIdx = useMemo(() => {
    if (matches.length === 0) return -1;
    if (highlightedId !== null) {
      const found = matches.findIndex((entry) => entry.item.id === highlightedId);
      if (found >= 0) return found;
    }
    return 0;
  }, [matches, highlightedId]);

  useEffect(() => {
    if (highlightedId !== null && !matches.some((entry) => entry.item.id === highlightedId)) {
      setHighlightedId(null);
    }
  }, [matches, highlightedId]);

  const activeEntry = resolvedHighlightIdx >= 0 ? matches[resolvedHighlightIdx] : undefined;

  // Keep highlighted option visible when virtualized
  const useVirtual = matches.length >= virtualizeThreshold;
  useEffect(() => {
    if (!open || !useVirtual || resolvedHighlightIdx < 0) return;
    virtualListRef.current?.scrollToIndex(resolvedHighlightIdx, "center");
  }, [open, useVirtual, resolvedHighlightIdx, highlightedId]);

  useEffect(() => {
    if (open && autoFocus && !paused) {
      inputRef.current?.focus();
    }
  }, [open, autoFocus, paused]);

  if (!open) return null;

  const handleInputChange = (nextRaw: string) => {
    if (categories && categories.length > 0) {
      const lowered = nextRaw.toLowerCase();
      for (let i = 0; i < categories.length; i += 1) {
        const cat = categories[i]!;
        if (!cat.shortcut) continue;
        const sc = cat.shortcut.toLowerCase();
        if (lowered.startsWith(sc)) {
          setCategory(cat.id);
          setQuery(nextRaw.slice(cat.shortcut.length).trimStart());
          return;
        }
      }
    }
    setQuery(nextRaw);
  };

  const execute = (item?: AgentCommandItem) => {
    if (!item || item.disabled) return;
    onClose();
    onSelectItem?.(item);
    item.onSelect();
  };

  const activeDescendantId = activeEntry
    ? commandOptionDomId(optionPrefix, activeEntry.item.id)
    : undefined;

  const showExplicitState =
    effectiveStatus === "denied" ||
    effectiveStatus === "missing-provider" ||
    effectiveStatus === "error" ||
    effectiveStatus === "empty" ||
    (effectiveStatus === "loading" && matches.length === 0);

  const renderStateBanner = () => {
    if (effectiveStatus === "loading") {
      return (
        <div className="av-agent-cmdk-state" role="status" data-state="loading">
          {effectiveStatusMessage ?? loadingText}
        </div>
      );
    }
    if (effectiveStatus === "denied") {
      return (
        <div className="av-agent-cmdk-state" role="status" data-state="denied">
          {effectiveStatusMessage ?? deniedText}
        </div>
      );
    }
    if (effectiveStatus === "missing-provider") {
      return (
        <div className="av-agent-cmdk-state" role="status" data-state="missing-provider">
          {effectiveStatusMessage ?? missingProviderText}
        </div>
      );
    }
    if (effectiveStatus === "error") {
      return (
        <div className="av-agent-cmdk-state" role="alert" data-state="error">
          {effectiveStatusMessage ?? errorText}
        </div>
      );
    }
    return (
      <div className="av-agent-cmdk-state" role="status" data-state="empty">
        {effectiveStatusMessage ?? emptyText}
      </div>
    );
  };

  const renderOption = (entry: AgentRankedCommandItem, idx: number, showSectionTag = false) => {
    const { item, labelSegments } = entry;
    const isHighlighted = idx === resolvedHighlightIdx;
    return (
      <button
        id={commandOptionDomId(optionPrefix, item.id)}
        type="button"
        role="option"
        aria-selected={isHighlighted}
        aria-disabled={item.disabled || undefined}
        disabled={item.disabled}
        className="av-agent-cmdk-item"
        data-command-id={item.id}
        data-highlighted={isHighlighted}
        data-category={item.category ?? item.section.toLowerCase()}
        onMouseEnter={() => setHighlightedId(item.id)}
        onClick={() => execute(item)}
      >
        <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
          <span className="av-agent-cmdk-label">
            {renderHighlightedLabel(labelSegments)}
          </span>
          {(item.detail || showSectionTag) && (
            <span className="av-agent-cmdk-detail">
              {showSectionTag ? `${item.section}${item.detail ? ` · ${item.detail}` : ""}` : item.detail}
            </span>
          )}
        </span>
        {item.shortcut && <span className="av-agent-cmdk-kbd">{item.shortcut}</span>}
      </button>
    );
  };

  return (
    <div
      className={`av-agent-cmdk-backdrop${className ? ` ${className}` : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      data-testid="agent-command-palette"
      data-paused={paused ? "true" : undefined}
      data-status={effectiveStatus}
      onClick={onClose}
    >
      <div
        className="av-agent-cmdk-dialog"
        data-paused={paused ? "true" : undefined}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (compositionRef.current.key(e.nativeEvent) !== "ordinary") return;
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            if (matches.length === 0) return;
            const nextIdx = Math.min(matches.length - 1, Math.max(0, resolvedHighlightIdx) + 1);
            setHighlightedId(matches[nextIdx]!.item.id);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (matches.length === 0) return;
            const nextIdx = Math.max(0, Math.max(0, resolvedHighlightIdx) - 1);
            setHighlightedId(matches[nextIdx]!.item.id);
          } else if (e.key === "Home") {
            e.preventDefault();
            setHighlightedId(matches[0]?.item.id ?? null);
          } else if (e.key === "End") {
            e.preventDefault();
            setHighlightedId(matches[matches.length - 1]?.item.id ?? null);
          } else if (e.key === "Enter") {
            e.preventDefault();
            execute(activeEntry?.item);
          }
        }}
      >
        <div className="av-agent-cmdk-input-row">
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-activedescendant={activeDescendantId}
            autoFocus={autoFocus && !paused}
            className="av-agent-cmdk-input"
            value={query}
            onCompositionStart={() => compositionRef.current.start()}
            onCompositionEnd={(e) => compositionRef.current.finish(e.timeStamp)}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder={placeholder}
            aria-label="Command search"
          />
          {effectiveStatus === "loading" && (
            <span className="av-agent-cmdk-loading-pill" role="status" aria-live="polite">
              {loadingText}
            </span>
          )}
          {query && (
            <button
              type="button"
              className="av-agent-cmdk-clear"
              aria-label="Clear command search"
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
            >
              ×
            </button>
          )}
        </div>

        {categories && categories.length > 0 && (
          <div className="av-agent-cmdk-categories" role="tablist" aria-label="Search categories">
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === null}
              className="av-agent-cmdk-cat-pill"
              data-active={activeCategory === null}
              onClick={() => setCategory(null)}
            >
              All
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat.id}
                className="av-agent-cmdk-cat-pill"
                data-active={activeCategory === cat.id}
                data-category-id={cat.id}
                title={cat.description}
                onClick={() => setCategory(activeCategory === cat.id ? null : cat.id)}
              >
                <span>{cat.label}</span>
                {cat.shortcut && <span className="av-agent-cmdk-kbd">{cat.shortcut}</span>}
              </button>
            ))}
          </div>
        )}

        <div id={listboxId} className="av-agent-cmdk-list" role="listbox" data-virtualized={useVirtual ? "true" : undefined}>
          {showExplicitState || matches.length === 0 ? (
            renderStateBanner()
          ) : useVirtual ? (
            <AgentVirtualList
              listRef={virtualListRef}
              items={matches}
              itemHeight={itemHeight}
              height={listHeight}
              getKey={(entry) => entry.item.id}
              renderItem={(entry, idx) => renderOption(entry, idx, true)}
              ariaLabel={ariaLabel}
            />
          ) : (
            matches.map((entry, idx) => {
              const showSection = idx === 0 || matches[idx - 1]!.item.section !== entry.item.section;
              return (
                <Fragment key={entry.item.id}>
                  {showSection && <div className="av-agent-cmdk-section">{entry.item.section}</div>}
                  {renderOption(entry, idx, false)}
                </Fragment>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. AgentStatusFooterBar (Orca-Style Bottom Telemetry Strip)                */
/* -------------------------------------------------------------------------- */

export interface AgentProviderQuotaPill {
  id: string;
  label: string;
  displayValue: string;
  tone?: "normal" | "warn" | "danger";
}

export interface AgentStatusFooterBarProps {
  contextLabel?: string;
  daemonOnline?: boolean;
  activeBranch?: string | null;
  quotas?: readonly AgentProviderQuotaPill[];
  runningWorkersCount?: number;
  needsYouCount?: number;
  onSelectContext?: () => void;
  onSelectQuota?: (quota: AgentProviderQuotaPill) => void;
  onOpenNeedsYou?: () => void;
  onOpenCommandPalette?: () => void;
  className?: string;
}

export function AgentStatusFooterBar({
  contextLabel = "local",
  daemonOnline = true,
  activeBranch = null,
  quotas = [],
  runningWorkersCount = 0,
  needsYouCount = 0,
  onSelectContext,
  onSelectQuota,
  onOpenNeedsYou,
  onOpenCommandPalette,
  className,
}: AgentStatusFooterBarProps) {
  return (
    <footer
      className={`av-agent-status-footer${className ? ` ${className}` : ""}`}
      data-testid="agent-status-footer-bar"
      aria-label="Workspace telemetry"
    >
      <div className="av-agent-status-group">
        <button
          type="button"
          className="av-agent-status-item"
          data-tone={daemonOnline ? "ok" : "danger"}
          onClick={onSelectContext}
        >
          <span>●</span>
          <span>{contextLabel}</span>
        </button>

        {activeBranch && (
          <span className="av-agent-status-item" style={{ cursor: "default" }}>
            ⎇ {activeBranch}
          </span>
        )}

        {quotas.map((q) => (
          <button
            key={q.id}
            type="button"
            className="av-agent-status-item"
            data-quota-id={q.id}
            data-tone={q.tone}
            onClick={() => onSelectQuota?.(q)}
          >
            <span>{q.label}</span>
            <strong>{q.displayValue}</strong>
          </button>
        ))}
      </div>

      <div className="av-agent-status-group">
        {runningWorkersCount > 0 && (
          <span className="av-agent-status-item" style={{ cursor: "default" }}>
            Workers {runningWorkersCount}
          </span>
        )}
        {needsYouCount > 0 && (
          <button
            type="button"
            className="av-agent-status-item"
            data-testid="btn-footer-needs-you"
            data-tone="warn"
            onClick={onOpenNeedsYou}
          >
            Needs You ({needsYouCount})
          </button>
        )}
        {onOpenCommandPalette && (
          <button
            type="button"
            className="av-agent-status-item"
            data-testid="btn-footer-cmdk"
            onClick={onOpenCommandPalette}
          >
            ⌘K
          </button>
        )}
      </div>
    </footer>
  );
}
