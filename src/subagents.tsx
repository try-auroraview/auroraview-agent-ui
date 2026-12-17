"use client";

import { memo, useState, type FormEvent, type ReactNode } from "react";
import { AgentCollapsibleSection } from "./collapsible.js";

/* -------------------------------------------------------------------------- */
/* Public Data Contracts (Host-Agnostic, Zero Transport / Store Coupling)     */
/* -------------------------------------------------------------------------- */

export type AgentSubagentRunStatus =
  | "idle"
  | "queued"
  | "starting"
  | "running"
  | "retry_wait"
  | "completed"
  | "failed"
  | "cancelled"
  | (string & {});

export interface AgentSubagentWorker {
  sessionId: string;
  parentSessionId?: string | null;
  agentId: string;
  label: string;
  role?: string | null;
  status: AgentSubagentRunStatus;
  runId?: string | null;
  requestedModel?: string | null;
  requestedEffort?: string | null;
  actualModel?: string | null;
  modelVerified?: boolean | null;
  worktreeBranch?: string | null;
}

export interface AgentSubagentMessage {
  id: string;
  role: "user" | "assistant" | string;
  content: string;
  seq?: number;
  createdAt?: string;
}

export interface AgentSubagentChangeItem {
  id: string;
  path: string;
  branch?: string;
  additions?: number;
  deletions?: number;
}

export interface AgentSubagentSourceRef {
  id: string;
  label: string;
  kind?: string;
  detail?: string;
}

export interface AgentSubagentSpawnDraft {
  agentId: string;
  label: string;
  instruction: string;
  requestedModel?: string;
  requestedEffort?: string;
}

export interface AgentSubagentAgentOption {
  id: string;
  name: string;
  defaultModel?: string;
}

export interface AgentSubagentPaneLabels {
  operatorName: string;
  modelVerifiedTrue: string;
  modelVerifiedFalse: string;
  driftAlertTitle: string;
  stopAction: string;
  refreshAction: string;
  emptyTranscript: string;
  followupPlaceholder: string;
  sendFollowup: string;
  sendingFollowup: string;
  tabTranscript: string;
  tabChanges: string;
  tabSources: string;
  subagentsPill: string;
  subagentsHeading: string;
  noSubagents: string;
  spawnButton: string;
  spawnSubmit: string;
  spawnLabelPlaceholder: string;
  spawnModelPlaceholder: string;
  spawnInstructionPlaceholder: string;
  openSplitAction: string;
}

export const DEFAULT_SUBAGENT_LABELS: AgentSubagentPaneLabels = {
  operatorName: "Operator",
  modelVerifiedTrue: "model_verified: true",
  modelVerifiedFalse: "model_verified: false",
  driftAlertTitle: "Silent model fallback intercepted (Model Drift Caught)",
  stopAction: "Stop",
  refreshAction: "Refresh",
  emptyTranscript: "Subagent session created. Waiting for first output...",
  followupPlaceholder: "Send a direct follow-up without interrupting the main thread...",
  sendFollowup: "Send",
  sendingFollowup: "Sending...",
  tabTranscript: "Transcript",
  tabChanges: "Changes",
  tabSources: "Sources",
  subagentsPill: "Subagents",
  subagentsHeading: "Active Subagents",
  noSubagents: "No child subagents dispatched for this conversation yet.",
  spawnButton: "Spawn worker",
  spawnSubmit: "Dispatch",
  spawnLabelPlaceholder: "Worker label (e.g. Rig QA)",
  spawnModelPlaceholder: "Requested model (optional)",
  spawnInstructionPlaceholder: "Focused task instruction for this worker...",
  openSplitAction: "Open pane",
};

const ACTIVE_STATUSES = new Set(["queued", "starting", "running", "retry_wait"]);

/* -------------------------------------------------------------------------- */
/* 1. AgentSubagentSessionPane (Codex-Style Right Split-Pane Worker Inspector)*/
/* -------------------------------------------------------------------------- */

export interface AgentSubagentSessionPaneProps {
  worker: AgentSubagentWorker;
  messages: readonly AgentSubagentMessage[];
  changes?: readonly AgentSubagentChangeItem[];
  sources?: readonly AgentSubagentSourceRef[];
  loading?: boolean;
  sending?: boolean;
  cancelling?: boolean;
  error?: string | null;
  onRefresh?: () => void;
  onCancel?: () => void | Promise<void>;
  onSendFollowup?: (message: string) => void | Promise<void>;
  onSelectChange?: (change: AgentSubagentChangeItem) => void;
  onSelectSource?: (source: AgentSubagentSourceRef) => void;
  renderMessageContent?: (msg: AgentSubagentMessage) => ReactNode;
  labels?: Partial<AgentSubagentPaneLabels>;
  className?: string;
}

