"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { AgentCollapsibleSection } from "./collapsible.js";

/* -------------------------------------------------------------------------- */
/* Public Data Contracts (Host-Agnostic, Zero Transport / Store Coupling)     */
/* -------------------------------------------------------------------------- */

export type WorkItemKind =
  | "epic"
  | "story"
  | "task"
  | "bug"
  | "subtask"
  | "dcc_task"
  | "review_note"
  | "issue"
  | (string & {});

export type WorkItemStatus =
  | "todo"
  | "in_progress"
  | "in_review"
  | "blocked"
  | "done"
  | "cancelled"
  | (string & {});

export type WorkItemPriority =
  | "urgent"
  | "high"
  | "medium"
  | "low"
  | "none"
  | (string & {});

export type WorkTrackerTab = "list" | "prs" | "projects" | "board" | "needs_you";

export interface WorkItemExternalBinding {
  trackerId: string;
  driver: string;
  externalId: string;
  externalKey?: string | null;
  url?: string | null;
  syncDirection?: string;
  syncState?: string;
  remoteStatus?: string | null;
  lastSyncedAt?: string | null;
}

export interface WorkItemSessionBinding {
  sessionId: string;
  parentSessionId?: string | null;
  agentId: string;
  label?: string | null;
  role?: string | null;
  relation?: string;
  state?: string;
}

export interface WorkItemPrLink {
  id: string;
  repo: string;
  number: number;
  title: string;
  url: string;
  branch?: string | null;
  status: string;
  ciStatus: string;
  linkedAt?: string;
}

export interface WorkItemPrRow extends WorkItemPrLink {
  issueId: string;
  issueKey: string;
  issueTitle: string;
  issueStatus?: WorkItemStatus;
  project?: string | null;
}

export interface WorkItemArtifactLink {
  outputId: string;
  kind: string;
  title: string;
  path: string;
  previewUrl?: string | null;
  sessionId?: string | null;
  messageId?: string | null;
}

export interface WorkItemComment {
  id: string;
  author: string;
  body: string;
  createdAt?: string;
}

export interface WorkItem {
  id: string;
  key: string;
  title: string;
  description?: string;
  kind?: WorkItemKind;
  rawType?: string | null;
  parentId?: string | null;
  parentKey?: string | null;
  subtaskCount?: number;
  status: WorkItemStatus;
  priority?: WorkItemPriority;
  assignee?: string | null;
  project?: string | null;
  dccApp?: string | null;
  labels?: readonly string[];
  externalBindings?: readonly WorkItemExternalBinding[];
  boundSessions?: readonly WorkItemSessionBinding[];
  linkedPrs?: readonly WorkItemPrLink[];
  linkedArtifacts?: readonly WorkItemArtifactLink[];
  comments?: readonly WorkItemComment[];
  updatedAt?: string;
}

export interface WorkTrackerSource {
  id: string;
  name: string;
  driver: string;
  enabled: boolean;
  defaultProject?: string | null;
  healthStatus?: "online" | "degraded" | "offline" | "unknown" | string;
}

export interface WorkProjectSummary {
  id: string;
  name: string;
  count: number;
  openCount?: number;
  doneCount?: number;
}

export interface WorkExternalItem {
  trackerId: string;
  driver?: string;
  externalId: string;
  title: string;
  rawStatus?: string;
  project?: string | null;
}

export interface WorkNeedsYouItem {
  id: string;
  kind: "approval" | "tracker_attention" | "run_failed" | string;
  title: string;
  summary?: string;
  priority?: string;
  sessionId?: string | null;
  trackerId?: string;
  externalId?: string;
  createdAt?: string;
}

export interface WorkSyncPreview {
  issueId: string;
  externalId: string;
  targetStatus: string;
  summary?: string;
}

export interface WorkItemPendingApproval {
  id: string;
  status: string;
  summary: string;
  sessionId?: string | null;
}

export interface CreateWorkItemDraft {
  title: string;
  description?: string;
  kind?: WorkItemKind;
  parentId?: string;
  status?: WorkItemStatus;
  priority?: WorkItemPriority;
  project?: string;
  dccApp?: string;
  prUrl?: string;
}

export interface LinkPrDraft {
  repo: string;
  number: number;
  title: string;
  url: string;
  branch?: string;
}

export interface WorkTrackerLabels {
  workspaceTitle: string;
  allProjects: string;
  openMetric: string;
  inProgressMetric: string;
  externalPendingMetric: string;
  refresh: string;
  sourcesAction: string;
  newItem: string;
  tabList: string;
  tabPrs: string;
  tabProjects: string;
  tabBoard: string;
  tabNeedsYou: string;
  filters: string;
  clearFilters: string;
  searchPlaceholder: string;
  statusTodo: string;
  statusInProgress: string;
  statusInReview: string;
  statusBlocked: string;
  statusDone: string;
  statusCancelled: string;
  emptyListTitle: string;
  emptyListHint: string;
  emptyPrsTitle: string;
  emptyPrsHint: string;
  emptyNeedsYouTitle: string;
  emptyNeedsYouHint: string;
  projectsHeading: string;
  projectsHint: string;
  bridgesHeading: string;
  externalHeading: string;
  importAction: string;
  importing: string;
  dispatchAction: string;
  approveAndExecute: string;
  reject: string;
  prIdCol: string;
  prTitleCol: string;
  prIssueCol: string;
  prStatusCol: string;
  prCiCol: string;
  prUpdatedCol: string;
  drawerStatus: string;
  drawerKind: string;
  drawerPriority: string;
  drawerAssignee: string;
  drawerTags: string;
  subtasksHeading: string;
  addSubtask: string;
  subtaskPlaceholder: string;
  createAction: string;
  cancelAction: string;
  sessionsHeading: string;
  dispatchSubagent: string;
  prsHeading: string;
  linkPr: string;
  artifactsHeading: string;
  locateConversation: string;
  externalSyncHeading: string;
  syncStatusPlaceholder: string;
  previewDryRun: string;
  executeSync: string;
  commentsHeading: string;
  commentPlaceholder: string;
  sendComment: string;
  syncCommentToExternal: string;
  newModalTitle: string;
  titlePlaceholder: string;
  descriptionPlaceholder: string;
  projectPlaceholder: string;
  dccAppPlaceholder: string;
  prUrlPlaceholder: string;
}

export const DEFAULT_WORK_TRACKER_LABELS: WorkTrackerLabels = {
  workspaceTitle: "Tasks",
  allProjects: "All projects",
  openMetric: "open",
  inProgressMetric: "in progress",
  externalPendingMetric: "external to import",
  refresh: "Refresh",
  sourcesAction: "Sources",
  newItem: "New",
  tabList: "Issues",
  tabPrs: "PRs",
  tabProjects: "Projects",
  tabBoard: "Board",
  tabNeedsYou: "Needs You",
  filters: "Filters",
  clearFilters: "Clear",
  searchPlaceholder: "is:open type:task or search...",
  statusTodo: "Todo",
  statusInProgress: "In Progress",
  statusInReview: "In Review",
  statusBlocked: "Blocked",
  statusDone: "Done",
  statusCancelled: "Cancelled",
  emptyListTitle: "No matching issues",
  emptyListHint: "Adjust your query or create a new work item.",
  emptyPrsTitle: "No linked pull requests",
  emptyPrsHint: "Attach a PR from any issue inspector to track review and CI checks here.",
  emptyNeedsYouTitle: "All caught up",
  emptyNeedsYouHint: "Pending approvals and blocked agent runs will surface here.",
  projectsHeading: "Projects",
  projectsHint: "Select a project card to filter issues and PRs.",
  bridgesHeading: "Connected Bridges",
  externalHeading: "Unimported External Items",
  importAction: "Import as Issue",
  importing: "Importing...",
  dispatchAction: "Dispatch",
  approveAndExecute: "Approve & Execute",
  reject: "Reject",
  prIdCol: "ID",
  prTitleCol: "Title / Repo & Branch",
  prIssueCol: "Issue",
  prStatusCol: "Status",
  prCiCol: "CI",
  prUpdatedCol: "Updated",
  drawerStatus: "Status",
  drawerKind: "Type",
  drawerPriority: "Priority",
  drawerAssignee: "Assignee",
  drawerTags: "Tags / App",
  subtasksHeading: "Sub-tasks",
  addSubtask: "Add sub-task",
  subtaskPlaceholder: "Sub-task title, press Enter...",
  createAction: "Create",
  cancelAction: "Cancel",
  sessionsHeading: "Bound Sessions",
  dispatchSubagent: "Dispatch Subagent",
  prsHeading: "Linked Pull Requests",
  linkPr: "Link PR",
  artifactsHeading: "Linked Deliverables",
  locateConversation: "Locate turn",
  externalSyncHeading: "External Bidirectional Sync",
  syncStatusPlaceholder: "Target remote status (e.g. In Review)",
  previewDryRun: "Preview dry_run",
  executeSync: "Request External Write",
  commentsHeading: "Comments",
  commentPlaceholder: "Add review notes or progress update...",
  sendComment: "Send",
  syncCommentToExternal: "Mirror comment to external tracker",
  newModalTitle: "Create Work Item",
  titlePlaceholder: "Issue or task summary",
  descriptionPlaceholder: "Acceptance criteria, assets, or context...",
  projectPlaceholder: "Project key (e.g. HERO_FILM)",
  dccAppPlaceholder: "DCC app (e.g. maya, blender)",
  prUrlPlaceholder: "Optional PR URL",
};

/* -------------------------------------------------------------------------- */
/* Safe URL & Structured Query Engine                                         */
/* -------------------------------------------------------------------------- */

