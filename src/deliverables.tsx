"use client";

import { memo, useMemo, useState, type ReactNode } from "react";

/* -------------------------------------------------------------------------- */
/* Public Data Contracts (Host-Agnostic, Zero Transport / Store Coupling)     */
/* -------------------------------------------------------------------------- */

export type AgentDeliverableKind =
  | "space"
  | "document"
  | "model3d"
  | "image"
  | "video"
  | "audio"
  | "code"
  | (string & {});

export type AgentDeliverableFacet =
  | "all"
  | "space"
  | "document"
  | "model3d"
  | "image"
  | "video"
  | "audio"
  | "system";

export interface AgentDeliverableItem {
  id: string;
  kind: AgentDeliverableKind;
  title: string;
  path: string;
  previewUrl?: string | null;
  snippet?: string | null;
  createdAt?: string | null;
  sizeBytes?: number | null;
  durationMs?: number | null;
  sessionId?: string | null;
  parentSessionId?: string | null;
  sessionTitle?: string | null;
  messageId?: string | null;
  turnIndex?: number | null;
  agentId?: string | null;
  issueKey?: string | null;
  metadata?: Readonly<Record<string, unknown>>;
}

export interface AgentDeliverableLabels {
  libraryTitle: string;
  searchPlaceholder: string;
  filesSection: string;
  mediaSection: string;
  facetAll: string;
  facetSpace: string;
  facetDocument: string;
  facetModel3d: string;
  facetImage: string;
  facetVideo: string;
  facetAudio: string;
  facetSystem: string;
  allIssues: string;
  sortRecent: string;
  sortName: string;
  selectAction: string;
  cancelSelectAction: string;
  refreshAction: string;
  createSpaceAction: string;
  previewAction: string;
  jumpToTurnAction: string;
  emptyTitle: string;
  emptyHint: string;
  outputsPillLabel: string;
  outputsPopoverTitle: string;
  openLibraryAction: string;
  noOutputsHint: string;
  issuePillEmpty: string;
  issuePopoverTitle: string;
  openBoardAction: string;
  convertToIssueAction: string;
  bindExistingHeading: string;
  sessionsCountLabel: string;
  prsCountLabel: string;
  artifactsCountLabel: string;
}

export const DEFAULT_DELIVERABLE_LABELS: AgentDeliverableLabels = {
  libraryTitle: "Library",
  searchPlaceholder: "Search deliverables...",
  filesSection: "Files",
  mediaSection: "Media",
  facetAll: "All",
  facetSpace: "Spaces",
  facetDocument: "Documents",
  facetModel3d: "3D / DCC",
  facetImage: "Images",
  facetVideo: "Videos",
  facetAudio: "Audio",
  facetSystem: "System files",
  allIssues: "All issues",
  sortRecent: "Recent",
  sortName: "Name",
  selectAction: "Select",
  cancelSelectAction: "Done",
  refreshAction: "Refresh",
  createSpaceAction: "Create space",
  previewAction: "Preview",
  jumpToTurnAction: "Locate turn",
  emptyTitle: "No deliverables yet",
  emptyHint: "Generated videos, images, Spaces, and 3D assets from your threads appear here.",
  outputsPillLabel: "Outputs",
  outputsPopoverTitle: "Thread Deliverables",
  openLibraryAction: "Open Library",
  noOutputsHint: "No deliverables captured in this conversation yet.",
  issuePillEmpty: "Issue",
  issuePopoverTitle: "Thread Issue Binding",
  openBoardAction: "Work Board",
  convertToIssueAction: "Convert thread to Issue",
  bindExistingHeading: "Bind to existing issue",
  sessionsCountLabel: "Agents",
  prsCountLabel: "PRs",
  artifactsCountLabel: "Outputs",
};

