"use client";

import { WindowedRows, WINDOWING_THRESHOLD, type WindowedRow } from "./windowed-rows.js";
import { Fragment, useEffect, useMemo, useState } from "react";
import { AgentStatusDot } from "./collapsible.js";
import { useOverlayOcclusion } from "./overlay-context.js";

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

export interface AgentCommandItem {
  id: string;
  label: string;
  section: string;
  detail?: string;
  shortcut?: string;
  keywords?: readonly string[];
  onSelect: () => void;
}

export interface AgentCommandPaletteProps {
  open: boolean;
  items: readonly AgentCommandItem[];
  placeholder?: string;
  emptyText?: string;
  onClose: () => void;
}

export function AgentCommandPalette({
  open,
  items,
  placeholder = "Jump to thread, issue, DCC instance, or action...",
  emptyText = "No matching commands.",
  onClose,
}: AgentCommandPaletteProps) {
  useOverlayOcclusion(open);

  const [query, setQuery] = useState("");
  const [highlightIdx, setHighlightIdx] = useState(0);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      [item.label, item.section, item.detail, ...(item.keywords ?? [])]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query, open]);

  if (!open) return null;

  const execute = (item?: AgentCommandItem) => {
    if (!item) return;
    onClose();
    item.onSelect();
  };

  return (
    <div
      className="av-agent-cmdk-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      data-testid="agent-command-palette"
      onClick={onClose}
    >
      <div
        className="av-agent-cmdk-dialog"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlightIdx((i) => Math.min(Math.max(0, matches.length - 1), i + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlightIdx((i) => Math.max(0, i - 1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            execute(matches[highlightIdx]);
          }
        }}
      >
        <input
          type="search"
          autoFocus
          className="av-agent-cmdk-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label="Command search"
        />

        <div className="av-agent-cmdk-list" role="listbox">
          {matches.length === 0 ? (
            <div style={{ padding: "1.5rem 1rem", textAlign: "center", color: "var(--av-agent-muted, #9a9aa4)" }}>
              {emptyText}
            </div>
          ) : (
            matches.map((item, idx) => {
              const showSection = idx === 0 || matches[idx - 1].section !== item.section;
              return (
                <Fragment key={item.id}>
                  {showSection && <div className="av-agent-cmdk-section">{item.section}</div>}
                  <button
                    type="button"
                    role="option"
                    aria-selected={idx === highlightIdx}
                    className="av-agent-cmdk-item"
                    data-command-id={item.id}
                    data-highlighted={idx === highlightIdx}
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => execute(item)}
                  >
                    <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
                      <span style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {item.label}
                      </span>
                      {item.detail && (
                        <span style={{ fontSize: "0.7rem", color: "var(--av-agent-muted, #9a9aa4)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {item.detail}
                        </span>
                      )}
                    </span>
                    {item.shortcut && <span className="av-agent-cmdk-kbd">{item.shortcut}</span>}
                  </button>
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
