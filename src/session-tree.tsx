"use client";

import { useMemo, useState, type ReactNode } from "react";

/* -------------------------------------------------------------------------- */
/* Orca-Style Collapsible Project -> Session -> Sub-Agent Tree Engine         */
/* Collapses sessions sharing the same project directory and nests spawned    */
/* sub-agents beneath their parent session with deterministic worker emblems. */
/* -------------------------------------------------------------------------- */

export type AgentSessionNodeStatus =
  | "running"
  | "idle"
  | "sleeping"
  | "completed"
  | "error"
  | (string & {});

export interface AgentProjectSessionItem {
  id: string;
  externalId?: string;
  title: string;
  provider: string;
  projectDir?: string | null;
  projectName?: string | null;
  branch?: string | null;
  parentId?: string | null;
  agentNickname?: string | null;
  agentRole?: string | null;
  isSubagent?: boolean;
  status?: AgentSessionNodeStatus;
  updatedAt?: string;
  updatedEpoch?: number;
  updatedLabel?: string;
  messageCount?: number;
  isMainBranch?: boolean;
}

export interface AgentSessionTreeNode {
  item: AgentProjectSessionItem;
  children: AgentSessionTreeNode[];
  providers: string[];
  totalCount: number;
}

export interface AgentProjectGroup {
  key: string;
  name: string;
  monogram: string;
  monogramHue: number;
  projectDir: string | null;
  providers: string[];
  sessions: AgentSessionTreeNode[];
  totalSessions: number;
  latestEpoch: number;
}

const WORKER_PALETTE = [
  "#f97316",
  "#38bdf8",
  "#10b981",
  "#a855f7",
  "#ec4899",
  "#eab308",
  "#06b6d4",
  "#6366f1",
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** Deterministic colored geometric worker emblem (matching Bacon / Nietzsche / Sagan / Newton style). */
export function AgentWorkerEmblem({
  name,
  size = 13,
}: {
  name: string;
  size?: number;
}) {
  const h = hashString(name || "worker");
  const color = WORKER_PALETTE[h % WORKER_PALETTE.length]!;
  const variant = h % 4;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="av-tree-worker-emblem"
    >
      {variant === 0 && (
        <path
          d="M8 1.8 13.6 5v6L8 14.2 2.4 11V5L8 1.8Z"
          fill={color}
          fillOpacity="0.9"
        />
      )}
      {variant === 1 && (
        <circle cx="8" cy="8" r="5.5" fill={color} fillOpacity="0.9" />
      )}
      {variant === 2 && (
        <path
          d="M8 1.6 9.8 6.2 14.4 8 9.8 9.8 8 14.4 6.2 9.8 1.6 8 6.2 6.2Z"
          fill={color}
          fillOpacity="0.92"
        />
      )}
      {variant === 3 && (
        <rect
          x="3.1"
          y="3.1"
          width="9.8"
          height="9.8"
          rx="2.6"
          transform="rotate(45 8 8)"
          fill={color}
          fillOpacity="0.9"
        />
      )}
    </svg>
  );
}

function normalizeProjectKey(dir?: string | null, name?: string | null): {
  key: string;
  displayName: string;
  cleanDir: string | null;
} {
  const rawDir = (dir || "").trim().replace(/\\/g, "/").replace(/\/+$/, "");
  if (rawDir) {
    const segs = rawDir.split("/").filter(Boolean);
    const base = (name || "").trim() || segs[segs.length - 1] || rawDir;
    return {
      key: rawDir.toLowerCase(),
      displayName: base,
      cleanDir: rawDir,
    };
  }
  const cleanName = (name || "").trim();
  if (cleanName) {
    return {
      key: `name:${cleanName.toLowerCase()}`,
      displayName: cleanName,
      cleanDir: null,
    };
  }
  return { key: "__ungrouped__", displayName: "~", cleanDir: null };
}