export function isSafeWorkUrl(raw?: string | null): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export interface ParsedWorkQuery {
  isState?: "open" | "closed" | "done" | "blocked" | "review";
  kind?: string;
  priority?: string;
  project?: string;
  source?: string;
  dccApp?: string;
  hasPr?: boolean;
  freeText: string;
}

export function parseWorkStructuredQuery(raw: string): ParsedWorkQuery {
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  const free: string[] = [];
  const parsed: ParsedWorkQuery = { freeText: "" };
  for (const tok of tokens) {
    const idx = tok.indexOf(":");
    if (idx > 0 && idx < tok.length - 1) {
      const k = tok.slice(0, idx).toLowerCase();
      const v = tok.slice(idx + 1).toLowerCase();
      if (k === "is" && (v === "open" || v === "closed" || v === "done" || v === "blocked" || v === "review")) {
        parsed.isState = v;
        continue;
      }
      if (k === "type" || k === "kind") {
        parsed.kind = v;
        continue;
      }
      if (k === "priority" || k === "p") {
        parsed.priority = v;
        continue;
      }
      if (k === "project") {
        parsed.project = v;
        continue;
      }
      if (k === "source" || k === "tracker") {
        parsed.source = v;
        continue;
      }
      if (k === "dcc" || k === "app") {
        parsed.dccApp = v;
        continue;
      }
      if (k === "has" && v === "pr") {
        parsed.hasPr = true;
        continue;
      }
    }
    free.push(tok.toLowerCase());
  }
  parsed.freeText = free.join(" ");
  return parsed;
}

export function filterWorkItems(
  items: readonly WorkItem[],
  opts: {
    query?: string;
    project?: string;
    kind?: string;
    priority?: string;
    sourceId?: string;
  } = {},
): WorkItem[] {
  const q = parseWorkStructuredQuery(opts.query ?? "");
  const projFilter = (opts.project && opts.project !== "all" ? opts.project : q.project)?.toLowerCase();
  const kindFilter = (opts.kind && opts.kind !== "all" ? opts.kind : q.kind)?.toLowerCase();
  const prioFilter = (opts.priority && opts.priority !== "all" ? opts.priority : q.priority)?.toLowerCase();
  const sourceFilter = (opts.sourceId && opts.sourceId !== "all" ? opts.sourceId : q.source)?.toLowerCase();

  return items.filter((item) => {
    const st = String(item.status || "todo").toLowerCase();
    const isClosed = st === "done" || st === "cancelled";
    if (q.isState === "open" && isClosed) return false;
    if (q.isState === "closed" && !isClosed) return false;
    if (q.isState === "done" && st !== "done") return false;
    if (q.isState === "blocked" && st !== "blocked") return false;
    if (q.isState === "review" && st !== "in_review") return false;

    if (projFilter && String(item.project || "").toLowerCase() !== projFilter) return false;
    if (kindFilter) {
      const k = String(item.kind || "task").toLowerCase();
      const raw = String(item.rawType || "").toLowerCase();
      if (k !== kindFilter && raw !== kindFilter) return false;
    }
    if (prioFilter && String(item.priority || "medium").toLowerCase() !== prioFilter) return false;
    if (sourceFilter) {
      const hasTracker = (item.externalBindings ?? []).some(
        (b) => b.trackerId.toLowerCase() === sourceFilter || b.driver.toLowerCase() === sourceFilter,
      );
      if (sourceFilter === "local") {
        if ((item.externalBindings ?? []).length > 0) return false;
      } else if (!hasTracker) {
        return false;
      }
    }
    if (q.dccApp && String(item.dccApp || "").toLowerCase() !== q.dccApp) return false;
    if (q.hasPr && !(item.linkedPrs && item.linkedPrs.length > 0)) return false;

    if (q.freeText) {
      const hay = [
        item.key,
        item.title,
        item.description,
        item.assignee,
        item.project,
        item.dccApp,
        item.rawType,
        ...(item.labels ?? []),
        ...(item.externalBindings ?? []).map((b) => `${b.driver} ${b.externalKey ?? b.externalId}`),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      for (const word of q.freeText.split(/\s+/)) {
        if (word && !hay.includes(word)) return false;
      }
    }
    return true;
  });
}

/* -------------------------------------------------------------------------- */
/* Crisp Lightweight Monochrome Primitives (Zero lucide-react dependency)     */
/* -------------------------------------------------------------------------- */

const STATUS_ORDER: readonly WorkItemStatus[] = [
  "in_progress",
  "in_review",
  "todo",
  "blocked",
  "done",
  "cancelled",
];

function statusLabel(status: WorkItemStatus, labels: WorkTrackerLabels): string {
  switch (status) {
    case "in_progress":
      return labels.statusInProgress;
    case "in_review":
      return labels.statusInReview;
    case "blocked":
      return labels.statusBlocked;
    case "done":
      return labels.statusDone;
    case "cancelled":
      return labels.statusCancelled;
    default:
      return labels.statusTodo;
  }
}

export function WorkStatusGlyph({ status, size = 14 }: { status: WorkItemStatus; size?: number }) {
  switch (status) {
    case "in_progress":
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ color: "var(--av-agent-running, #3b82f6)", flexShrink: 0 }}>
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.6" />
          <path d="M8 2a6 6 0 0 1 6 6H8V2Z" fill="currentColor" />
        </svg>
      );
    case "in_review":
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ color: "var(--av-agent-warning, #f59e0b)", flexShrink: 0 }}>
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.6" />
          <path d="M8 4.5V8l2.5 1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "blocked":
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ color: "var(--av-agent-error, #ef4444)", flexShrink: 0 }}>
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.6" />
          <path d="M5.5 5.5 10.5 10.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case "done":
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ color: "var(--av-agent-connected, #22c55e)", flexShrink: 0 }}>
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.6" />
          <path d="m5.2 8.2 1.9 1.9 3.7-3.9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ color: "var(--av-agent-muted, #8e8e93)", flexShrink: 0 }}>
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2.5 2" />
        </svg>
      );
  }
}

export function WorkPriorityBars({ priority = "medium" }: { priority?: WorkItemPriority }) {
  const level =
    priority === "urgent" ? 4 : priority === "high" ? 3 : priority === "medium" ? 2 : priority === "low" ? 1 : 0;
  const activeColor =
    level >= 4
      ? "var(--av-agent-error, #ef4444)"
      : level === 3
        ? "var(--av-agent-warning, #f59e0b)"
        : "var(--av-agent-text, #ececef)";
  const mutedColor = "var(--av-agent-border-strong, rgb(255 255 255 / 20%))";
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-label={`Priority ${priority}`} style={{ flexShrink: 0 }}>
      <rect x="2" y="8" width="2.2" height="4" rx="0.6" fill={level >= 1 ? activeColor : mutedColor} />
      <rect x="5.9" y="5.5" width="2.2" height="6.5" rx="0.6" fill={level >= 2 ? activeColor : mutedColor} />
      <rect x="9.8" y="2.5" width="2.2" height="9.5" rx="0.6" fill={level >= 3 ? activeColor : mutedColor} />
    </svg>
  );
}

export function WorkKindBadge({
  kind = "task",
  rawType,
}: {
  kind?: WorkItemKind;
  rawType?: string | null;
}) {
  const tone =
    kind === "bug"
      ? "danger"
      : kind === "epic" || kind === "dcc_task"
        ? "info"
        : kind === "story"
          ? "success"
          : undefined;
  const display =
    rawType?.trim() ||
    (kind === "epic"
      ? "Epic"
      : kind === "story"
        ? "Story"
        : kind === "bug"
          ? "Bug"
          : kind === "subtask"
            ? "Sub-task"
            : kind === "dcc_task"
              ? "DCC Task"
              : kind === "review_note"
                ? "Review"
                : "Task");
  return (
    <span className="av-agent-wt-pill" data-tone={tone}>
      {display}
    </span>
  );
}

function formatShortTime(iso?: string | null): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (diffMin < 2) return "now";
  if (diffMin < 60) return `${diffMin}m`;
  const h = Math.round(diffMin / 60);
  if (h < 24) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}

/* -------------------------------------------------------------------------- */
/* WorkItemDetailDrawer (Flat Hairline Linear-Style Inspector)                */
/* -------------------------------------------------------------------------- */

export interface WorkItemDetailDrawerProps {
  item: WorkItem;
  subtasks?: readonly WorkItem[];
  pendingApprovals?: readonly WorkItemPendingApproval[];
  syncPreview?: WorkSyncPreview | null;
  busyKey?: string | null;
  labels?: Partial<WorkTrackerLabels>;
  onClose: () => void;
  onSelectItem?: (id: string) => void;
  onUpdateItem?: (
    item: WorkItem,
    patch: Partial<Pick<WorkItem, "status" | "kind" | "priority" | "assignee">>,
  ) => void | Promise<void>;
  onCreateSubtask?: (parent: WorkItem, title: string) => void | Promise<void>;
  onOpenSession?: (session: WorkItemSessionBinding) => void;
  onDispatchSubagent?: (item: WorkItem) => void;
  onLinkPr?: (item: WorkItem, draft: LinkPrDraft) => void | Promise<void>;
  onUnlinkPr?: (item: WorkItem, prId: string) => void | Promise<void>;
  onLocateArtifact?: (artifact: WorkItemArtifactLink) => void;
  onPreviewSync?: (item: WorkItem, targetStatus: string) => void | Promise<void>;
  onExecuteSync?: (item: WorkItem, targetStatus: string) => void | Promise<void>;
  onClearSyncPreview?: () => void;
  onResolveApproval?: (approvalId: string, approve: boolean) => void | Promise<void>;
  onAddComment?: (item: WorkItem, body: string, syncExternal: boolean) => void | Promise<void>;
  onOpenUrl?: (url: string) => void;
  extraSlot?: ReactNode;
}

