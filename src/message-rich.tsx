"use client";

import { useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { AgentWorkerEmblem } from "./session-tree.js";

/* -------------------------------------------------------------------------- */
/* 1. AgentFileArtifactCard (Elevated Horizontal Document / Deliverable Card) */
/* -------------------------------------------------------------------------- */

export type AgentFileArtifactKind =
  | "spreadsheet"
  | "document"
  | "video"
  | "image"
  | "model3d"
  | "code"
  | "archive"
  | "file";

export function detectFileArtifactKind(nameOrPath: string): {
  kind: AgentFileArtifactKind;
  subtitle: string;
} {
  const lower = (nameOrPath || "").toLowerCase();
  if (/\.(?:xlsx?|csv|tsv|numbers)$/.test(lower)) return { kind: "spreadsheet", subtitle: "Excel" };
  if (/\.(?:pdf|docx?|pptx?|md|mdx|rtf|txt)$/.test(lower)) return { kind: "document", subtitle: "Document" };
  if (/\.(?:mp4|webm|mov|m4v|mkv)$/.test(lower)) return { kind: "video", subtitle: "Video" };
  if (/\.(?:png|jpe?g|webp|gif|svg|exr|hdr)$/.test(lower)) return { kind: "image", subtitle: "Image" };
  if (/\.(?:usd|usda|usdc|usdz|fbx|glb|gltf|obj|blend|ma|mb|hip|max)$/.test(lower)) {
    return { kind: "model3d", subtitle: "3D Asset" };
  }
  if (/\.(?:zip|tar|gz|7z|tgz)$/.test(lower)) return { kind: "archive", subtitle: "Archive" };
  if (/\.(?:ts|tsx|js|jsx|py|rs|go|cpp|json|ya?ml|toml|sh|ps1)$/.test(lower)) {
    return { kind: "code", subtitle: "Code" };
  }
  return { kind: "file", subtitle: "File" };
}

function FileArtifactGlyph({ kind }: { kind: AgentFileArtifactKind }) {
  switch (kind) {
    case "spreadsheet":
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <path d="M3 9h18M3 15h18M9 3v18" />
        </svg>
      );
    case "video":
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="4" width="20" height="16" rx="3" />
          <polygon points="10 9 15 12 10 15 10 9" fill="currentColor" stroke="none" />
        </svg>
      );
    case "model3d":
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" />
          <path d="M3 7l9 5 9-5M12 12v10" />
        </svg>
      );
    default:
      return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
      );
  }
}

export interface AgentFileArtifactCardProps {
  name: string;
  path: string;
  kind?: AgentFileArtifactKind;
  subtitle?: string;
  sizeLabel?: string;
  openLabel?: string;
  onOpen?: (path: string) => void;
  onOpenMenu?: (e: ReactMouseEvent, path: string) => void;
  className?: string;
}