function buildMonogram(name: string): string {
  const clean = name.replace(/[^a-zA-Z0-9\u4e00-\u9fff-_ ]/g, "").trim();
  if (!clean || clean === "~") return "~";
  const parts = clean.split(/[-_\s]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function collectNodeProviders(node: AgentSessionTreeNode): string[] {
  const set = new Set<string>([node.item.provider]);
  for (const child of node.children) {
    for (const p of collectNodeProviders(child)) set.add(p);
  }
  return Array.from(set);
}

function countTreeNodes(node: AgentSessionTreeNode): number {
  return 1 + node.children.reduce((acc, c) => acc + countTreeNodes(c), 0);
}

/**
 * Pure tree builder:
 * 1. Links explicit `parentId` sub-agents underneath their parent session.
 * 2. Folds duplicate-title sibling sub-agents sharing the same `(project, branch, title)`
 *    under the latest root item so 15+ spawned workers never spam the sidebar.
 * 3. Groups root sessions by normalized project directory (Orca-style collapsible projects).
 */
export function buildProjectSessionTree(
  items: readonly AgentProjectSessionItem[],
): AgentProjectGroup[] {
  if (items.length === 0) return [];

  // Index by both `id` and `externalId` so parentId links resolve reliably
  const byId = new Map<string, AgentSessionTreeNode>();
  const byExternalId = new Map<string, AgentSessionTreeNode>();
  const allNodes: AgentSessionTreeNode[] = items.map((item) => {
    const node: AgentSessionTreeNode = {
      item,
      children: [],
      providers: [item.provider],
      totalCount: 1,
    };
    byId.set(item.id, node);
    if (item.externalId) byExternalId.set(item.externalId, node);
    return node;
  });

  const attachedIds = new Set<string>();

  // Pass 1: Explicit parentId nesting (cycle-safe)
  for (const node of allNodes) {
    const pid = node.item.parentId?.trim();
    if (!pid) continue;
    const parent = byId.get(pid) ?? byExternalId.get(pid);
    if (parent && parent.item.id !== node.item.id) {
      // Prevent accidental cycles
      let cursor: AgentSessionTreeNode | undefined = parent;
      let createsCycle = false;
      const visited = new Set<string>([node.item.id]);
      while (cursor) {
        if (visited.has(cursor.item.id)) {
          createsCycle = true;
          break;
        }
        visited.add(cursor.item.id);
        const nextPid: string | undefined = cursor.item.parentId?.trim();
        cursor = nextPid ? byId.get(nextPid) ?? byExternalId.get(nextPid) : undefined;
      }
      if (!createsCycle) {
        parent.children.push(node);
        attachedIds.add(node.item.id);
      }
    }
  }

  // Pass 2: Fold orphan sub-agents or repeated identical-title sibling workers in same project+branch
  const rootCandidates = allNodes.filter((n) => !attachedIds.has(n.item.id));
  const foldKeyMap = new Map<string, AgentSessionTreeNode>();
  const finalRoots: AgentSessionTreeNode[] = [];

  for (const node of rootCandidates) {
    const { key: projKey } = normalizeProjectKey(node.item.projectDir, node.item.projectName);
    const branchKey = (node.item.branch || "").trim().toLowerCase();
    const titleKey = node.item.title.trim().toLowerCase();
    const foldKey = `${projKey}::${branchKey}::${titleKey}`;

    const existingLeader = foldKeyMap.get(foldKey);
    if (
      existingLeader &&
      titleKey.length > 0 &&
      (node.item.isSubagent ||
        Boolean(node.item.parentId) ||
        Boolean(node.item.agentNickname) ||
        (projKey !== "__ungrouped__" && existingLeader.item.provider === node.item.provider))
    ) {
      existingLeader.children.push(node);
      attachedIds.add(node.item.id);
      continue;
    }

    foldKeyMap.set(foldKey, node);
    finalRoots.push(node);
  }

  // Finalize metadata on trees
  for (const root of finalRoots) {
    root.children.sort((a, b) => (b.item.updatedEpoch ?? 0) - (a.item.updatedEpoch ?? 0));
    root.providers = collectNodeProviders(root);
    root.totalCount = countTreeNodes(root);
  }

  // Pass 3: Group root sessions by canonical project directory
  const groupMap = new Map<string, AgentProjectGroup>();
  for (const root of finalRoots) {
    const { key, displayName, cleanDir } = normalizeProjectKey(
      root.item.projectDir,
      root.item.projectName,
    );
    let grp = groupMap.get(key);
    if (!grp) {
      grp = {
        key,
        name: displayName,
        monogram: buildMonogram(displayName),
        monogramHue: hashString(displayName) % 360,
        projectDir: cleanDir,
        providers: [],
        sessions: [],
        totalSessions: 0,
        latestEpoch: 0,
      };
      groupMap.set(key, grp);
    }
    grp.sessions.push(root);
    grp.totalSessions += root.totalCount;
    grp.latestEpoch = Math.max(grp.latestEpoch, root.item.updatedEpoch ?? 0);
    for (const p of root.providers) {
      if (!grp.providers.includes(p)) grp.providers.push(p);
    }
  }

  const groups = Array.from(groupMap.values());
  groups.sort((a, b) => {
    if (a.key === "__ungrouped__" && b.key !== "__ungrouped__") return 1;
    if (b.key === "__ungrouped__" && a.key !== "__ungrouped__") return -1;
    return b.latestEpoch - a.latestEpoch;
  });
  for (const grp of groups) {
    grp.sessions.sort((a, b) => {
      if (a.item.isMainBranch && !b.item.isMainBranch) return -1;
      if (!a.item.isMainBranch && b.item.isMainBranch) return 1;
      return (b.item.updatedEpoch ?? 0) - (a.item.updatedEpoch ?? 0);
    });
  }
  return groups;
}

/* -------------------------------------------------------------------------- */
/* Public Component: AgentProjectSessionTree                                  */
/* -------------------------------------------------------------------------- */

export interface AgentProjectSessionTreeProps {
  items: readonly AgentProjectSessionItem[];
  activeId?: string | null;
  /** Maximum sub-agents visible per parent before showing "+N more" (default 5). */
  initialVisibleChildren?: number;
  /** Initial number of project groups expanded by default (default 3). */
  initialExpandedProjects?: number;
  renderProviderIcon?: (provider: string, size?: number) => ReactNode;
  renderRowActions?: (item: AgentProjectSessionItem) => ReactNode;
  onSelectSession?: (item: AgentProjectSessionItem) => void;
  onNewProjectSession?: (group: AgentProjectGroup) => void;
  emptyLabel?: string;
  className?: string;
}

export function AgentProjectSessionTree({
  items,
  activeId,
  initialVisibleChildren = 5,
  initialExpandedProjects = 3,
  renderProviderIcon,
  renderRowActions,
  onSelectSession,
  onNewProjectSession,
  emptyLabel = "No active sessions",
  className,
}: AgentProjectSessionTreeProps) {
  const groups = useMemo(() => buildProjectSessionTree(items), [items]);
  const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({});
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [expandedLimits, setExpandedLimits] = useState<Record<string, number>>({});

  if (groups.length === 0) {
    return (
      <div className={`av-tree-empty${className ? ` ${className}` : ""}`}>
        {emptyLabel}
      </div>
    );
  }

  const toggleProject = (key: string, currentlyCollapsed: boolean) => {
    setCollapsedProjects((prev) => ({ ...prev, [key]: !currentlyCollapsed }));
  };

  const toggleParent = (id: string) => {
    setExpandedParents((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div
      data-testid="agent-project-session-tree"
      className={`av-tree-root${className ? ` ${className}` : ""}`}
    >
      {groups.map((group, groupIdx) => {
        const defaultCollapsed = groupIdx >= initialExpandedProjects;
        const isCollapsed = collapsedProjects[group.key] ?? defaultCollapsed;
        const hasActiveInside = Boolean(
          activeId &&
            group.sessions.some(
              (s) => s.item.id === activeId || s.children.some((c) => c.item.id === activeId),
            ),
        );

        return (
          <section
            key={group.key}
            data-testid={`agent-tree-project-${group.name}`}
            data-collapsed={isCollapsed ? "true" : "false"}
            className={`av-tree-project${hasActiveInside ? " has-active" : ""}`}
          >
            {/* Orca-style Project Group Header */}
            <div className="av-tree-project-head">
              <button
                type="button"
                className="av-tree-project-toggle"
                onClick={() => toggleProject(group.key, isCollapsed)}
                aria-expanded={!isCollapsed}
                title={group.projectDir || group.name}
              >
                <span
                  className="av-tree-monogram"
                  style={{
                    backgroundColor: `hsla(${group.monogramHue}, 48%, 38%, 0.24)`,
                    color: `hsl(${group.monogramHue}, 78%, 74%)`,
                    borderColor: `hsla(${group.monogramHue}, 58%, 52%, 0.34)`,
                  }}
                >
                  {group.monogram}
                </span>
                <span className="av-tree-project-name">{group.name}</span>
                {group.totalSessions > 1 && (
                  <span className="av-tree-project-count" data-testid="agent-tree-project-count">
                    {group.totalSessions}
                  </span>
                )}
              </button>

              <div className="av-tree-project-controls">
                {group.providers.length > 0 && renderProviderIcon && (
                  <span className="av-tree-provider-stack">
                    {group.providers.slice(0, 3).map((p) => (
                      <span key={p} className="av-tree-provider-dot" title={p}>
                        {renderProviderIcon(p, 11)}
                      </span>
                    ))}
                  </span>
                )}
                <button
                  type="button"
                  className="av-tree-mini-btn"
                  onClick={() => toggleProject(group.key, isCollapsed)}
                  aria-label={isCollapsed ? "Expand project" : "Collapse project"}
                >
                  {isCollapsed ? "›" : "⌄"}
                </button>
                {onNewProjectSession && (
                  <button
                    type="button"
                    className="av-tree-mini-btn"
                    onClick={() => onNewProjectSession(group)}
                    title={`New session in ${group.name}`}
                    aria-label={`New session in ${group.name}`}
                  >
                    +
                  </button>
                )}
              </div>
            </div>

            {/* Project Sessions & Nested Sub-Agent Tree */}
            {!isCollapsed && (
              <div className="av-tree-session-list">
                {group.sessions.map((node) => {
                  const isActive = activeId === node.item.id;
                  const childCount = node.children.length;
                  const hasActiveChild = Boolean(
                    activeId && node.children.some((c) => c.item.id === activeId),
                  );
                  const isExpanded = expandedParents[node.item.id] ?? hasActiveChild;
                  const visibleLimit = expandedLimits[node.item.id] ?? initialVisibleChildren;
                  const shownChildren = node.children.slice(0, visibleLimit);
                  const hiddenChildren = Math.max(0, childCount - shownChildren.length);

                  return (
                    <div
                      key={node.item.id}
                      className="av-tree-branch-block"
                      data-testid={`agent-tree-node-${node.item.id}`}
                    >
                      <div className={`av-tree-row${isActive ? " is-active" : ""}`}>
                        {childCount > 0 && (
                          <button
                            type="button"
                            data-testid={`agent-tree-expand-${node.item.id}`}
                            className="av-tree-disclosure"
                            onClick={() => toggleParent(node.item.id)}
                            aria-expanded={isExpanded}
                            title={isExpanded ? "Collapse sub-agents" : `Show ${childCount} sub-agents`}
                          >
                            {isExpanded ? "▾" : "▸"}
                          </button>
                        )}
                        <button
                          type="button"
                          className="av-tree-row-main"
                          onClick={() => onSelectSession?.(node.item)}
                          title={`${node.item.title}${node.item.branch ? ` · ${node.item.branch}` : ""}`}
                        >
                          <div className="av-tree-row-top">
                            <span className="av-tree-row-title">
                              {node.item.branch && node.item.isMainBranch ? (
                                <>
                                  <span>{node.item.branch}</span>
                                  <span className="av-tree-home-glyph" aria-hidden="true">⌂</span>
                                </>
                              ) : (
                                node.item.title
                              )}
                            </span>
                            {node.item.updatedLabel && (
                              <span className="av-tree-row-time">
                                {node.item.status === "sleeping" && (
                                  <span className="av-tree-sleep-glyph" aria-hidden="true">☾</span>
                                )}
                                {node.item.updatedLabel}
                              </span>
                            )}
                          </div>

                          <div className="av-tree-row-meta">
                            {renderProviderIcon && (
                              <span className="av-tree-row-providers">
                                {node.providers.slice(0, 3).map((p) => (
                                  <span key={p} className="av-tree-row-provider-icon">
                                    {renderProviderIcon(p, 12.5)}
                                  </span>
                                ))}
                              </span>
                            )}
                            {node.item.branch && !node.item.isMainBranch && (
                              <span className="av-tree-branch-tag">{node.item.branch}</span>
                            )}
                            {childCount > 0 && (
                              <span
                                className="av-tree-sub-pill"
                                data-testid={`agent-tree-subcount-${node.item.id}`}
                              >
                                ↳ {childCount}
                              </span>
                            )}
                          </div>
                        </button>

                        {renderRowActions && (
                          <div className="av-tree-row-actions">{renderRowActions(node.item)}</div>
                        )}
                      </div>

                      {/* Nested Sub-Agent Tree */}
                      {childCount > 0 && isExpanded && (
                        <div className="av-tree-children" data-testid={`agent-tree-children-${node.item.id}`}>
                          {shownChildren.map((child) => {
                            const childActive = activeId === child.item.id;
                            const workerLabel =
                              child.item.agentNickname ||
                              child.item.title ||
                              child.item.externalId?.slice(0, 8) ||
                              "Worker";
                            return (
                              <div
                                key={child.item.id}
                                className={`av-tree-child-row${childActive ? " is-active" : ""}`}
                              >
                                <button
                                  type="button"
                                  data-testid={`agent-tree-child-${child.item.id}`}
                                  className="av-tree-child-btn"
                                  onClick={() => onSelectSession?.(child.item)}
                                  title={`${workerLabel}${child.item.agentRole ? ` (${child.item.agentRole})` : ""} · ${child.item.title}`}
                                >
                                  <AgentWorkerEmblem name={workerLabel} size={12} />
                                  <span className="av-tree-child-name">{workerLabel}</span>
                                  {child.item.agentRole && child.item.agentRole !== "default" && (
                                    <span className="av-tree-child-role">{child.item.agentRole}</span>
                                  )}
                                  {child.item.updatedLabel && (
                                    <span className="av-tree-row-time">{child.item.updatedLabel}</span>
                                  )}
                                </button>
                                {renderRowActions && (
                                  <div className="av-tree-row-actions">{renderRowActions(child.item)}</div>
                                )}
                              </div>
                            );
                          })}
                          {hiddenChildren > 0 && (
                            <button
                              type="button"
                              data-testid={`agent-tree-more-${node.item.id}`}
                              className="av-tree-more-btn"
                              onClick={() =>
                                setExpandedLimits((prev) => ({
                                  ...prev,
                                  [node.item.id]: (prev[node.item.id] ?? initialVisibleChildren) + 12,
                                }))
                              }
                            >
                              +{hiddenChildren} more
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