/** Allow http:, https:, blob:, data:image/*, and same-origin relative paths; reject script/file URLs. */
export function isSafeDeliverableUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  if (trimmed.startsWith("data:image/")) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "blob:";
  } catch {
    return false;
  }
}

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(ms?: number | null): string {
  if (!ms || ms <= 0) return "";
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function KindGlyph({ kind, size = 20 }: { kind: AgentDeliverableKind; size?: number }) {
  switch (kind) {
    case "video":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <rect x="2" y="4" width="20" height="16" rx="2.5" />
          <polygon points="10 9 15 12 10 15 10 9" fill="currentColor" />
        </svg>
      );
    case "image":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2.5" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <path d="m21 15-5-5L5 21" />
        </svg>
      );
    case "audio":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M3 14v-3a9 9 0 0 1 18 0v3" />
          <rect x="2" y="14" width="4" height="6" rx="1.5" />
          <rect x="18" y="14" width="4" height="6" rx="1.5" />
        </svg>
      );
    case "model3d":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" />
          <path d="M3 7l9 5 9-5M12 12v10" />
        </svg>
      );
    case "space":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
          <path d="M14 2v6h6M8 13h8M8 17h5" />
        </svg>
      );
  }
}

function PreviewIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function LocateIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </svg>
  );
}

const DeliverableCard = memo(function DeliverableCard({
  item,
  selected,
  selectMode,
  labels: L,
  onToggleSelect,
  onPreview,
  onJumpToTurn,
}: {
  item: AgentDeliverableItem;
  selected: boolean;
  selectMode: boolean;
  labels: AgentDeliverableLabels;
  onToggleSelect: (id: string) => void;
  onPreview?: (item: AgentDeliverableItem) => void;
  onJumpToTurn?: (item: AgentDeliverableItem) => void;
}) {
  const safeThumb =
    item.kind === "image" && isSafeDeliverableUrl(item.previewUrl)
      ? item.previewUrl!
      : null;
  const duration = formatDuration(item.durationMs);
  const size = formatBytes(item.sizeBytes);

  return (
    <article
      className="av-agent-deliv-card"
      data-deliverable-id={item.id}
      data-selected={selected}
    >
      <button
        type="button"
        className="av-agent-deliv-thumb"
        onClick={() => (selectMode ? onToggleSelect(item.id) : onPreview?.(item))}
        aria-label={`${L.previewAction} ${item.title}`}
      >
        {safeThumb ? (
          <img src={safeThumb} alt={item.title} loading="lazy" />
        ) : (
          <KindGlyph kind={item.kind} size={24} />
        )}
        <span className="av-agent-deliv-kind-pill" title={item.kind}>
          <KindGlyph kind={item.kind} size={12} />
          <span className="av-sr-only">{item.kind}</span>
        </span>
        {selected && (
          <span className="av-agent-deliv-selected-pill" aria-hidden="true">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </span>
        )}
        {duration && <span className="av-agent-deliv-duration-pill">{duration}</span>}
      </button>
      <div className="av-agent-deliv-card-body">
        <div className="av-agent-deliv-card-head">
          <h3 className="av-agent-deliv-card-title" title={item.title}>
            {item.title}
          </h3>
          <div className="av-agent-deliv-card-icons">
            {onPreview && (
              <button
                type="button"
                className="av-agent-deliv-btn"
                data-icon="true"
                aria-label={L.previewAction}
                title={L.previewAction}
                onClick={() => onPreview(item)}
              >
                <PreviewIcon />
                <span className="av-sr-only">{L.previewAction}</span>
              </button>
            )}
            {onJumpToTurn && (item.sessionId || item.parentSessionId) && (
              <button
                type="button"
                className="av-agent-deliv-btn"
                data-icon="true"
                aria-label={L.jumpToTurnAction}
                title={L.jumpToTurnAction}
                onClick={() => onJumpToTurn(item)}
              >
                <LocateIcon />
                <span className="av-sr-only">{L.jumpToTurnAction}</span>
              </button>
            )}
          </div>
        </div>
        {item.snippet && (
          <p className="av-agent-deliv-card-snippet">{item.snippet}</p>
        )}
        <div className="av-agent-deliv-meta">
          {item.issueKey && (
            <span className="av-agent-deliv-issue-tag">{item.issueKey}</span>
          )}
          {item.agentId && <span>{item.agentId}</span>}
          {size && <span>{size}</span>}
        </div>
      </div>
    </article>
  );
});

/* -------------------------------------------------------------------------- */
/* 1. AgentDeliverableLibrary (Muse-Style Global Library)                     */
/* -------------------------------------------------------------------------- */