export function WorkItemDetailDrawer({
  item,
  subtasks = [],
  pendingApprovals = [],
  syncPreview,
  busyKey,
  labels: labelOverrides,
  onClose,
  onSelectItem,
  onUpdateItem,
  onCreateSubtask,
  onOpenSession,
  onDispatchSubagent,
  onLinkPr,
  onUnlinkPr,
  onLocateArtifact,
  onPreviewSync,
  onExecuteSync,
  onClearSyncPreview,
  onResolveApproval,
  onAddComment,
  onOpenUrl,
  extraSlot,
}: WorkItemDetailDrawerProps) {
  const L = { ...DEFAULT_WORK_TRACKER_LABELS, ...labelOverrides };
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [subtasksOpen, setSubtasksOpen] = useState(subtasks.length > 0);
  const [assigneeDraft, setAssigneeDraft] = useState(item.assignee ?? "");
  const [editingAssignee, setEditingAssignee] = useState(false);
  const [linkingPr, setLinkingPr] = useState(false);
  const [prsOpen, setPrsOpen] = useState((item.linkedPrs?.length ?? 0) > 0);
  const [prRepo, setPrRepo] = useState("dcc-mcp/cuemesh");
  const [prNumber, setPrNumber] = useState("107");
  const [prTitle, setPrTitle] = useState("");
  const [prUrl, setPrUrl] = useState("");
  const [syncTargetStatus, setSyncTargetStatus] = useState("review");
  const [commentBody, setCommentBody] = useState("");
  const [mirrorComment, setMirrorComment] = useState(false);

  useEffect(() => {
    setAssigneeDraft(item.assignee ?? "");
    setEditingAssignee(false);
    setAddingSubtask(false);
    setSubtaskTitle("");
    setSubtasksOpen(subtasks.length > 0);
    setPrsOpen((item.linkedPrs?.length ?? 0) > 0);
  }, [item.id, item.assignee, subtasks.length, item.linkedPrs?.length]);

  const doneSubtasks = subtasks.filter((s) => s.status === "done" || s.status === "cancelled").length;
  const subtaskPct = subtasks.length > 0 ? Math.round((doneSubtasks / subtasks.length) * 100) : 0;

  const handleSubtaskSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = subtaskTitle.trim();
    if (!clean || !onCreateSubtask) return;
    await onCreateSubtask(item, clean);
    setSubtaskTitle("");
    setAddingSubtask(false);
  };

  const handleLinkPrSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onLinkPr || !prTitle.trim()) return;
    const num = Number.parseInt(prNumber, 10) || 1;
    const fallbackUrl = `https://github.com/${prRepo.trim() || "org/repo"}/pull/${num}`;
    await onLinkPr(item, {
      repo: prRepo.trim() || "org/repo",
      number: num,
      title: prTitle.trim(),
      url: isSafeWorkUrl(prUrl.trim()) ? prUrl.trim() : fallbackUrl,
    });
    setPrTitle("");
    setPrUrl("");
    setLinkingPr(false);
  };

  return (
    <aside className="av-agent-wt-drawer" data-testid="issue-detail-drawer" aria-label={item.key}>
      <header className="av-agent-wt-drawer-head">
        <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", minWidth: 0 }}>
          {item.parentId && item.parentKey && onSelectItem && (
            <button
              type="button"
              className="av-agent-wt-btn"
              data-ghost="true"
              onClick={() => onSelectItem(item.parentId!)}
              style={{ height: "1.5rem", padding: "0 0.35rem", fontSize: "0.7rem" }}
            >
              {item.parentKey} /
            </button>
          )}
          <WorkStatusGlyph status={item.status} size={14} />
          <span className="av-agent-wt-mono" style={{ fontWeight: 600, fontSize: "0.78rem" }}>
            {item.key}
          </span>
          <WorkKindBadge kind={item.kind} rawType={item.rawType} />
        </div>
        <button
          type="button"
          className="av-agent-wt-btn"
          data-ghost="true"
          data-icon="true"
          aria-label="Close inspector"
          title="Close inspector"
          onClick={onClose}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </header>

      <div className="av-agent-wt-drawer-body">
        {/* 1. Title, Description & Properties */}
        <section className="av-agent-wt-drawer-sec">
          <h2 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 600, lineHeight: 1.35 }}>
            {item.title}
          </h2>
          {item.description && (
            <p style={{ margin: 0, fontSize: "0.77rem", color: "var(--av-agent-muted, #9a9aa4)", lineHeight: 1.55 }}>
              {item.description}
            </p>
          )}

          <dl className="av-agent-wt-props">
            <dt>{L.drawerStatus}</dt>
            <dd>
              <select
                className="av-agent-wt-select"
                aria-label={L.drawerStatus}
                value={item.status}
                onChange={(e) => void onUpdateItem?.(item, { status: e.target.value })}
              >
                {STATUS_ORDER.map((st) => (
                  <option key={st} value={st}>
                    {statusLabel(st, L)}
                  </option>
                ))}
              </select>
            </dd>

            <dt>{L.drawerKind}</dt>
            <dd>
              <select
                className="av-agent-wt-select"
                aria-label={L.drawerKind}
                value={item.kind ?? "task"}
                onChange={(e) => void onUpdateItem?.(item, { kind: e.target.value })}
              >
                <option value="epic">Epic</option>
                <option value="story">Story</option>
                <option value="task">Task</option>
                <option value="bug">Bug</option>
                <option value="subtask">Sub-task</option>
                <option value="dcc_task">DCC Task</option>
                <option value="review_note">Review Note</option>
              </select>
            </dd>

            <dt>{L.drawerPriority}</dt>
            <dd>
              <select
                className="av-agent-wt-select"
                aria-label={L.drawerPriority}
                value={item.priority ?? "medium"}
                onChange={(e) => void onUpdateItem?.(item, { priority: e.target.value })}
              >
                <option value="urgent">Urgent · P0</option>
                <option value="high">High · P1</option>
                <option value="medium">Medium · P2</option>
                <option value="low">Low · P3</option>
              </select>
            </dd>

            <dt>{L.drawerAssignee}</dt>
            <dd>
              {editingAssignee ? (
                <form
                  style={{ display: "flex", gap: "0.35rem" }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void onUpdateItem?.(item, { assignee: assigneeDraft.trim() || null });
                    setEditingAssignee(false);
                  }}
                >
                  <input
                    className="av-agent-wt-input"
                    value={assigneeDraft}
                    onChange={(e) => setAssigneeDraft(e.target.value)}
                    placeholder="username"
                  />
                  <button type="submit" className="av-agent-wt-btn">
                    OK
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  className="av-agent-wt-btn"
                  data-ghost="true"
                  style={{ paddingInline: "0.35rem", height: "1.65rem" }}
                  onClick={() => setEditingAssignee(true)}
                >
                  {item.assignee ? `@${item.assignee}` : "Unassigned"}
                </button>
              )}
            </dd>

            {(item.dccApp || (item.labels && item.labels.length > 0)) && (
              <>
                <dt>{L.drawerTags}</dt>
                <dd style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                  {item.dccApp && (
                    <span className="av-agent-wt-pill av-agent-wt-mono" data-tone="info">
                      {item.dccApp.toUpperCase()}
                    </span>
                  )}
                  {(item.labels ?? []).map((lbl) => (
                    <span key={lbl} className="av-agent-wt-pill">
                      {lbl}
                    </span>
                  ))}
                </dd>
              </>
            )}
          </dl>
        </section>

        {/* 2. Sub-tasks Hierarchy (Collapsible) */}
        <section className="av-agent-wt-drawer-sec">
          <AgentCollapsibleSection
            compact
            testId="drawer-sec-subtasks"
            title={L.subtasksHeading}
            count={subtasks.length > 0 ? `${doneSubtasks}/${subtasks.length}` : 0}
            open={subtasksOpen || addingSubtask}
            onOpenChange={(next) => {
              setSubtasksOpen(next);
              if (!next) setAddingSubtask(false);
            }}
            icon={
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
              </svg>
            }
            actions={
              onCreateSubtask ? (
                <button
                  type="button"
                  className="av-agent-wt-btn"
                  data-ghost="true"
                  data-testid="btn-add-subtask"
                  style={{ height: "1.6rem", fontSize: "0.71rem" }}
                  onClick={() => {
                    setAddingSubtask((v) => {
                      const next = !v;
                      if (next) setSubtasksOpen(true);
                      return next;
                    });
                  }}
                >
                  + {L.addSubtask}
                </button>
              ) : undefined
            }
          >
            {subtasks.length > 0 && (
              <div className="av-agent-wt-progress-track">
                <div className="av-agent-wt-progress-fill" style={{ width: `${subtaskPct}%` }} />
              </div>
            )}

            {addingSubtask && (
              <form onSubmit={(e) => void handleSubtaskSubmit(e)} style={{ display: "flex", gap: "0.4rem" }}>
                <input
                  className="av-agent-wt-input"
                  autoFocus
                  value={subtaskTitle}
                  onChange={(e) => setSubtaskTitle(e.target.value)}
                  placeholder={L.subtaskPlaceholder}
                />
                <button
                  type="submit"
                  className="av-agent-wt-btn"
                  disabled={busyKey === `subtask:${item.id}`}
                >
                  {L.createAction}
                </button>
              </form>
            )}

            {subtasks.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.2rem" }}>
                {subtasks.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => onSelectItem?.(sub.id)}
                    className="av-agent-wt-btn"
                    data-ghost="true"
                    style={{
                      justifyContent: "space-between",
                      width: "100%",
                      height: "auto",
                      padding: "0.4rem 0.5rem",
                      color: "var(--av-agent-text, #f0f0f2)",
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", minWidth: 0 }}>
                      <WorkStatusGlyph status={sub.status} size={13} />
                      <span className="av-agent-wt-mono" style={{ fontSize: "0.7rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                        {sub.key}
                      </span>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{sub.title}</span>
                    </span>
                    <WorkKindBadge kind={sub.kind} rawType={sub.rawType} />
                  </button>
                ))}
              </div>
            )}
          </AgentCollapsibleSection>
        </section>

        {/* 3. Bound Agent Sessions (Collapsible) */}
        <section className="av-agent-wt-drawer-sec">
          <AgentCollapsibleSection
            compact
            testId="drawer-sec-sessions"
            title={L.sessionsHeading}
            count={item.boundSessions?.length ?? 0}
            defaultOpen={(item.boundSessions?.length ?? 0) > 0}
            icon={
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="6" cy="6" r="2.5" />
                <circle cx="18" cy="6" r="2.5" />
                <circle cx="12" cy="18" r="2.5" />
                <path d="M8 7.5 11 15.5M16 7.5 13 15.5" />
              </svg>
            }
            actions={
              onDispatchSubagent ? (
                <button
                  type="button"
                  className="av-agent-wt-btn"
                  data-ghost="true"
                  data-testid="btn-open-dispatch-subagent"
                  style={{ height: "1.6rem", fontSize: "0.71rem" }}
                  onClick={() => onDispatchSubagent(item)}
                >
                  + {L.dispatchSubagent}
                </button>
              ) : undefined
            }
          >
            {(item.boundSessions ?? []).map((sess) => (
              <button
                key={sess.sessionId}
                type="button"
                className="av-agent-wt-card"
                style={{ padding: "0.55rem 0.7rem", gap: "0.18rem" }}
                onClick={() => onOpenSession?.(sess)}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
                  <strong style={{ fontSize: "0.77rem" }}>{sess.label || sess.agentId}</strong>
                  {sess.relation && <span className="av-agent-wt-pill">{sess.relation}</span>}
                </div>
                <span className="av-agent-wt-mono" style={{ fontSize: "0.68rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                  {sess.agentId} · {sess.sessionId.slice(0, 14)}
                </span>
              </button>
            ))}
          </AgentCollapsibleSection>
        </section>

        {/* 4. Linked Pull Requests (Collapsible) */}
        <section className="av-agent-wt-drawer-sec">
          <AgentCollapsibleSection
            compact
            testId="drawer-sec-prs"
            title={L.prsHeading}
            count={item.linkedPrs?.length ?? 0}
            open={prsOpen || linkingPr}
            onOpenChange={(next) => {
              setPrsOpen(next);
              if (!next) setLinkingPr(false);
            }}
            icon={
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="18" cy="18" r="3" />
                <circle cx="6" cy="6" r="3" />
                <path d="M13 6h3a2 2 0 0 1 2 2v7M6 9v12" />
              </svg>
            }
            actions={
              onLinkPr ? (
                <button
                  type="button"
                  className="av-agent-wt-btn"
                  data-ghost="true"
                  data-testid="btn-open-link-pr"
                  style={{ height: "1.6rem", fontSize: "0.71rem" }}
                  onClick={() => {
                    setLinkingPr((v) => {
                      const next = !v;
                      if (next) setPrsOpen(true);
                      return next;
                    });
                  }}
                >
                  + {L.linkPr}
                </button>
              ) : undefined
            }
          >
            {linkingPr && (
              <form
                data-testid="link-pr-form"
                onSubmit={(e) => void handleLinkPrSubmit(e)}
                style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}
              >
                <div style={{ display: "grid", gridTemplateColumns: "1fr 5rem", gap: "0.4rem" }}>
                  <input
                    className="av-agent-wt-input"
                    value={prRepo}
                    onChange={(e) => setPrRepo(e.target.value)}
                    placeholder="org/repo"
                  />
                  <input
                    className="av-agent-wt-input av-agent-wt-mono"
                    value={prNumber}
                    onChange={(e) => setPrNumber(e.target.value)}
                    placeholder="#107"
                  />
                </div>
                <input
                  className="av-agent-wt-input"
                  value={prTitle}
                  onChange={(e) => setPrTitle(e.target.value)}
                  placeholder="PR title"
                />
                <input
                  className="av-agent-wt-input"
                  value={prUrl}
                  onChange={(e) => setPrUrl(e.target.value)}
                  placeholder="https://github.com/..."
                />
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.35rem" }}>
                  <button type="button" className="av-agent-wt-btn" onClick={() => setLinkingPr(false)}>
                    {L.cancelAction}
                  </button>
                  <button type="submit" className="av-agent-wt-btn" data-primary="true" data-testid="btn-submit-link-pr">
                    {L.linkPr}
                  </button>
                </div>
              </form>
            )}

            {(item.linkedPrs ?? []).map((pr) => (
              <div
                key={pr.id}
                className="av-agent-wt-card"
                style={{ padding: "0.55rem 0.7rem", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  {isSafeWorkUrl(pr.url) ? (
                    <button
                      type="button"
                      role="link"
                      data-url={pr.url}
                      className="av-agent-wt-pr-title"
                      style={{ display: "block", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                      onClick={() => onOpenUrl?.(pr.url)}
                    >
                      #{pr.number} {pr.title}
                    </button>
                  ) : (
                    <span style={{ fontWeight: 500 }}>
                      #{pr.number} {pr.title}
                    </span>
                  )}
                  <div className="av-agent-wt-pr-meta av-agent-wt-mono">
                    {pr.repo} · {pr.status} · CI {pr.ciStatus}
                  </div>
                </div>
                {onUnlinkPr && (
                  <button
                    type="button"
                    className="av-agent-wt-btn"
                    data-ghost="true"
                    data-icon="true"
                    aria-label={`Unlink PR #${pr.number}`}
                    title={`Unlink PR #${pr.number}`}
                    onClick={() => void onUnlinkPr(item, pr.id)}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true">
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            ))}
          </AgentCollapsibleSection>
        </section>

        {/* 5. Linked Deliverables (Collapsible) */}
        {(item.linkedArtifacts?.length ?? 0) > 0 && (
          <section className="av-agent-wt-drawer-sec">
            <AgentCollapsibleSection
              compact
              testId="drawer-sec-artifacts"
              title={L.artifactsHeading}
              count={item.linkedArtifacts!.length}
              defaultOpen
              icon={
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2 3 7l9 5 9-5-9-5Z" />
                  <path d="m3 12 9 5 9-5M3 17l9 5 9-5" />
                </svg>
              }
            >
              {item.linkedArtifacts!.map((art) => (
                <div
                  key={art.outputId}
                  className="av-agent-wt-card"
                  style={{ padding: "0.55rem 0.7rem", flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {art.title}
                    </div>
                    <div className="av-agent-wt-pr-meta av-agent-wt-mono">{art.kind}</div>
                  </div>
                  {onLocateArtifact && (
                    <button
                      type="button"
                      className="av-agent-wt-btn"
                      data-icon="true"
                      aria-label={L.locateConversation}
                      title={L.locateConversation}
                      onClick={() => onLocateArtifact(art)}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="7" />
                        <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                      </svg>
                      <span className="av-sr-only">{L.locateConversation}</span>
                    </button>
                  )}
                </div>
              ))}
            </AgentCollapsibleSection>
          </section>
        )}

        {/* 6. External Bidirectional Bridge Sync + PolicyGuard Gate (Collapsible) */}
        {(item.externalBindings?.length ?? 0) > 0 && (
          <section className="av-agent-wt-drawer-sec">
            <AgentCollapsibleSection
              compact
              testId="drawer-sec-external-sync"
              title={L.externalSyncHeading}
              count={item.externalBindings!.length}
              defaultOpen
              icon={
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                  <path d="M16 16h5v5" />
                </svg>
              }
            >
              {item.externalBindings!.map((eb) => (
                <div
                  key={`${eb.trackerId}:${eb.externalId}`}
                  className="av-agent-wt-card"
                  style={{ padding: "0.55rem 0.7rem", gap: "0.2rem" }}
                >
                  <div className="av-agent-wt-mono" style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                    {eb.driver.toUpperCase()} · {eb.externalKey || eb.externalId}
                  </div>
                  <div style={{ fontSize: "0.7rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                    Remote: {eb.remoteStatus || "—"} {eb.lastSyncedAt ? `· ${formatShortTime(eb.lastSyncedAt)}` : ""}
                  </div>
                </div>
              ))}

              {onPreviewSync && (
                <div style={{ display: "flex", gap: "0.4rem" }}>
                  <input
                    className="av-agent-wt-input av-agent-wt-mono"
                    value={syncTargetStatus}
                    onChange={(e) => setSyncTargetStatus(e.target.value)}
                    placeholder={L.syncStatusPlaceholder}
                  />
                  <button
                    type="button"
                    className="av-agent-wt-btn"
                    data-testid="btn-preview-sync"
                    disabled={busyKey === `sync_preview:${item.id}`}
                    onClick={() => void onPreviewSync(item, syncTargetStatus)}
                  >
                    {L.previewDryRun}
                  </button>
                </div>
              )}

              {syncPreview && syncPreview.issueId === item.id && (
                <div
                  data-testid="sync-preview-box"
                  className="av-agent-wt-card"
                  style={{ padding: "0.7rem", gap: "0.45rem" }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <strong style={{ fontSize: "0.75rem" }}>
                      {syncPreview.externalId} → {syncPreview.targetStatus}
                    </strong>
                    {onClearSyncPreview && (
                      <button
                        type="button"
                        className="av-agent-wt-btn"
                        data-ghost="true"
                        data-icon="true"
                        aria-label="Dismiss preview"
                        onClick={onClearSyncPreview}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true">
                          <path d="M18 6 6 18M6 6l12 12" />
                        </svg>
                      </button>
                    )}
                  </div>
                  {syncPreview.summary && (
                    <div style={{ fontSize: "0.72rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                      {syncPreview.summary}
                    </div>
                  )}
                  {onExecuteSync && (
                    <button
                      type="button"
                      className="av-agent-wt-btn"
                      data-accent-soft="true"
                      data-testid="btn-execute-sync"
                      disabled={busyKey === `sync_exec:${item.id}`}
                      onClick={() => void onExecuteSync(item, syncPreview.targetStatus)}
                    >
                      {L.executeSync}
                    </button>
                  )}
                </div>
              )}

              {pendingApprovals.map((apr) => (
                <div
                  key={apr.id}
                  className="av-agent-wt-card"
                  style={{
                    padding: "0.6rem 0.7rem",
                    borderColor: "color-mix(in srgb, var(--av-agent-error, #ef4444) 36%, transparent)",
                  }}
                >
                  <div style={{ fontSize: "0.74rem" }}>{apr.summary}</div>
                  {onResolveApproval && (
                    <div style={{ display: "flex", gap: "0.4rem" }}>
                      <button
                        type="button"
                        className="av-agent-wt-btn"
                        data-primary="true"
                        onClick={() => void onResolveApproval(apr.id, true)}
                      >
                        {L.approveAndExecute}
                      </button>
                      <button
                        type="button"
                        className="av-agent-wt-btn"
                        data-danger="true"
                        onClick={() => void onResolveApproval(apr.id, false)}
                      >
                        {L.reject}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </AgentCollapsibleSection>
          </section>
        )}

        {/* 7. Comments (Collapsible) */}
        {onAddComment && (
          <section className="av-agent-wt-drawer-sec">
            <AgentCollapsibleSection
              compact
              testId="drawer-sec-comments"
              title={L.commentsHeading}
              count={item.comments?.length ?? 0}
              defaultOpen={(item.comments?.length ?? 0) > 0}
              icon={
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              }
            >
              {(item.comments ?? []).map((c) => (
                <div key={c.id} className="av-agent-wt-card" style={{ padding: "0.55rem 0.7rem", gap: "0.25rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.69rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                    <span>{c.author}</span>
                    <span>{formatShortTime(c.createdAt)}</span>
                  </div>
                  <div style={{ fontSize: "0.76rem", whiteSpace: "pre-wrap" }}>{c.body}</div>
                </div>
              ))}
              <form
                style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = commentBody.trim();
                  if (!text) return;
                  void onAddComment(item, text, mirrorComment);
                  setCommentBody("");
                }}
              >
                <textarea
                  className="av-agent-wt-textarea"
                  rows={2}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  placeholder={L.commentPlaceholder}
                />
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
                  {(item.externalBindings?.length ?? 0) > 0 ? (
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", fontSize: "0.71rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                      <input
                        type="checkbox"
                        checked={mirrorComment}
                        onChange={(e) => setMirrorComment(e.target.checked)}
                      />
                      <span>{L.syncCommentToExternal}</span>
                    </label>
                  ) : (
                    <span />
                  )}
                  <button type="submit" className="av-agent-wt-btn">
                    {L.sendComment}
                  </button>
                </div>
              </form>
            </AgentCollapsibleSection>
          </section>
        )}

        {extraSlot}
      </div>
    </aside>
  );
}

/* -------------------------------------------------------------------------- */
/* WorkItemsWorkspace (Full-Width Linear + Orca Multi-Surface Workspace)      */
/* -------------------------------------------------------------------------- */

export interface WorkItemsWorkspaceProps {
  items: readonly WorkItem[];
  prs?: readonly WorkItemPrRow[];
  projects?: readonly WorkProjectSummary[];
  sources?: readonly WorkTrackerSource[];
  externalItems?: readonly WorkExternalItem[];
  needsYouItems?: readonly WorkNeedsYouItem[];
  selectedItem?: WorkItem | null;
  selectedSubtasks?: readonly WorkItem[];
  selectedPendingApprovals?: readonly WorkItemPendingApproval[];
  syncPreview?: WorkSyncPreview | null;
  activeTab?: WorkTrackerTab;
  onTabChange?: (tab: WorkTrackerTab) => void;
  query?: string;
  onQueryChange?: (q: string) => void;
  projectFilter?: string;
  onProjectFilterChange?: (project: string) => void;
  loading?: boolean;
  busyKey?: string | null;
  labels?: Partial<WorkTrackerLabels>;
  className?: string;
  onRefresh?: () => void;
  onOpenSources?: () => void;
  onSelectItem?: (id: string | null) => void;
  onCreateItem?: (draft: CreateWorkItemDraft) => void | Promise<void>;
  onUpdateItem?: WorkItemDetailDrawerProps["onUpdateItem"];
  onCreateSubtask?: WorkItemDetailDrawerProps["onCreateSubtask"];
  onOpenSession?: WorkItemDetailDrawerProps["onOpenSession"];
  onDispatchSubagent?: WorkItemDetailDrawerProps["onDispatchSubagent"];
  onLinkPr?: WorkItemDetailDrawerProps["onLinkPr"];
  onUnlinkPr?: WorkItemDetailDrawerProps["onUnlinkPr"];
  onLocateArtifact?: WorkItemDetailDrawerProps["onLocateArtifact"];
  onPreviewSync?: WorkItemDetailDrawerProps["onPreviewSync"];
  onExecuteSync?: WorkItemDetailDrawerProps["onExecuteSync"];
  onClearSyncPreview?: WorkItemDetailDrawerProps["onClearSyncPreview"];
  onResolveApproval?: (approvalId: string, approve: boolean) => void | Promise<void>;
  onAddComment?: WorkItemDetailDrawerProps["onAddComment"];
  onOpenUrl?: (url: string) => void;
  onImportExternal?: (item: WorkExternalItem) => void | Promise<void>;
  onDispatchExternal?: (item: WorkExternalItem) => void | Promise<void>;
}

export function WorkItemsWorkspace({
  items,
  prs = [],
  projects = [],
  sources = [],
  externalItems = [],
  needsYouItems = [],
  selectedItem = null,
  selectedSubtasks = [],
  selectedPendingApprovals = [],
  syncPreview = null,
  activeTab: controlledTab,
  onTabChange,
  query: controlledQuery,
  onQueryChange,
  projectFilter: controlledProject,
  onProjectFilterChange,
  loading = false,
  busyKey = null,
  labels: labelOverrides,
  className,
  onRefresh,
  onOpenSources,
  onSelectItem,
  onCreateItem,
  onUpdateItem,
  onCreateSubtask,
  onOpenSession,
  onDispatchSubagent,
  onLinkPr,
  onUnlinkPr,
  onLocateArtifact,
  onPreviewSync,
  onExecuteSync,
  onClearSyncPreview,
  onResolveApproval,
  onAddComment,
  onOpenUrl,
  onImportExternal,
  onDispatchExternal,
}: WorkItemsWorkspaceProps) {
  const L = { ...DEFAULT_WORK_TRACKER_LABELS, ...labelOverrides };

  const [internalTab, setInternalTab] = useState<WorkTrackerTab>("list");
  const [internalQuery, setInternalQuery] = useState("");
  const [internalProject, setInternalProject] = useState("all");
  const [kindFilter, setKindFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftDesc, setDraftDesc] = useState("");
  const [draftKind, setDraftKind] = useState<WorkItemKind>("task");
  const [draftStatus, setDraftStatus] = useState<WorkItemStatus>("todo");
  const [draftPriority, setDraftPriority] = useState<WorkItemPriority>("medium");
  const [draftProject, setDraftProject] = useState("");
  const [draftDccApp, setDraftDccApp] = useState("");
  const [draftPrUrl, setDraftPrUrl] = useState("");

  const searchRef = useRef<HTMLInputElement>(null);

  const tab = controlledTab ?? internalTab;
  const query = controlledQuery ?? internalQuery;
  const projectFilter = controlledProject ?? internalProject;

  const setTab = (next: WorkTrackerTab) => {
    setInternalTab(next);
    onTabChange?.(next);
    if (next !== "list") onSelectItem?.(null);
  };

  const setQuery = (next: string) => {
    setInternalQuery(next);
    onQueryChange?.(next);
  };

  const setProject = (next: string) => {
    setInternalProject(next);
    onProjectFilterChange?.(next);
  };

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "f") {
        if (searchRef.current) {
          ev.preventDefault();
          searchRef.current.focus();
          searchRef.current.select();
        }
      } else if (ev.key === "Escape") {
        setProjectMenuOpen(false);
        setFilterMenuOpen(false);
        setNewModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredItems = useMemo(
    () =>
      filterWorkItems(items, {
        query,
        project: projectFilter,
        kind: kindFilter,
        priority: priorityFilter,
        sourceId: sourceFilter,
      }),
    [items, query, projectFilter, kindFilter, priorityFilter, sourceFilter],
  );

  const filteredPrs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return prs.filter((pr) => {
      if (projectFilter !== "all" && pr.project && pr.project !== projectFilter) return false;
      if (!q) return true;
      return `${pr.number} ${pr.title} ${pr.repo} ${pr.branch ?? ""} ${pr.issueKey} ${pr.status} ${pr.ciStatus}`
        .toLowerCase()
        .includes(q);
    });
  }, [prs, projectFilter, query]);

  const groupedItems = useMemo(() => {
    const map = new Map<WorkItemStatus, WorkItem[]>();
    for (const st of STATUS_ORDER) map.set(st, []);
    for (const item of filteredItems) {
      const st = STATUS_ORDER.includes(item.status) ? item.status : "todo";
      map.get(st)!.push(item);
    }
    return STATUS_ORDER.map((st) => ({
      status: st,
      label: statusLabel(st, L),
      items: map.get(st)!,
    })).filter((g) => g.items.length > 0);
  }, [filteredItems, L]);

  const computedProjects = useMemo(() => {
    const byName = new Map<string, WorkProjectSummary>();
    for (const p of projects) {
      byName.set(p.name || p.id, { ...p, id: p.id || p.name, name: p.name || p.id });
    }
    for (const item of items) {
      if (!item.project) continue;
      if (!byName.has(item.project)) {
        byName.set(item.project, { id: item.project, name: item.project, count: 0 });
      }
    }
    return Array.from(byName.values()).map((p) => {
      const matched = items.filter((i) => i.project === p.name);
      const total = matched.length > 0 ? matched.length : p.count;
      const done =
        matched.length > 0
          ? matched.filter((i) => i.status === "done" || i.status === "cancelled").length
          : p.doneCount ?? Math.max(0, total - (p.openCount ?? total));
      const open = Math.max(0, total - done);
      return { ...p, count: total, openCount: open, doneCount: done };
    });
  }, [projects, items]);

  const openCount = items.filter((i) => i.status !== "done" && i.status !== "cancelled").length;
  const inProgressCount = items.filter((i) => i.status === "in_progress").length;
  const activeFilterCount =
    (kindFilter !== "all" ? 1 : 0) +
    (priorityFilter !== "all" ? 1 : 0) +
    (sourceFilter !== "all" ? 1 : 0);

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim() || !onCreateItem) return;
    await onCreateItem({
      title: draftTitle.trim(),
      description: draftDesc.trim() || undefined,
      kind: draftKind,
      status: draftStatus,
      priority: draftPriority,
      project: draftProject.trim() || (projectFilter !== "all" ? projectFilter : undefined),
      dccApp: draftDccApp.trim() || undefined,
      prUrl: draftPrUrl.trim() || undefined,
    });
    setDraftTitle("");
    setDraftDesc("");
    setDraftPrUrl("");
    setNewModalOpen(false);
  };

  return (
    <div
      data-testid="work-trackers-view"
      className={["av-agent-wt", className].filter(Boolean).join(" ")}
    >
      <div className="av-agent-wt-main">
        {/* ROW 1 — Minimal Title + Project Scope Selector + Quiet Metrics + Actions */}
        <header className="av-agent-wt-header">
          <div className="av-agent-wt-header-left">
            <h1 className="av-agent-wt-title">{L.workspaceTitle}</h1>
            <div className="av-agent-wt-popover-wrap">
              <button
                type="button"
                className="av-agent-wt-btn"
                data-testid="btn-project-selector"
                onClick={() => setProjectMenuOpen((v) => !v)}
              >
                <span>{projectFilter === "all" ? L.allProjects : projectFilter}</span>
                {computedProjects.length > 0 && (
                  <span className="av-agent-wt-mono" style={{ fontSize: "0.68rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                    {computedProjects.length}
                  </span>
                )}
              </button>
              {projectMenuOpen && (
                <div className="av-agent-wt-popover" data-align="left">
                  <button
                    type="button"
                    className="av-agent-wt-btn"
                    data-ghost="true"
                    style={{ justifyContent: "space-between", width: "100%" }}
                    onClick={() => {
                      setProject("all");
                      setProjectMenuOpen(false);
                    }}
                  >
                    <span>{L.allProjects}</span>
                    <span className="av-agent-wt-mono">{items.length}</span>
                  </button>
                  {computedProjects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="av-agent-wt-btn"
                      data-ghost="true"
                      style={{ justifyContent: "space-between", width: "100%" }}
                      onClick={() => {
                        setProject(p.name);
                        setProjectMenuOpen(false);
                      }}
                    >
                      <span>{p.name}</span>
                      <span className="av-agent-wt-mono">{p.count}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="av-agent-wt-metrics av-agent-wt-mono">
              <span>
                {openCount} {L.openMetric}
              </span>
              <span>·</span>
              <span>
                {inProgressCount} {L.inProgressMetric}
              </span>
              {externalItems.length > 0 && (
                <>
                  <span>·</span>
                  <button
                    type="button"
                    className="av-agent-wt-metric-link"
                    onClick={() => setTab("projects")}
                  >
                    {externalItems.length} {L.externalPendingMetric}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="av-agent-wt-header-right">
            {onRefresh && (
              <button
                type="button"
                className="av-agent-wt-btn"
                data-icon="true"
                data-testid="btn-refresh-work"
                aria-label={L.refresh}
                title={L.refresh}
                disabled={loading}
                onClick={onRefresh}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                  <path d="M21 3v6h-6" />
                </svg>
              </button>
            )}
            {onOpenSources && (
              <button
                type="button"
                className="av-agent-wt-btn"
                title={L.sourcesAction}
                onClick={onOpenSources}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" />
                </svg>
                <span>{L.sourcesAction}</span>
              </button>
            )}
            {onCreateItem && (
              <button
                type="button"
                className="av-agent-wt-btn"
                data-primary="true"
                data-testid="btn-new-issue"
                onClick={() => setNewModalOpen(true)}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                <span>{L.newItem}</span>
              </button>
            )}
          </div>
        </header>

        {/* ROW 2 — Underline Tabs + Filter Popover + Structured Query Input */}
        <div className="av-agent-wt-subbar">
          <nav className="av-agent-wt-tabs" role="tablist" aria-label={L.workspaceTitle}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "list"}
              className="av-agent-wt-tab"
              data-testid="tab-view-list"
              data-active={tab === "list"}
              onClick={() => setTab("list")}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
                <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
              </svg>
              <span>{L.tabList}</span>
              <span className="av-agent-wt-tab-count av-agent-wt-mono">{filteredItems.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "prs"}
              className="av-agent-wt-tab"
              data-testid="tab-view-prs"
              data-active={tab === "prs"}
              onClick={() => setTab("prs")}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="18" cy="18" r="3" />
                <circle cx="6" cy="6" r="3" />
                <path d="M13 6h3a2 2 0 0 1 2 2v7M6 9v12" />
              </svg>
              <span>{L.tabPrs}</span>
              <span className="av-agent-wt-tab-count av-agent-wt-mono">{filteredPrs.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "projects"}
              className="av-agent-wt-tab"
              data-testid="tab-view-projects"
              data-active={tab === "projects"}
              onClick={() => setTab("projects")}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 7V5a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
              </svg>
              <span>{L.tabProjects}</span>
              <span className="av-agent-wt-tab-count av-agent-wt-mono">{sources.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "board"}
              className="av-agent-wt-tab"
              data-testid="tab-view-board"
              data-active={tab === "board"}
              onClick={() => setTab("board")}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="6" height="18" rx="1.5" />
                <rect x="10" y="3" width="6" height="12" rx="1.5" />
                <rect x="17" y="3" width="4" height="15" rx="1.5" />
              </svg>
              <span>{L.tabBoard}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "needs_you"}
              className="av-agent-wt-tab"
              data-testid="tab-needs-you"
              data-active={tab === "needs_you"}
              onClick={() => setTab("needs_you")}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <span>{L.tabNeedsYou}</span>
              {needsYouItems.length > 0 && (
                <span className="av-agent-wt-tab-alert av-agent-wt-mono">{needsYouItems.length}</span>
              )}
            </button>
          </nav>

          <div className="av-agent-wt-tools">
            <div className="av-agent-wt-popover-wrap">
              <button
                type="button"
                className="av-agent-wt-btn"
                data-testid="btn-filter-popover"
                onClick={() => setFilterMenuOpen((v) => !v)}
              >
                <span>{L.filters}</span>
                {activeFilterCount > 0 && (
                  <span className="av-agent-wt-pill av-agent-wt-mono" data-tone="info">
                    {activeFilterCount}
                  </span>
                )}
              </button>
              {filterMenuOpen && (
                <div className="av-agent-wt-popover">
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.72rem" }}>
                    <span>{L.drawerKind}</span>
                    <select className="av-agent-wt-select" value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
                      <option value="all">All types</option>
                      <option value="epic">Epic</option>
                      <option value="story">Story</option>
                      <option value="task">Task</option>
                      <option value="bug">Bug</option>
                      <option value="subtask">Sub-task</option>
                      <option value="dcc_task">DCC Task</option>
                    </select>
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.72rem" }}>
                    <span>{L.drawerPriority}</span>
                    <select className="av-agent-wt-select" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
                      <option value="all">All priorities</option>
                      <option value="urgent">Urgent</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </label>
                  {sources.length > 0 && (
                    <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.72rem" }}>
                      <span>{L.sourcesAction}</span>
                      <select className="av-agent-wt-select" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
                        <option value="all">All sources</option>
                        {sources.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      className="av-agent-wt-btn"
                      onClick={() => {
                        setKindFilter("all");
                        setPriorityFilter("all");
                        setSourceFilter("all");
                      }}
                    >
                      {L.clearFilters}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="av-agent-wt-search-wrap">
              <span className="av-agent-wt-search-icon" aria-hidden="true">
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <circle cx="7" cy="7" r="4.8" />
                  <path d="m10.8 10.8 3.2 3.2" strokeLinecap="round" />
                </svg>
              </span>
              <input
                ref={searchRef}
                data-testid="work-search-input"
                className="av-agent-wt-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={L.searchPlaceholder}
                aria-label={L.searchPlaceholder}
              />
              <kbd className="av-agent-wt-kbd av-agent-wt-mono">Ctrl F</kbd>
            </div>
          </div>
        </div>

        {/* BODY — Active Tab Canvas */}
        <div className="av-agent-wt-scroll">
          {/* TAB 1: GROUPED LINEAR LIST */}
          {tab === "list" && (
            <div>
              {groupedItems.length === 0 ? (
                <div className="av-agent-wt-empty">
                  <h3>{L.emptyListTitle}</h3>
                  <p>{L.emptyListHint}</p>
                </div>
              ) : (
                groupedItems.map((group) => {
                  const collapsed = Boolean(collapsedGroups[group.status]);
                  return (
                    <section key={group.status} data-testid={`issue-group-${group.status}`}>
                      <div className="av-agent-wt-group-head">
                        <button
                          type="button"
                          className="av-agent-wt-group-toggle"
                          onClick={() =>
                            setCollapsedGroups((prev) => ({
                              ...prev,
                              [group.status]: !prev[group.status],
                            }))
                          }
                        >
                          <span style={{ fontSize: "0.7rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                            {collapsed ? "▸" : "▾"}
                          </span>
                          <WorkStatusGlyph status={group.status} size={13} />
                          <span>{group.label}</span>
                          <span className="av-agent-wt-mono" style={{ fontSize: "0.7rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                            {group.items.length}
                          </span>
                        </button>
                        {onCreateItem && (
                          <button
                            type="button"
                            className="av-agent-wt-btn"
                            data-ghost="true"
                            data-icon="true"
                            aria-label={`${L.newItem} (${group.label})`}
                            onClick={() => {
                              setDraftStatus(group.status);
                              setNewModalOpen(true);
                            }}
                          >
                            +
                          </button>
                        )}
                      </div>

                      {!collapsed &&
                        group.items.map((item) => {
                          const isSelected = selectedItem?.id === item.id;
                          const primaryPr = item.linkedPrs?.[0];
                          const primarySession = item.boundSessions?.[0];
                          const ext = item.externalBindings?.[0];
                          return (
                            <div
                              key={item.id}
                              role="button"
                              tabIndex={0}
                              data-testid={`issue-card-${item.key}`}
                              data-selected={isSelected}
                              className="av-agent-wt-row"
                              onClick={() => onSelectItem?.(item.id)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  onSelectItem?.(item.id);
                                }
                              }}
                            >
                              <div className="av-agent-wt-row-left">
                                <WorkPriorityBars priority={item.priority} />
                                <WorkStatusGlyph status={item.status} size={14} />
                                <span className="av-agent-wt-key av-agent-wt-mono">{item.key}</span>
                                {item.parentKey && (
                                  <span className="av-agent-wt-parent-crumb av-agent-wt-mono">
                                    {item.parentKey} ›
                                  </span>
                                )}
                                <span className="av-agent-wt-row-title">{item.title}</span>
                              </div>

                              <div className="av-agent-wt-row-right">
                                <WorkKindBadge kind={item.kind} rawType={item.rawType} />
                                {typeof item.subtaskCount === "number" && item.subtaskCount > 0 && (
                                  <span className="av-agent-wt-pill av-agent-wt-mono av-agent-wt-row-hide-sm">
                                    {item.subtaskCount} sub
                                  </span>
                                )}
                                {primarySession && (
                                  <span className="av-agent-wt-pill av-agent-wt-row-hide-sm">
                                    {primarySession.label || primarySession.agentId}
                                  </span>
                                )}
                                {primaryPr && (
                                  <span className="av-agent-wt-pill av-agent-wt-mono" data-tone="success">
                                    #{primaryPr.number}
                                  </span>
                                )}
                                {ext && (
                                  <span className="av-agent-wt-pill av-agent-wt-mono av-agent-wt-row-hide-sm" data-tone="info">
                                    {ext.driver.toUpperCase()} · {ext.externalKey || ext.externalId}
                                  </span>
                                )}
                                {item.assignee && (
                                  <span
                                    className="av-agent-wt-row-hide-sm"
                                    style={{ fontSize: "0.72rem", color: "var(--av-agent-muted, #9a9aa4)" }}
                                  >
                                    @{item.assignee}
                                  </span>
                                )}
                                <span
                                  className="av-agent-wt-mono"
                                  style={{ fontSize: "0.69rem", color: "var(--av-agent-muted, #9a9aa4)", minWidth: "2rem", textAlign: "right" }}
                                >
                                  {formatShortTime(item.updatedAt)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                    </section>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 2: ORCA PR TABLE */}
          {tab === "prs" && (
            <div>
              {filteredPrs.length === 0 ? (
                <div className="av-agent-wt-empty">
                  <h3>{L.emptyPrsTitle}</h3>
                  <p>{L.emptyPrsHint}</p>
                </div>
              ) : (
                <div className="av-agent-wt-table-wrap">
                  <table className="av-agent-wt-table">
                    <thead>
                      <tr>
                        <th>{L.prIdCol}</th>
                        <th>{L.prTitleCol}</th>
                        <th>{L.prIssueCol}</th>
                        <th>{L.prStatusCol}</th>
                        <th>{L.prCiCol}</th>
                        <th style={{ textAlign: "right" }}>{L.prUpdatedCol}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPrs.map((pr) => (
                        <tr key={`${pr.issueId}:${pr.id}`}>
                          <td className="av-agent-wt-mono" style={{ fontWeight: 600, color: "var(--av-agent-connected, #22c55e)", whiteSpace: "nowrap" }}>
                            #{pr.number}
                          </td>
                          <td>
                            {isSafeWorkUrl(pr.url) ? (
                              <button
                                type="button"
                                role="link"
                                data-url={pr.url}
                                className="av-agent-wt-pr-title"
                                onClick={() => onOpenUrl?.(pr.url)}
                              >
                                {pr.title}
                              </button>
                            ) : (
                              <span className="av-agent-wt-pr-title">{pr.title}</span>
                            )}
                            <div className="av-agent-wt-pr-meta av-agent-wt-mono">
                              {pr.repo}
                              {pr.branch ? ` · ${pr.branch}` : ""}
                            </div>
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            <button
                              type="button"
                              className="av-agent-wt-btn av-agent-wt-mono"
                              style={{ height: "1.65rem", padding: "0 0.5rem", fontSize: "0.72rem" }}
                              onClick={() => {
                                onSelectItem?.(pr.issueId);
                                setTab("list");
                              }}
                            >
                              <WorkStatusGlyph status={pr.issueStatus ?? "in_progress"} size={11} />
                              <span>{pr.issueKey}</span>
                            </button>
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            <span className="av-agent-wt-pill av-agent-wt-mono" style={{ textTransform: "uppercase" }}>
                              {pr.status}
                            </span>
                          </td>
                          <td style={{ whiteSpace: "nowrap" }}>
                            <span
                              className="av-agent-wt-pill av-agent-wt-mono"
                              data-tone={pr.ciStatus === "passing" ? "success" : pr.ciStatus === "failing" ? "danger" : "warn"}
                            >
                              ● {pr.ciStatus}
                            </span>
                          </td>
                          <td className="av-agent-wt-mono" style={{ textAlign: "right", color: "var(--av-agent-muted, #9a9aa4)", whiteSpace: "nowrap" }}>
                            {formatShortTime(pr.linkedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PROJECTS & EXTERNAL BRIDGES */}
          {tab === "projects" && (
            <div className="av-agent-wt-section-wrap">
              <section>
                <div className="av-agent-wt-section-head">
                  <h2 className="av-agent-wt-section-title">
                    {L.projectsHeading} ({computedProjects.length})
                  </h2>
                  <span style={{ fontSize: "0.74rem", color: "var(--av-agent-muted, #9a9aa4)" }}>{L.projectsHint}</span>
                </div>
                <div className="av-agent-wt-grid">
                  {computedProjects.map((p) => {
                    const pct = p.count > 0 ? Math.round(((p.doneCount ?? 0) / p.count) * 100) : 0;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className="av-agent-wt-card"
                        onClick={() => {
                          setProject(p.name);
                          setTab("list");
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
                          <strong style={{ fontSize: "0.88rem" }}>{p.name}</strong>
                          <span className="av-agent-wt-mono" style={{ fontSize: "0.72rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                            {p.count}
                          </span>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", width: "100%", fontSize: "0.7rem", color: "var(--av-agent-muted, #9a9aa4)" }} className="av-agent-wt-mono">
                          <span>
                            {p.openCount ?? 0} {L.openMetric}
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <div className="av-agent-wt-progress-track">
                          <div className="av-agent-wt-progress-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {sources.length > 0 && (
                <section>
                  <div className="av-agent-wt-section-head">
                    <h2 className="av-agent-wt-section-title">
                      {L.bridgesHeading} ({sources.length})
                    </h2>
                  </div>
                  <div className="av-agent-wt-grid">
                    {sources.map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        className="av-agent-wt-card"
                        style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
                        onClick={() => {
                          setSourceFilter(src.id);
                          setTab("list");
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600 }}>{src.name}</div>
                          <div className="av-agent-wt-pr-meta av-agent-wt-mono">
                            {src.driver.toUpperCase()} · {src.id}
                          </div>
                        </div>
                        <span
                          className="av-agent-wt-pill av-agent-wt-mono"
                          data-tone={src.healthStatus === "offline" ? "danger" : "success"}
                        >
                          {src.healthStatus ?? "ready"}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {externalItems.length > 0 && (
                <section>
                  <div className="av-agent-wt-section-head">
                    <h2 className="av-agent-wt-section-title">
                      {L.externalHeading} ({externalItems.length})
                    </h2>
                  </div>
                  <div className="av-agent-wt-card" style={{ padding: 0, gap: 0, overflow: "hidden" }}>
                    {externalItems.map((ext) => {
                      const importing = busyKey === `import:${ext.trackerId}:${ext.externalId}`;
                      return (
                        <div
                          key={`${ext.trackerId}:${ext.externalId}`}
                          className="av-agent-wt-row"
                          style={{ cursor: "default" }}
                        >
                          <div className="av-agent-wt-row-left">
                            <span className="av-agent-wt-pill av-agent-wt-mono">
                              {(ext.driver || ext.trackerId).toUpperCase()} · {ext.externalId}
                            </span>
                            <span className="av-agent-wt-row-title">{ext.title}</span>
                            {ext.rawStatus && (
                              <span className="av-agent-wt-pr-meta av-agent-wt-mono">{ext.rawStatus}</span>
                            )}
                          </div>
                          <div className="av-agent-wt-row-right">
                            {onImportExternal && (
                              <button
                                type="button"
                                className="av-agent-wt-btn"
                                data-testid={`btn-import-${ext.externalId}`}
                                disabled={importing}
                                onClick={() => void onImportExternal(ext)}
                              >
                                {importing ? L.importing : L.importAction}
                              </button>
                            )}
                            {onDispatchExternal && (
                              <button
                                type="button"
                                className="av-agent-wt-btn"
                                onClick={() => void onDispatchExternal(ext)}
                              >
                                {L.dispatchAction}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* TAB 4: SPACIOUS 304px HORIZONTALLY SCROLLABLE KANBAN BOARD */}
          {tab === "board" && (
            <div className="av-agent-wt-board">
              {STATUS_ORDER.filter((s) => s !== "cancelled").map((colStatus) => {
                const colItems = filteredItems.filter((i) => i.status === colStatus);
                return (
                  <section
                    key={colStatus}
                    data-testid={`kanban-col-${colStatus}`}
                    className="av-agent-wt-col"
                  >
                    <div className="av-agent-wt-col-head">
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", fontWeight: 600, fontSize: "0.78rem" }}>
                        <WorkStatusGlyph status={colStatus} size={13} />
                        <span>{statusLabel(colStatus, L)}</span>
                        <span className="av-agent-wt-mono" style={{ fontSize: "0.7rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                          {colItems.length}
                        </span>
                      </span>
                      {onCreateItem && (
                        <button
                          type="button"
                          className="av-agent-wt-btn"
                          data-ghost="true"
                          data-icon="true"
                          onClick={() => {
                            setDraftStatus(colStatus);
                            setNewModalOpen(true);
                          }}
                        >
                          +
                        </button>
                      )}
                    </div>
                    {colItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`kanban-card-${item.key}`}
                        data-selected={selectedItem?.id === item.id}
                        className="av-agent-wt-board-card"
                        onClick={() => onSelectItem?.(item.id)}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                            <WorkPriorityBars priority={item.priority} />
                            <span className="av-agent-wt-mono" style={{ fontSize: "0.72rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                              {item.key}
                            </span>
                          </span>
                          <WorkKindBadge kind={item.kind} rawType={item.rawType} />
                        </div>
                        <div style={{ fontWeight: 500, fontSize: "0.81rem", lineHeight: 1.4, color: "var(--av-agent-text, #f0f0f2)" }}>
                          {item.title}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                          {item.linkedPrs?.[0] && (
                            <span className="av-agent-wt-pill av-agent-wt-mono" data-tone="success">
                              #{item.linkedPrs[0].number}
                            </span>
                          )}
                          {item.externalBindings?.[0] && (
                            <span className="av-agent-wt-pill av-agent-wt-mono" data-tone="info">
                              {item.externalBindings[0].driver.toUpperCase()} ·{" "}
                              {item.externalBindings[0].externalKey || item.externalBindings[0].externalId}
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </section>
                );
              })}
            </div>
          )}

          {/* TAB 5: NEEDS YOU INBOX */}
          {tab === "needs_you" && (
            <div className="av-agent-wt-inbox">
              {needsYouItems.length === 0 ? (
                <div className="av-agent-wt-empty">
                  <h3>{L.emptyNeedsYouTitle}</h3>
                  <p>{L.emptyNeedsYouHint}</p>
                </div>
              ) : (
                needsYouItems.map((entry) => (
                  <div
                    key={entry.id}
                    data-testid={`needs-you-approval-${entry.id}`}
                    className="av-agent-wt-card"
                    style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                        <span className="av-agent-wt-pill av-agent-wt-mono" data-tone={entry.kind === "approval" ? "danger" : "warn"}>
                          {entry.kind}
                        </span>
                        <strong style={{ fontSize: "0.84rem" }}>{entry.title}</strong>
                      </div>
                      {entry.summary && (
                        <div style={{ marginTop: "0.25rem", fontSize: "0.75rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                          {entry.summary}
                        </div>
                      )}
                    </div>
                    {entry.kind === "approval" && onResolveApproval && (
                      <div style={{ display: "flex", gap: "0.4rem", flexShrink: 0 }}>
                        <button
                          type="button"
                          className="av-agent-wt-btn"
                          data-primary="true"
                          data-testid={`btn-approve-${entry.id}`}
                          onClick={() => void onResolveApproval(entry.id, true)}
                        >
                          {L.approveAndExecute}
                        </button>
                        <button
                          type="button"
                          className="av-agent-wt-btn"
                          data-danger="true"
                          onClick={() => void onResolveApproval(entry.id, false)}
                        >
                          {L.reject}
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT LINEAR-STYLE DETAIL DRAWER */}
      {selectedItem && (
        <WorkItemDetailDrawer
          item={selectedItem}
          subtasks={selectedSubtasks}
          pendingApprovals={selectedPendingApprovals}
          syncPreview={syncPreview}
          busyKey={busyKey}
          labels={labelOverrides}
          onClose={() => onSelectItem?.(null)}
          onSelectItem={(id) => onSelectItem?.(id)}
          onUpdateItem={onUpdateItem}
          onCreateSubtask={onCreateSubtask}
          onOpenSession={onOpenSession}
          onDispatchSubagent={onDispatchSubagent}
          onLinkPr={onLinkPr}
          onUnlinkPr={onUnlinkPr}
          onLocateArtifact={onLocateArtifact}
          onPreviewSync={onPreviewSync}
          onExecuteSync={onExecuteSync}
          onClearSyncPreview={onClearSyncPreview}
          onResolveApproval={onResolveApproval}
          onAddComment={onAddComment}
          onOpenUrl={onOpenUrl}
        />
      )}

      {/* NEW ISSUE MODAL */}
      {newModalOpen && onCreateItem && (
        <div
          className="av-agent-wt-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={L.newModalTitle}
          onClick={() => setNewModalOpen(false)}
        >
          <form
            data-testid="create-issue-form"
            className="av-agent-wt-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleCreateSubmit(e)}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: "0.95rem" }}>{L.newModalTitle}</h2>
              <button
                type="button"
                className="av-agent-wt-btn"
                data-ghost="true"
                data-icon="true"
                onClick={() => setNewModalOpen(false)}
              >
                ×
              </button>
            </div>
            <input
              className="av-agent-wt-input"
              required
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder={L.titlePlaceholder}
            />
            <textarea
              className="av-agent-wt-textarea"
              rows={3}
              value={draftDesc}
              onChange={(e) => setDraftDesc(e.target.value)}
              placeholder={L.descriptionPlaceholder}
            />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.5rem" }}>
              <select className="av-agent-wt-select" value={draftKind} onChange={(e) => setDraftKind(e.target.value)}>
                <option value="epic">Epic</option>
                <option value="story">Story</option>
                <option value="task">Task</option>
                <option value="bug">Bug</option>
                <option value="subtask">Sub-task</option>
                <option value="dcc_task">DCC Task</option>
              </select>
              <select className="av-agent-wt-select" value={draftStatus} onChange={(e) => setDraftStatus(e.target.value)}>
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s, L)}
                  </option>
                ))}
              </select>
              <select className="av-agent-wt-select" value={draftPriority} onChange={(e) => setDraftPriority(e.target.value)}>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
              <input
                className="av-agent-wt-input"
                value={draftProject}
                onChange={(e) => setDraftProject(e.target.value)}
                placeholder={L.projectPlaceholder}
              />
              <input
                className="av-agent-wt-input"
                value={draftDccApp}
                onChange={(e) => setDraftDccApp(e.target.value)}
                placeholder={L.dccAppPlaceholder}
              />
            </div>
            <input
              className="av-agent-wt-input"
              value={draftPrUrl}
              onChange={(e) => setDraftPrUrl(e.target.value)}
              placeholder={L.prUrlPlaceholder}
            />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.45rem" }}>
              <button type="button" className="av-agent-wt-btn" onClick={() => setNewModalOpen(false)}>
                {L.cancelAction}
              </button>
              <button type="submit" className="av-agent-wt-btn" data-primary="true">
                {L.createAction}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
