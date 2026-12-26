"use client";

import { memo, useState } from "react";
import { formatDuration, formatTokens } from "./format.js";

export type AgentTimelineStatus = "running" | "waiting" | "completed" | "failed";

export interface AgentTimelineBranch {
  id: string;
  label: string;
  target?: string;
  status: AgentTimelineStatus;
  durationMs?: number;
  summary?: string;
}

export interface AgentTimelineTurn {
  id: string;
  title: string;
  timestamp?: string;
  status: AgentTimelineStatus;
  tokens?: number;
  durationMs?: number;
  compacted?: boolean;
  branches?: readonly AgentTimelineBranch[];
}

export interface AgentSessionTimelineProps {
  turns: readonly AgentTimelineTurn[];
  selectedTurnId?: string | null;
  onSelectTurn?: (turnId: string) => void;
  onSelectBranch?: (turnId: string, branchId: string) => void;
  maxVisibleBranches?: number;
  className?: string;
  labels?: Partial<{
    empty: string;
    compacted: string;
    moreBranches: (count: number) => string;
    showLess: string;
  }>;
}

/** Single-axis conversation timeline with compaction markers and collapsible delegation branches. */
export const AgentSessionTimeline = memo(function AgentSessionTimeline({
  turns, selectedTurnId = null, onSelectTurn, onSelectBranch,
  maxVisibleBranches = 2, className, labels: overrides,
}: AgentSessionTimelineProps) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const labels = {
    empty: "No turns recorded yet.",
    compacted: "Compacted",
    moreBranches: (count: number) => `+${count} more`,
    showLess: "Show less",
    ...overrides,
  };

  if (turns.length === 0) {
    return <p className={["av-agent-timeline-empty", className].filter(Boolean).join(" ")}>{labels.empty}</p>;
  }

  function toggleTurn(turnId: string) {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(turnId)) next.delete(turnId);
      else next.add(turnId);
      return next;
    });
  }

  return <ol className={["av-agent-timeline", className].filter(Boolean).join(" ")}>
    {turns.map((turn) => {
      const branches = turn.branches ?? [];
      const isExpanded = expanded.has(turn.id);
      const limit = Math.max(1, maxVisibleBranches);
      const hiddenCount = Math.max(0, branches.length - limit);
      const shownBranches = isExpanded ? branches : branches.slice(0, limit);
      const selected = selectedTurnId === turn.id;

      return <li key={turn.id} className="av-agent-timeline-turn" data-status={turn.status}
        data-selected={selected ? "true" : "false"}>
        <span className="av-agent-timeline-node" aria-hidden="true" />
        <div className="av-agent-timeline-content">
          {onSelectTurn ? (
            <button type="button" className="av-agent-timeline-head" aria-pressed={selected}
              onClick={() => onSelectTurn(turn.id)}>
              <strong>{turn.title}</strong>
              {turn.compacted && <span className="av-agent-timeline-tag">{labels.compacted}</span>}
            </button>
          ) : (
            <div className="av-agent-timeline-head">
              <strong>{turn.title}</strong>
              {turn.compacted && <span className="av-agent-timeline-tag">{labels.compacted}</span>}
            </div>
          )}
          <div className="av-agent-timeline-meta">
            {turn.timestamp && <span>{turn.timestamp}</span>}
            {turn.tokens !== undefined && <span>{formatTokens(turn.tokens)} tok</span>}
            {turn.durationMs !== undefined && <span>{formatDuration(turn.durationMs)}</span>}
          </div>
          {branches.length > 0 && (
            <div className="av-agent-timeline-branches">
              {shownBranches.map((branch) => (
                <button key={branch.id} type="button" className="av-agent-timeline-branch"
                  data-status={branch.status}
                  onClick={() => onSelectBranch?.(turn.id, branch.id)}>
                  <span className="av-agent-timeline-branch-dot" aria-hidden="true" />
                  <span className="av-agent-timeline-branch-label">{branch.label}</span>
                  {branch.target && <span className="av-agent-timeline-branch-target">{branch.target}</span>}
                  {branch.durationMs !== undefined && (
                    <span className="av-agent-timeline-branch-time">{formatDuration(branch.durationMs)}</span>
                  )}
                </button>
              ))}
              {hiddenCount > 0 && (
                <button type="button" className="av-agent-timeline-more" aria-expanded={isExpanded}
                  onClick={() => toggleTurn(turn.id)}>
                  {isExpanded ? labels.showLess : labels.moreBranches(hiddenCount)}
                </button>
              )}
            </div>
          )}
        </div>
      </li>;
    })}
  </ol>;
});