export interface AgentDeliverableLibraryProps {
  items: readonly AgentDeliverableItem[];
  loading?: boolean;
  activeFacet?: AgentDeliverableFacet;
  onFacetChange?: (facet: AgentDeliverableFacet) => void;
  onPreview?: (item: AgentDeliverableItem) => void;
  onJumpToTurn?: (item: AgentDeliverableItem) => void;
  onRefresh?: () => void;
  onCreateSpace?: () => void;
  onSelectionChange?: (selectedIds: string[]) => void;
  /** Optional host-provided view for the bottom "System files" facet (e.g. DCC outliner + workspace files). */
  systemSlot?: ReactNode;
  labels?: Partial<AgentDeliverableLabels>;
  className?: string;
}

export function AgentDeliverableLibrary({
  items,
  loading = false,
  activeFacet: controlledFacet,
  onFacetChange,
  onPreview,
  onJumpToTurn,
  onRefresh,
  onCreateSpace,
  onSelectionChange,
  systemSlot,
  labels: labelOverrides,
  className,
}: AgentDeliverableLibraryProps) {
  const L = { ...DEFAULT_DELIVERABLE_LABELS, ...labelOverrides };
  const [internalFacet, setInternalFacet] = useState<AgentDeliverableFacet>("all");
  const [query, setQuery] = useState("");
  const [issueFilter, setIssueFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"recent" | "name">("recent");
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const facet = controlledFacet ?? internalFacet;
  const setFacet = (next: AgentDeliverableFacet) => {
    setInternalFacet(next);
    onFacetChange?.(next);
  };

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      all: items.length,
      space: 0,
      document: 0,
      model3d: 0,
      image: 0,
      video: 0,
      audio: 0,
    };
    for (const item of items) {
      map[item.kind] = (map[item.kind] ?? 0) + 1;
    }
    return map;
  }, [items]);

  const issueKeys = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.issueKey) set.add(item.issueKey);
    }
    return [...set].sort();
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (facet !== "all" && facet !== "system" && item.kind !== facet) return false;
      if (issueFilter !== "all" && item.issueKey !== issueFilter) return false;
      if (!q) return true;
      return [
        item.title,
        item.path,
        item.snippet,
        item.issueKey,
        item.agentId,
        item.sessionTitle,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
    return [...filtered].sort((a, b) =>
      sortBy === "name"
        ? a.title.localeCompare(b.title)
        : (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
    );
  }, [items, facet, issueFilter, query, sortBy]);

  const toggleSelect = (id: string) => {
    const next = selectedIds.includes(id)
      ? selectedIds.filter((x) => x !== id)
      : [...selectedIds, id];
    setSelectedIds(next);
    onSelectionChange?.(next);
  };

  const facetTitle: Record<AgentDeliverableFacet, string> = {
    all: L.libraryTitle,
    space: L.facetSpace,
    document: L.facetDocument,
    model3d: L.facetModel3d,
    image: L.facetImage,
    video: L.facetVideo,
    audio: L.facetAudio,
    system: L.facetSystem,
  };

  const fileFacets: Array<{ id: AgentDeliverableFacet; label: string }> = [
    { id: "all", label: L.facetAll },
    { id: "space", label: L.facetSpace },
    { id: "document", label: L.facetDocument },
    { id: "model3d", label: L.facetModel3d },
  ];

  const mediaFacets: Array<{ id: AgentDeliverableFacet; label: string }> = [
    { id: "image", label: L.facetImage },
    { id: "video", label: L.facetVideo },
    { id: "audio", label: L.facetAudio },
  ];

  return (
    <div className={`av-agent-deliv-root${className ? ` ${className}` : ""}`} data-testid="agent-deliverable-library">
      {/* Left Facet Rail (desktop/tablet; hides on narrow DCC docks) */}
      <aside className="av-agent-deliv-rail" aria-label={L.libraryTitle}>
        <div className="av-agent-deliv-search-wrap">
          <svg
            className="av-agent-deliv-search-icon"
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            className="av-agent-deliv-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={L.searchPlaceholder}
            aria-label={L.searchPlaceholder}
          />
        </div>

        <div className="av-agent-deliv-group">
          <div className="av-agent-deliv-group-label">{L.filesSection}</div>
          {fileFacets.map((f) => (
            <button
              key={f.id}
              type="button"
              className="av-agent-deliv-nav-btn"
              data-facet={f.id}
              data-active={facet === f.id}
              onClick={() => setFacet(f.id)}
            >
              <span className="av-agent-deliv-nav-label">
                <span>{f.label}</span>
              </span>
              <span className="av-agent-deliv-count">{counts[f.id] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="av-agent-deliv-group">
          <div className="av-agent-deliv-group-label">{L.mediaSection}</div>
          {mediaFacets.map((f) => (
            <button
              key={f.id}
              type="button"
              className="av-agent-deliv-nav-btn"
              data-facet={f.id}
              data-active={facet === f.id}
              onClick={() => setFacet(f.id)}
            >
              <span className="av-agent-deliv-nav-label">
                <span>{f.label}</span>
              </span>
              <span className="av-agent-deliv-count">{counts[f.id] ?? 0}</span>
            </button>
          ))}
        </div>

        {systemSlot && (
          <div className="av-agent-deliv-rail-foot">
            <button
              type="button"
              className="av-agent-deliv-nav-btn"
              data-facet="system"
              data-active={facet === "system"}
              onClick={() => setFacet("system")}
            >
              <span className="av-agent-deliv-nav-label">
                <span>{L.facetSystem}</span>
              </span>
            </button>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="av-agent-deliv-main">
        <header className="av-agent-deliv-header">
          <h2 className="av-agent-deliv-title">{facetTitle[facet]}</h2>
          <div className="av-agent-deliv-actions">
            {issueKeys.length > 0 && facet !== "system" && (
              <select
                className="av-agent-deliv-select"
                aria-label={L.allIssues}
                value={issueFilter}
                onChange={(e) => setIssueFilter(e.target.value)}
              >
                <option value="all">{L.allIssues}</option>
                {issueKeys.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            )}
            {facet !== "system" && (
              <button
                type="button"
                className="av-agent-deliv-btn"
                onClick={() => setSortBy((s) => (s === "recent" ? "name" : "recent"))}
              >
                {sortBy === "recent" ? L.sortRecent : L.sortName}
              </button>
            )}
            {onSelectionChange && facet !== "system" && (
              <button
                type="button"
                className="av-agent-deliv-btn"
                data-active={selectMode}
                onClick={() => {
                  const next = !selectMode;
                  setSelectMode(next);
                  if (!next) {
                    setSelectedIds([]);
                    onSelectionChange([]);
                  }
                }}
              >
                {selectMode ? `${L.cancelSelectAction} (${selectedIds.length})` : L.selectAction}
              </button>
            )}
            {onRefresh && (
              <button
                type="button"
                className="av-agent-deliv-btn"
                disabled={loading}
                onClick={onRefresh}
              >
                {L.refreshAction}
              </button>
            )}
            {onCreateSpace && (
              <button
                type="button"
                className="av-agent-deliv-btn"
                data-primary="true"
                onClick={onCreateSpace}
              >
                + {L.createSpaceAction}
              </button>
            )}
          </div>
        </header>

        {/* Responsive horizontal chip bar for Mobile & Embedded DCC Docks (<720px) */}
        <div className="av-agent-deliv-mobile-chips" role="tablist" aria-label={L.libraryTitle}>
          {[...fileFacets, ...mediaFacets, ...(systemSlot ? [{ id: "system" as const, label: L.facetSystem }] : [])].map(
            (f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={facet === f.id}
                className="av-agent-deliv-chip"
                data-active={facet === f.id}
                onClick={() => setFacet(f.id)}
              >
                <span>{f.label}</span>
                {f.id !== "system" && <span>{counts[f.id] ?? 0}</span>}
              </button>
            ),
          )}
        </div>

        <div className="av-agent-deliv-body">
          {facet === "system" && systemSlot ? (
            systemSlot
          ) : visibleItems.length === 0 ? (
            <div className="av-agent-deliv-empty">
              <div>
                <strong>{L.emptyTitle}</strong>
                <p style={{ margin: "0.35rem 0 0", fontSize: "0.75rem" }}>{L.emptyHint}</p>
              </div>
            </div>
          ) : (
            <div className="av-agent-deliv-grid">
              {visibleItems.map((item) => (
                <DeliverableCard
                  key={item.id}
                  item={item}
                  selected={selectedIds.includes(item.id)}
                  selectMode={selectMode}
                  labels={L}
                  onToggleSelect={toggleSelect}
                  onPreview={onPreview}
                  onJumpToTurn={onJumpToTurn}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentThreadOutputsPopover (In-Thread Deliverable Locator)               */
/* -------------------------------------------------------------------------- */

export interface AgentThreadOutputsPopoverProps {
  items: readonly AgentDeliverableItem[];
  onPreview?: (item: AgentDeliverableItem) => void;
  onJumpToTurn?: (item: AgentDeliverableItem) => void;
  onOpenLibrary?: () => void;
  labels?: Partial<AgentDeliverableLabels>;
}

export function AgentThreadOutputsPopover({
  items,
  onPreview,
  onJumpToTurn,
  onOpenLibrary,
  labels: labelOverrides,
}: AgentThreadOutputsPopoverProps) {
  const L = { ...DEFAULT_DELIVERABLE_LABELS, ...labelOverrides };
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      [item.title, item.kind, item.path, item.agentId, item.issueKey]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [items, query]);

  return (
    <div className="av-agent-deliv-popover-wrap">
      <button
        type="button"
        className="av-agent-header-pill"
        data-testid="btn-thread-outputs-pill"
        data-bound={items.length > 0}
        aria-expanded={open}
        title={`${L.outputsPopoverTitle} (${items.length})`}
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2 3 7l9 5 9-5-9-5Z" />
          <path d="m3 12 9 5 9-5M3 17l9 5 9-5" />
        </svg>
        <span>{L.outputsPillLabel}</span>
        <span className="av-agent-deliv-count">{items.length}</span>
      </button>

      {open && (
        <div className="av-agent-deliv-popover" role="dialog" aria-label={L.outputsPopoverTitle}>
          <div className="av-agent-deliv-popover-head">
            <span>{L.outputsPopoverTitle}</span>
            {onOpenLibrary && (
              <button
                type="button"
                className="av-agent-deliv-btn"
                style={{ height: "1.5rem", fontSize: "0.68rem" }}
                onClick={() => {
                  setOpen(false);
                  onOpenLibrary();
                }}
              >
                {L.openLibraryAction}
              </button>
            )}
          </div>

          <input
            type="search"
            className="av-agent-deliv-search"
            style={{ paddingInlineStart: "0.6rem" }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={L.searchPlaceholder}
          />

          <div className="av-agent-deliv-popover-list">
            {filtered.length === 0 ? (
              <div style={{ padding: "1rem 0.5rem", textAlign: "center", color: "var(--av-agent-muted, #9a9aa4)", fontSize: "0.74rem" }}>
                {L.noOutputsHint}
              </div>
            ) : (
              filtered.map((item) => (
                <div key={item.id} className="av-agent-deliv-popover-row" data-output-id={item.id}>
                  <span className="av-agent-deliv-popover-glyph" aria-hidden="true">
                    <KindGlyph kind={item.kind} size={14} />
                  </span>
                  <div className="av-agent-deliv-popover-main">
                    <div className="av-agent-deliv-popover-title" title={item.title}>
                      {item.title}
                    </div>
                    <div className="av-agent-deliv-popover-sub">
                      {item.durationMs ? formatDuration(item.durationMs) : item.kind}
                      {item.agentId ? ` · ${item.agentId}` : ""}
                    </div>
                  </div>
                  {onPreview && (
                    <button
                      type="button"
                      className="av-agent-deliv-btn"
                      data-icon="true"
                      aria-label={L.previewAction}
                      title={L.previewAction}
                      onClick={() => {
                        setOpen(false);
                        onPreview(item);
                      }}
                    >
                      <PreviewIcon />
                      <span className="av-sr-only">{L.previewAction}</span>
                    </button>
                  )}
                  {onJumpToTurn && (
                    <button
                      type="button"
                      className="av-agent-deliv-btn"
                      data-icon="true"
                      aria-label={L.jumpToTurnAction}
                      title={L.jumpToTurnAction}
                      onClick={() => {
                        setOpen(false);
                        onJumpToTurn(item);
                      }}
                    >
                      <LocateIcon />
                      <span className="av-sr-only">{L.jumpToTurnAction}</span>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentThreadIssuePill (Compact Header Issue Binding Control)             */
/* -------------------------------------------------------------------------- */

export interface AgentBoundIssueSummary {
  id: string;
  key: string;
  title: string;
  status?: string;
  sessionsCount?: number;
  prsCount?: number;
  artifactsCount?: number;
}

export interface AgentThreadIssuePillProps {
  boundIssue?: AgentBoundIssueSummary | null;
  recentIssues?: readonly AgentBoundIssueSummary[];
  busy?: boolean;
  onCreateIssue?: () => void | Promise<void>;
  onBindIssue?: (issue: AgentBoundIssueSummary) => void | Promise<void>;
  onOpenTracker?: () => void;
  labels?: Partial<AgentDeliverableLabels>;
}

export function AgentThreadIssuePill({
  boundIssue = null,
  recentIssues = [],
  busy = false,
  onCreateIssue,
  onBindIssue,
  onOpenTracker,
  labels: labelOverrides,
}: AgentThreadIssuePillProps) {
  const L = { ...DEFAULT_DELIVERABLE_LABELS, ...labelOverrides };
  const [open, setOpen] = useState(false);

  return (
    <div className="av-agent-issue-pill-wrap">
      <button
        type="button"
        className="av-agent-header-pill"
        data-testid="btn-thread-issue-pill"
        data-bound={Boolean(boundIssue)}
        aria-expanded={open}
        title={boundIssue ? `${boundIssue.key} · ${boundIssue.title}` : L.issuePopoverTitle}
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
        </svg>
        <span>{boundIssue ? boundIssue.key : L.issuePillEmpty}</span>
      </button>

      {open && (
        <div
          className="av-agent-deliv-popover"
          data-testid="thread-issue-popover"
          role="dialog"
          aria-label={L.issuePopoverTitle}
        >
          <div className="av-agent-deliv-popover-head">
            <span>{L.issuePopoverTitle}</span>
            {onOpenTracker && (
              <button
                type="button"
                className="av-agent-deliv-btn"
                style={{ height: "1.5rem", fontSize: "0.68rem" }}
                onClick={() => {
                  setOpen(false);
                  onOpenTracker();
                }}
              >
                {L.openBoardAction}
              </button>
            )}
          </div>

          {boundIssue ? (
            <div className="av-agent-deliv-popover-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
                <strong style={{ fontFamily: "var(--av-agent-font-mono, monospace)", fontSize: "0.75rem", color: "var(--av-agent-link, #7cb4ff)" }}>
                  {boundIssue.key}
                </strong>
                {boundIssue.status && (
                  <span className="av-agent-deliv-count">{boundIssue.status}</span>
                )}
              </div>
              <div style={{ fontSize: "0.76rem", fontWeight: 500 }}>{boundIssue.title}</div>
              <div className="av-agent-deliv-meta">
                <span>{L.sessionsCountLabel} {boundIssue.sessionsCount ?? 0}</span>
                <span>· {L.prsCountLabel} {boundIssue.prsCount ?? 0}</span>
                <span>· {L.artifactsCountLabel} {boundIssue.artifactsCount ?? 0}</span>
              </div>
            </div>
          ) : (
            onCreateIssue && (
              <button
                type="button"
                data-testid="btn-convert-thread-to-issue"
                className="av-agent-deliv-btn"
                data-primary="true"
                disabled={busy}
                onClick={async () => {
                  await onCreateIssue();
                  setOpen(false);
                }}
              >
                + {L.convertToIssueAction}
              </button>
            )
          )}

          {recentIssues.length > 0 && onBindIssue && (
            <div className="av-agent-deliv-popover-list">
              <div className="av-agent-deliv-group-label" style={{ paddingInline: "0.15rem" }}>
                {L.bindExistingHeading}
              </div>
              {recentIssues.slice(0, 8).map((iss) => {
                const active = boundIssue?.id === iss.id;
                return (
                  <button
                    key={iss.id}
                    type="button"
                    className="av-agent-deliv-nav-btn"
                    data-active={active}
                    disabled={busy}
                    onClick={async () => {
                      await onBindIssue(iss);
                      setOpen(false);
                    }}
                  >
                    <span className="av-agent-deliv-nav-label">
                      <span style={{ fontFamily: "var(--av-agent-font-mono, monospace)", flex: "none" }}>
                        {iss.key}
                      </span>
                      <span>{iss.title}</span>
                    </span>
                    {active && <span aria-hidden="true">✓</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
