"use client";

export type AgentCompanionState = "idle" | "working" | "waiting" | "resting" | "alert";

export interface AgentCompanionMarkProps {
  state: AgentCompanionState;
  size?: number;
  label?: string;
  /** When false, freezes animation to zero overhead (e.g. offscreen or background window). */
  active?: boolean;
  reducedMotion?: boolean;
  className?: string;
}

const stateLabels: Record<AgentCompanionState, string> = {
  idle: "Idle",
  working: "Working",
  waiting: "Waiting for input",
  resting: "Resting",
  alert: "Needs attention",
};

/** Lightweight geometric SVG state companion with stepped low-power frame pacing. */
export function AgentCompanionMark({
  state, size = 20, label, active = true, reducedMotion = false, className,
}: AgentCompanionMarkProps) {
  const animated = active && !reducedMotion && state !== "idle";
  const safeSize = Math.max(12, size);
  const fpsBucket = state === "working" || state === "alert" ? "24" : state === "waiting" ? "12" : state === "resting" ? "6" : "0";

  return <span className={["av-agent-companion", className].filter(Boolean).join(" ")}
    data-state={state} data-animated={animated ? "true" : "false"} data-fps={animated ? fpsBucket : "0"}
    role="img" aria-label={label ?? stateLabels[state]}
    style={{ width: safeSize, height: safeSize }}>
    <svg viewBox="0 0 24 24" width={safeSize} height={safeSize} aria-hidden="true">
      <rect className="av-agent-companion-body" x="3.5" y="5" width="17" height="14" rx="5.5" />
      <circle className="av-agent-companion-eye" cx="9.2" cy="11.8" r="1.45" />
      <circle className="av-agent-companion-eye" cx="14.8" cy="11.8" r="1.45" />
      {state === "waiting" && <circle className="av-agent-companion-badge" cx="19" cy="5.5" r="3" />}
      {state === "alert" && <path className="av-agent-companion-badge" d="M19 2.5 22 8h-6Z" />}
      {state === "resting" && <path className="av-agent-companion-mouth" d="M9.5 15.6h5" />}
    </svg>
  </span>;
}
