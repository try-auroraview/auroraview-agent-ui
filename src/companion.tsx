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

/** Precision geometric instrument indicator with stepped low-power frame pacing. */
export function AgentCompanionMark({
  state, size = 18, label, active = true, reducedMotion = false, className,
}: AgentCompanionMarkProps) {
  const animated = active && !reducedMotion && state !== "idle";
  const safeSize = Math.max(12, size);
  const fpsBucket = state === "working" || state === "alert" ? "24" : state === "waiting" ? "12" : state === "resting" ? "6" : "0";

  return <span className={["av-agent-companion", className].filter(Boolean).join(" ")}
    data-state={state} data-animated={animated ? "true" : "false"} data-fps={animated ? fpsBucket : "0"}
    role="img" aria-label={label ?? stateLabels[state]}
    style={{ width: safeSize, height: safeSize }}>
    <svg viewBox="0 0 20 20" width={safeSize} height={safeSize} fill="none" aria-hidden="true">
      <circle className="av-agent-companion-track" cx="10" cy="10" r="7.25" strokeWidth="1.4" />
      {state === "working" && (
        <path className="av-agent-companion-arc" d="M 10 2.75 A 7.25 7.25 0 0 1 17.25 10"
          strokeWidth="1.6" strokeLinecap="round" />
      )}
      {state === "waiting" && (
        <circle className="av-agent-companion-ring" cx="10" cy="10" r="7.25"
          strokeWidth="1.5" strokeDasharray="12 34" strokeLinecap="round" />
      )}
      {state === "resting" && (
        <path className="av-agent-companion-arc" d="M 5.4 13.8 A 6 6 0 0 0 14.6 13.8"
          strokeWidth="1.3" strokeLinecap="round" />
      )}
      {state === "alert" ? (
        <rect className="av-agent-companion-core" x="7.7" y="7.7" width="4.6" height="4.6" rx="1.1"
          transform="rotate(45 10 10)" />
      ) : (
        <circle className="av-agent-companion-core" cx="10" cy="10" r={state === "idle" ? "2.1" : "2.6"} />
      )}
    </svg>
  </span>;
}
