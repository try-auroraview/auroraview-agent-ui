"use client";

import { useId, useState } from "react";
import { AgentActivityList, type AgentActivityListProps } from "./activity.js";
import { AgentActivityIndicator, type AgentActivityPhase } from "./streaming-cards.js";
import type { AgentActivity } from "./activity-model.js";

type SettledActivityPhase = Extract<AgentActivityPhase, "error" | "cancelled" | "paused" | "done">;

/** Only host-normalized activities participate in a settled turn lifecycle. */
export function resolveSettledActivityPhase(activities: readonly AgentActivity[]): SettledActivityPhase {
  return activities.some((activity) => activity.status === "failed") ? "error"
    : activities.some((activity) => activity.status === "cancelled") ? "cancelled"
    : activities.some((activity) => activity.status === "running" || activity.status === "pending") ? "paused" : "done";
}

export interface AgentActivityTraceProps extends AgentActivityListProps {
  /** Requires an explicit host running state before any activity animates. */
  running?: boolean;
  /** Host-only settled lifecycle; overrides the display list when it includes Markdown examples. */
  settledPhase?: SettledActivityPhase;
  /** True only when the current answer is actively streaming public text. */
  streaming?: boolean;
  /** Host-only active public phase; null means no active host step, even if display includes text fences. */
  activePhase?: Extract<AgentActivityPhase, "executing" | "files"> | null;
  summary?: string;
  notes?: string;
  defaultExpanded?: boolean;
  traceLabels?: Partial<{ working: string; thinking: string; files: string; streaming: string; stopped: string; cancelled: string; completed: string; failed: string; notes: string; show: string; hide: string }>;
}

/** Compact disclosure over normalized activity; host-specific filtering belongs in the host. */
export function AgentActivityTrace({
  activities, running, streaming, activePhase, settledPhase, summary, notes, defaultExpanded = false, traceLabels, ...props
}: AgentActivityTraceProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const id = useId();
  const labels = { working: "Working…", thinking: "Thinking…", files: "Working on files…",
    streaming: "Streaming…", stopped: "Activity stopped", cancelled: "Activity cancelled",
    completed: "Activity completed", failed: "Some activity failed",
    notes: "Notes", show: "Show activity", hide: "Hide activity", ...traceLabels };
  const expandable = activities.length > 0 || !!notes;
  const working = running === true;
  if (!expandable && !working) return null;
  let livePhase = activePhase;
  if (working && livePhase === undefined) {
    const live = activities[activities.map((activity) => activity.status).lastIndexOf("running")];
    livePhase = live ? live.kind === "diff" ? "files" : "executing" : null;
  }
  const terminal = settledPhase ?? resolveSettledActivityPhase(activities);
  const phase: AgentActivityPhase = working
    ? livePhase ?? (streaming ? "streaming" : "thinking")
    : running === undefined && settledPhase === undefined && terminal === "paused" ? "idle" : terminal;
  const headline = summary ?? (phase === "error" ? labels.failed : phase === "cancelled" ? labels.cancelled
    : phase === "paused" ? labels.stopped : phase === "done" ? labels.completed : phase === "files" ? labels.files
    : phase === "streaming" ? labels.streaming : phase === "thinking" ? labels.thinking
    : phase === "idle" ? props.labels?.activity ?? "Agent activity" : labels.working);
  return <section className="av-agent-trace">
    <button type="button" className="av-agent-trace-summary" aria-expanded={expanded} aria-controls={id}
      disabled={!expandable} title={expanded ? labels.hide : labels.show} onClick={() => setExpanded((value) => !value)}>
      <AgentActivityIndicator phase={phase} />
      <span role="status">{headline}</span>
      {activities.length > 0 && <span className="av-agent-trace-count">{activities.length}</span>}
      {expandable && <span aria-hidden="true">{expanded ? "⌄" : "›"}</span>}
    </button>
    {expanded && <div id={id} className="av-agent-trace-details">
      <AgentActivityList activities={activities} {...props} />
      {notes && <section className="av-agent-trace-notes"><h4>{labels.notes}</h4><p>{notes}</p></section>}
    </div>}
  </section>;
}