export function AgentFileArtifactCard({
  name,
  path,
  kind,
  subtitle,
  sizeLabel,
  openLabel = "Open",
  onOpen,
  onOpenMenu,
  className,
}: AgentFileArtifactCardProps) {
  const detected = detectFileArtifactKind(name || path);
  const resolvedKind = kind ?? detected.kind;
  const resolvedSubtitle = subtitle ?? detected.subtitle;

  return (
    <div
      data-testid="agent-file-artifact-card"
      data-kind={resolvedKind}
      className={`av-artifact-card${className ? ` ${className}` : ""}`}
      onContextMenu={onOpenMenu ? (e) => onOpenMenu(e, path) : undefined}
    >
      <div className="av-artifact-left" onClick={() => onOpen?.(path)}>
        <span className="av-artifact-badge" data-kind={resolvedKind}>
          <FileArtifactGlyph kind={resolvedKind} />
        </span>
        <div className="av-artifact-meta">
          <div className="av-artifact-name" title={path}>
            {name}
          </div>
          <div className="av-artifact-sub">
            <span>{resolvedSubtitle}</span>
            {sizeLabel && <span>· {sizeLabel}</span>}
          </div>
        </div>
      </div>

      <div className="av-artifact-actions">
        {onOpen && (
          <button
            type="button"
            data-testid="agent-artifact-open-btn"
            className="av-artifact-open-btn"
            onClick={() => onOpen(path)}
          >
            <span>{openLabel}</span>
          </button>
        )}
        {onOpenMenu && (
          <button
            type="button"
            data-testid="agent-artifact-menu-btn"
            className="av-artifact-caret-btn"
            aria-label="More file actions"
            onClick={(e) => onOpenMenu(e, path)}
          >
            ▾
          </button>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentTurnTraceBar (Compact Collapsible Duration & Steps Disclosure)     */
/* -------------------------------------------------------------------------- */

export interface AgentTurnTraceStep {
  id: string;
  label: string;
  detail?: string;
  status?: "done" | "running" | "error";
}

export interface AgentTurnTraceBarProps {
  durationLabel?: string;
  steps?: readonly AgentTurnTraceStep[];
  summaryLabel?: string;
  defaultOpen?: boolean;
  className?: string;
}

export function AgentTurnTraceBar({
  durationLabel,
  steps = [],
  summaryLabel,
  defaultOpen = false,
  className,
}: AgentTurnTraceBarProps) {
  const [open, setOpen] = useState(defaultOpen);
  if (!durationLabel && steps.length === 0 && !summaryLabel) return null;

  const heading = [
    durationLabel,
    summaryLabel || (steps.length > 0 ? `${steps.length} steps` : undefined),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      data-testid="agent-turn-trace-bar"
      data-open={open ? "true" : "false"}
      className={`av-turn-trace${className ? ` ${className}` : ""}`}
    >
      <button
        type="button"
        className="av-turn-trace-trigger"
        onClick={() => steps.length > 0 && setOpen((v) => !v)}
        aria-expanded={open}
        disabled={steps.length === 0}
      >
        <span>{heading}</span>
        {steps.length > 0 && (
          <span className="av-turn-trace-chevron" aria-hidden="true">
            {open ? "⌄" : "›"}
          </span>
        )}
      </button>

      {open && steps.length > 0 && (
        <ul className="av-turn-trace-list" data-testid="agent-turn-trace-steps">
          {steps.map((s) => (
            <li key={s.id} className="av-turn-trace-item" data-status={s.status ?? "done"}>
              <span className="av-turn-trace-dot" aria-hidden="true" />
              <span className="av-turn-trace-label">{s.label}</span>
              {s.detail && <span className="av-turn-trace-detail">{s.detail}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentSessionInspectorPanel (Right-Side Changes / PRs / Subagents / Src) */
/* -------------------------------------------------------------------------- */

export interface AgentInspectorChange {
  id: string;
  label: string;
  branch?: string;
  path?: string;
}

export interface AgentInspectorPr {
  id: string;
  title: string;
  status?: "open" | "merged" | "draft";
  url?: string;
}

export interface AgentInspectorSubagent {
  id: string;
  name: string;
  role?: string;
  status?: string;
  active?: boolean;
}

export interface AgentInspectorSource {
  id: string;
  label: string;
  icon?: ReactNode;
}

export interface AgentSessionInspectorLabels {
  changesTitle?: string;
  prsTitle?: string;
  subagentsTitle?: string;
  sourcesTitle?: string;
  showMore?: (remaining: number) => string;
  backToParent?: string;
}

export interface AgentSessionInspectorPanelProps {
  changes?: readonly AgentInspectorChange[];
  prs?: readonly AgentInspectorPr[];
  subagents?: readonly AgentInspectorSubagent[];
  sources?: readonly AgentInspectorSource[];
  parentSessionLabel?: string | null;
  initialSubagentsVisible?: number;
  labels?: AgentSessionInspectorLabels;
  onSelectChange?: (item: AgentInspectorChange) => void;
  onSelectPr?: (pr: AgentInspectorPr) => void;
  onSelectSubagent?: (sub: AgentInspectorSubagent) => void;
  onSelectParent?: () => void;
  className?: string;
}

export function AgentSessionInspectorPanel({
  changes = [],
  prs = [],
  subagents = [],
  sources = [],
  parentSessionLabel,
  initialSubagentsVisible = 6,
  labels,
  onSelectChange,
  onSelectPr,
  onSelectSubagent,
  onSelectParent,
  className,
}: AgentSessionInspectorPanelProps) {
  const [subLimit, setSubLimit] = useState(initialSubagentsVisible);
  const L = {
    changesTitle: labels?.changesTitle ?? "Changes",
    prsTitle: labels?.prsTitle ?? "Pull Requests",
    subagentsTitle: labels?.subagentsTitle ?? "Sub-agents",
    sourcesTitle: labels?.sourcesTitle ?? "Sources",
    showMore: labels?.showMore ?? ((n: number) => `Show ${n} more`),
    backToParent: labels?.backToParent ?? "Parent session",
  };

  const shownSubs = subagents.slice(0, subLimit);
  const remainingSubs = Math.max(0, subagents.length - shownSubs.length);

  return (
    <aside
      data-testid="agent-session-inspector"
      className={`av-inspector-root${className ? ` ${className}` : ""}`}
    >
      {parentSessionLabel && onSelectParent && (
        <button
          type="button"
          data-testid="agent-inspector-parent-btn"
          className="av-inspector-parent-btn"
          onClick={onSelectParent}
        >
          <span>↖ {L.backToParent}:</span>
          <span className="av-inspector-truncate">{parentSessionLabel}</span>
        </button>
      )}

      {changes.length > 0 && (
        <section className="av-inspector-sec">
          <div className="av-inspector-sec-title">{L.changesTitle}</div>
          <div className="av-inspector-list">
            {changes.map((ch) => (
              <button
                key={ch.id}
                type="button"
                className="av-inspector-row"
                onClick={() => onSelectChange?.(ch)}
                title={ch.path || ch.label}
              >
                <span className="av-inspector-glyph" aria-hidden="true">⎇</span>
                <span className="av-inspector-truncate">
                  {ch.label}
                  {ch.branch ? ` · ${ch.branch}` : ""}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {prs.length > 0 && (
        <section className="av-inspector-sec">
          <div className="av-inspector-sec-title">{L.prsTitle}</div>
          <div className="av-inspector-list">
            {prs.map((pr) => (
              <button
                key={pr.id}
                type="button"
                className="av-inspector-row"
                onClick={() => onSelectPr?.(pr)}
                title={pr.title}
              >
                <span className="av-inspector-pr-dot" data-status={pr.status ?? "open"} />
                <span className="av-inspector-truncate">{pr.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {subagents.length > 0 && (
        <section className="av-inspector-sec" data-testid="agent-inspector-subagents">
          <div className="av-inspector-sec-title">
            <span>{L.subagentsTitle}</span>
            <span className="av-inspector-count">{subagents.length}</span>
          </div>
          <div className="av-inspector-list">
            {shownSubs.map((sub) => (
              <button
                key={sub.id}
                type="button"
                data-testid={`agent-inspector-sub-${sub.id}`}
                className={`av-inspector-row${sub.active ? " is-active" : ""}`}
                onClick={() => onSelectSubagent?.(sub)}
              >
                <AgentWorkerEmblem name={sub.name} size={13} />
                <span className="av-inspector-truncate">{sub.name}</span>
                {sub.role && sub.role !== "default" && (
                  <span className="av-inspector-tag">{sub.role}</span>
                )}
              </button>
            ))}
            {remainingSubs > 0 && (
              <button
                type="button"
                data-testid="agent-inspector-sub-more"
                className="av-inspector-more"
                onClick={() => setSubLimit((v) => v + 12)}
              >
                {L.showMore(remainingSubs)}
              </button>
            )}
          </div>
        </section>
      )}

      {sources.length > 0 && (
        <section className="av-inspector-sec">
          <div className="av-inspector-sec-title">{L.sourcesTitle}</div>
          <div className="av-inspector-list">
            {sources.map((src) => (
              <div key={src.id} className="av-inspector-row is-static">
                {src.icon && <span className="av-inspector-glyph">{src.icon}</span>}
                <span className="av-inspector-truncate">{src.label}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </aside>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. AgentTurnScrubberRail (Left-Margin Mini Turn Tick Navigator)            */
/* -------------------------------------------------------------------------- */

export interface AgentTurnScrubberItem {
  id: string;
  label: string;
  role: "user" | "assistant" | string;
}

export function AgentTurnScrubberRail({
  turns,
  activeTurnId,
  onJumpToTurn,
  className,
}: {
  turns: readonly AgentTurnScrubberItem[];
  activeTurnId?: string | null;
  onJumpToTurn: (id: string) => void;
  className?: string;
}) {
  if (turns.length < 3) return null;
  return (
    <nav
      aria-label="Conversation turns"
      data-testid="agent-turn-scrubber"
      className={`av-scrubber-rail${className ? ` ${className}` : ""}`}
    >
      {turns.map((turn) => (
        <button
          key={turn.id}
          type="button"
          title={turn.label}
          aria-label={turn.label}
          data-role={turn.role}
          className={`av-scrubber-tick${activeTurnId === turn.id ? " is-active" : ""}`}
          onClick={() => onJumpToTurn(turn.id)}
        />
      ))}
    </nav>
  );
}
