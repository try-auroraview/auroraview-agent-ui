"use client";

import { memo, type ReactNode } from "react";
import { AgentDccIcon } from "./icons.js";
import { SurfaceGlyph } from "./icon-vector.js";

export type AgentRemoteDisplayCommand = "pause" | "take" | "resume" | "front" | "side" | "perspective";

export interface AgentRemoteDisplayState {
  application: string;
  display: string;
  runtime: string;
  pid: number;
  instanceId: string;
  owner: "agent" | "user" | "shared";
  stage: string;
  progress?: number;
  recording?: boolean;
  frameUrl?: string;
  availableCommands: readonly AgentRemoteDisplayCommand[];
  pendingCommand?: AgentRemoteDisplayCommand | null;
}

export interface AgentRemoteDisplayControlProps {
  display: AgentRemoteDisplayState | null;
  onCommand?: (command: AgentRemoteDisplayCommand) => void;
  renderFrame?: (display: AgentRemoteDisplayState) => ReactNode;
  className?: string;
}

const COMMAND_LABELS: Record<AgentRemoteDisplayCommand, string> = {
  pause: "Pause",
  take: "Take control",
  resume: "Resume",
  front: "Front",
  side: "Side",
  perspective: "Perspective",
};

/** Host-independent remote/isolated virtual display monitor with idempotent control handover. */
export const AgentRemoteDisplayControl = memo(function AgentRemoteDisplayControl({
  display, onCommand, renderFrame, className,
}: AgentRemoteDisplayControlProps) {
  if (!display) {
    return <div className={["av-agent-remote-display", className].filter(Boolean).join(" ")}>
      <div className="av-agent-vp-standby">
        <SurfaceGlyph name="remote-display" size={24} />
        <strong>No isolated remote display active</strong>
        <span>Bind a remote DCC display channel to monitor and hand over control.</span>
      </div>
    </div>;
  }

  return <section className={["av-agent-remote-display", className].filter(Boolean).join(" ")}
    aria-label={`Remote display: ${display.application}`}>
    <header className="av-agent-remote-head">
      <span className="av-agent-vp-dot" data-live="true" aria-hidden="true" />
      <AgentDccIcon app={display.application} size={16} decorative />
      <strong>{display.application}</strong>
      <span className="av-agent-remote-stage">{display.stage}</span>
      {display.recording && <span className="av-agent-vp-pill" data-tone="warning">REC</span>}
      <span className="av-agent-vp-pill" data-tone={display.owner === "user" ? "active" : undefined}>
        Owner: {display.owner}
      </span>
    </header>
    <div className="av-agent-remote-frame">
      {renderFrame ? renderFrame(display) : display.frameUrl ? (
        <img className="av-agent-vp-img" src={display.frameUrl} alt={`${display.application} remote viewport`} draggable={false} />
      ) : (
        <div className="av-agent-vp-standby">
          <SurfaceGlyph name="remote-display" size={26} />
          <strong>{display.display}</strong>
          <span>Awaiting remote frame stream…</span>
        </div>
      )}
    </div>
    {typeof display.progress === "number" && display.progress > 0 && (
      <div className="av-agent-remote-progress" role="progressbar" aria-valuenow={display.progress} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${Math.min(100, Math.max(0, display.progress))}%` }} />
      </div>
    )}
    <footer className="av-agent-remote-foot">
      <span className="av-agent-vp-meta">
        {display.runtime} · {display.display} · PID {display.pid} · {display.instanceId.slice(0, 8)}
      </span>
      <div className="av-agent-remote-actions">
        {display.availableCommands.map((cmd) => (
          <button key={cmd} type="button" className="av-agent-vp-btn"
            disabled={Boolean(display.pendingCommand)}
            aria-pressed={display.pendingCommand === cmd}
            onClick={() => onCommand?.(cmd)}>
            {COMMAND_LABELS[cmd]}
          </button>
        ))}
      </div>
    </footer>
  </section>;
});