export function AgentSubagentSessionPane({
  worker,
  messages,
  changes = [],
  sources = [],
  loading = false,
  sending = false,
  cancelling = false,
  error = null,
  onRefresh,
  onCancel,
  onSendFollowup,
  onSelectChange,
  onSelectSource,
  renderMessageContent,
  labels: labelOverrides,
  className,
}: AgentSubagentSessionPaneProps) {
  const L = { ...DEFAULT_SUBAGENT_LABELS, ...labelOverrides };
  const [draft, setDraft] = useState("");
  const [tab, setTab] = useState<"transcript" | "changes" | "sources">("transcript");

  const isActive = ACTIVE_STATUSES.has(worker.status);
  const dotTone =
    worker.modelVerified === false
      ? "drift"
      : isActive
        ? "running"
        : worker.modelVerified === true
          ? "verified"
          : "idle";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || !onSendFollowup) return;
    await onSendFollowup(content);
    setDraft("");
  };

  const showInspectorTabs = changes.length > 0 || sources.length > 0;

  return (
    <section
      data-testid={`subagent-split-surface-${worker.sessionId}`}
      className={`av-agent-sub-pane${className ? ` ${className}` : ""}`}
      aria-label={worker.label}
    >
      <header className="av-agent-sub-header">
        <div className="av-agent-sub-identity">
          <span className="av-agent-sub-dot" data-tone={dotTone} aria-hidden="true" />
          <span className="av-agent-sub-label" title={worker.label}>
            {worker.label}
          </span>
          <span className="av-agent-sub-chip">{worker.agentId}</span>
          {worker.requestedModel && (
            <span className="av-agent-sub-chip">
              {worker.requestedModel}
              {worker.requestedEffort ? ` · ${worker.requestedEffort}` : ""}
            </span>
          )}
        </div>

        <div className="av-agent-sub-actions">
          {worker.modelVerified === true && (
            <span
              data-testid="subagent-model-verified-badge"
              className="av-agent-sub-verify"
              data-verified="true"
              title={`${L.modelVerifiedTrue}${worker.actualModel ? ` (${worker.actualModel})` : ""}`}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              <span className="av-sr-only">{L.modelVerifiedTrue}</span>
            </span>
          )}
          {worker.modelVerified === false && (
            <span
              data-testid="subagent-model-drift-badge"
              className="av-agent-sub-verify"
              data-verified="false"
              title={`${L.modelVerifiedFalse} (${worker.requestedModel || "-"} != ${worker.actualModel || "unknown"})`}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="M12 8v4M12 16h.01" />
              </svg>
              <span className="av-sr-only">{L.modelVerifiedFalse}</span>
            </span>
          )}
          {isActive && onCancel && (
            <button
              type="button"
              className="av-agent-sub-btn"
              data-danger="true"
              data-icon="true"
              aria-label={L.stopAction}
              title={L.stopAction}
              disabled={cancelling}
              onClick={() => void onCancel()}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <rect x="5" y="5" width="14" height="14" rx="2.5" />
              </svg>
              <span className="av-sr-only">{L.stopAction}</span>
            </button>
          )}
          {onRefresh && (
            <button
              type="button"
              className="av-agent-sub-btn"
              data-icon="true"
              aria-label={L.refreshAction}
              title={L.refreshAction}
              disabled={loading}
              onClick={onRefresh}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                <path d="M21 3v6h-6" />
              </svg>
              <span className="av-sr-only">{L.refreshAction}</span>
            </button>
          )}
        </div>
      </header>

      {worker.modelVerified === false && (
        <div role="alert" data-testid="subagent-drift-alert" className="av-agent-sub-drift-alert">
          <strong>{L.driftAlertTitle}</strong>
          <code>
            requested={worker.requestedModel || "-"} != actual={worker.actualModel || "unknown"}
          </code>
        </div>
      )}

      <div className="av-agent-sub-telemetry-wrap">
        <AgentCollapsibleSection
          compact
          defaultOpen={false}
          testId="subagent-telemetry-collapsible"
          statusTone={
            worker.modelVerified === false
              ? "danger"
              : isActive
                ? "info"
                : worker.modelVerified === true
                  ? "success"
                  : "neutral"
          }
          title={worker.worktreeBranch || worker.status}
          badge={
            worker.actualModel ? (
              <span className="av-agent-sub-chip">{worker.actualModel}</span>
            ) : undefined
          }
        >
          <div className="av-agent-sub-meta">
            <span>session={worker.sessionId}</span>
            {worker.runId && <span>run={worker.runId}</span>}
            <span>status={worker.status}</span>
            {worker.actualModel && <span>accepted_model={worker.actualModel}</span>}
            {worker.worktreeBranch && <span>branch={worker.worktreeBranch}</span>}
          </div>
        </AgentCollapsibleSection>
      </div>

      {showInspectorTabs && (
        <div className="av-agent-sub-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "transcript"}
            className="av-agent-sub-tab"
            data-active={tab === "transcript"}
            onClick={() => setTab("transcript")}
          >
            {L.tabTranscript} ({messages.length})
          </button>
          {changes.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === "changes"}
              className="av-agent-sub-tab"
              data-active={tab === "changes"}
              onClick={() => setTab("changes")}
            >
              {L.tabChanges} ({changes.length})
            </button>
          )}
          {sources.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === "sources"}
              className="av-agent-sub-tab"
              data-active={tab === "sources"}
              onClick={() => setTab("sources")}
            >
              {L.tabSources} ({sources.length})
            </button>
          )}
        </div>
      )}

      <div className="av-agent-sub-stream">
        {error && (
          <div role="alert" className="av-agent-sub-drift-alert" style={{ margin: 0 }}>
            {error}
          </div>
        )}

        {tab === "changes" ? (
          changes.map((c) => (
            <button
              key={c.id}
              type="button"
              className="av-agent-sub-worker-row"
              onClick={() => onSelectChange?.(c)}
            >
              <span style={{ fontFamily: "var(--av-agent-font-mono, monospace)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {c.path}
              </span>
              <span className="av-agent-sub-chip">
                {c.branch ? `${c.branch}` : `+${c.additions ?? 0}/-${c.deletions ?? 0}`}
              </span>
            </button>
          ))
        ) : tab === "sources" ? (
          sources.map((s) => (
            <button
              key={s.id}
              type="button"
              className="av-agent-sub-worker-row"
              onClick={() => onSelectSource?.(s)}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {s.label}
              </span>
              {s.kind && <span className="av-agent-sub-chip">{s.kind}</span>}
            </button>
          ))
        ) : messages.length === 0 && !loading ? (
          <div style={{ padding: "2rem 1rem", textAlign: "center", color: "var(--av-agent-muted, #9a9aa4)", fontSize: "0.76rem" }}>
            {L.emptyTranscript}
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div key={msg.id} className="av-agent-sub-msg" data-role={isUser ? "user" : "assistant"}>
                <div className="av-agent-sub-bubble">
                  <div className="av-agent-sub-msg-head">
                    <span>{isUser ? L.operatorName : worker.label}</span>
                    {typeof msg.seq === "number" && <span>seq {msg.seq}</span>}
                  </div>
                  {renderMessageContent ? (
                    renderMessageContent(msg)
                  ) : (
                    <p className="av-agent-sub-msg-text">{msg.content}</p>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {onSendFollowup && (
        <form className="av-agent-sub-composer" onSubmit={(e) => void handleSubmit(e)}>
          <input
            data-testid={`subagent-followup-input-${worker.sessionId}`}
            className="av-agent-sub-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={L.followupPlaceholder}
          />
          <button
            type="submit"
            data-testid={`subagent-followup-send-${worker.sessionId}`}
            className="av-agent-sub-btn"
            data-primary="true"
            style={{ height: "2.05rem", padding: "0 0.78rem" }}
            disabled={sending || !draft.trim()}
          >
            {sending ? L.sendingFollowup : L.sendFollowup}
          </button>
        </form>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentSubagentHeaderControl (Compact Header Worker Launcher & List)      */
/* -------------------------------------------------------------------------- */

export interface AgentSubagentHeaderControlProps {
  workers: readonly AgentSubagentWorker[];
  availableAgents?: readonly AgentSubagentAgentOption[];
  busy?: boolean;
  onOpenWorker?: (worker: AgentSubagentWorker) => void;
  onSpawnWorker?: (draft: AgentSubagentSpawnDraft) => void | Promise<void>;
  labels?: Partial<AgentSubagentPaneLabels>;
}

export function AgentSubagentHeaderControl({
  workers,
  availableAgents = [],
  busy = false,
  onOpenWorker,
  onSpawnWorker,
  labels: labelOverrides,
}: AgentSubagentHeaderControlProps) {
  const L = { ...DEFAULT_SUBAGENT_LABELS, ...labelOverrides };
  const [open, setOpen] = useState(false);
  const [spawning, setSpawning] = useState(false);
  const [agentId, setAgentId] = useState(availableAgents[0]?.id ?? "worker");
  const [label, setLabel] = useState("");
  const [model, setModel] = useState("");
  const [effort, setEffort] = useState("medium");
  const [instruction, setInstruction] = useState("");

  const activeCount = workers.filter((w) => ACTIVE_STATUSES.has(w.status)).length;

  const handleSpawn = async (e: FormEvent) => {
    e.preventDefault();
    if (!instruction.trim() || !onSpawnWorker) return;
    await onSpawnWorker({
      agentId: agentId || availableAgents[0]?.id || "worker",
      label: label.trim() || agentId || "Worker",
      instruction: instruction.trim(),
      requestedModel: model.trim() || undefined,
      requestedEffort: effort || undefined,
    });
    setLabel("");
    setModel("");
    setInstruction("");
    setSpawning(false);
  };

  return (
    <div className="av-agent-sub-ctrl-wrap">
      <button
        type="button"
        className="av-agent-sub-btn"
        data-testid="btn-subagents-header"
        aria-expanded={open}
        title={`${L.subagentsHeading} (${workers.length})`}
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="6" cy="6" r="2.5" />
          <circle cx="18" cy="6" r="2.5" />
          <circle cx="12" cy="18" r="2.5" />
          <path d="M8 7.5 11 15.5M16 7.5 13 15.5" />
        </svg>
        <span>{L.subagentsPill}</span>
        <span className="av-agent-sub-count" data-active={activeCount > 0 ? "true" : undefined}>
          {workers.length}
          {activeCount > 0 ? `·${activeCount}` : ""}
        </span>
      </button>

      {open && (
        <div className="av-agent-sub-popover" role="dialog" aria-label={L.subagentsHeading}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
            <strong style={{ fontSize: "0.78rem" }}>{L.subagentsHeading}</strong>
            {onSpawnWorker && (
              <button
                type="button"
                className="av-agent-sub-btn"
                data-testid="btn-toggle-spawn-subagent"
                onClick={() => setSpawning((v) => !v)}
              >
                + {L.spawnButton}
              </button>
            )}
          </div>

          {workers.length === 0 ? (
            <div style={{ padding: "0.7rem 0.4rem", color: "var(--av-agent-muted, #9a9aa4)", fontSize: "0.74rem" }}>
              {L.noSubagents}
            </div>
          ) : (
            <div style={{ display: "grid", gap: "0.35rem" }}>
              {workers.map((w) => {
                const tone =
                  w.modelVerified === false
                    ? "drift"
                    : ACTIVE_STATUSES.has(w.status)
                      ? "running"
                      : w.modelVerified === true
                        ? "verified"
                        : "idle";
                return (
                  <button
                    key={w.sessionId}
                    type="button"
                    className="av-agent-sub-worker-row"
                    data-worker-id={w.sessionId}
                    onClick={() => {
                      setOpen(false);
                      onOpenWorker?.(w);
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: "0.45rem", minWidth: 0, flex: 1 }}>
                      <span className="av-agent-sub-dot" data-tone={tone} aria-hidden="true" />
                      <span style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {w.label}
                      </span>
                    </span>
                    <span className="av-agent-sub-chip">{w.requestedModel || w.status}</span>
                  </button>
                );
              })}
            </div>
          )}

          {spawning && onSpawnWorker && (
            <form className="av-agent-sub-spawn-form" data-testid="spawn-subagent-form" onSubmit={(e) => void handleSpawn(e)}>
              {availableAgents.length > 0 && (
                <select
                  className="av-agent-sub-select"
                  value={agentId}
                  onChange={(e) => setAgentId(e.target.value)}
                >
                  {availableAgents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}
              <input
                className="av-agent-sub-input"
                style={{ height: "1.85rem" }}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={L.spawnLabelPlaceholder}
              />
              <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "0.35rem" }}>
                <input
                  className="av-agent-sub-input"
                  style={{ height: "1.85rem" }}
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder={L.spawnModelPlaceholder}
                />
                <select
                  className="av-agent-sub-select"
                  value={effort}
                  onChange={(e) => setEffort(e.target.value)}
                >
                  <option value="low">low</option>
                  <option value="medium">medium</option>
                  <option value="high">high</option>
                  <option value="xhigh">xhigh</option>
                </select>
              </div>
              <textarea
                className="av-agent-sub-textarea"
                rows={2}
                required
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder={L.spawnInstructionPlaceholder}
              />
              <button
                type="submit"
                className="av-agent-sub-btn"
                data-primary="true"
                disabled={busy || !instruction.trim()}
              >
                {L.spawnSubmit}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
