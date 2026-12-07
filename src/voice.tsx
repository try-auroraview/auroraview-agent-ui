"use client";

import { useState } from "react";

export type AgentVoiceState = "idle" | "starting" | "listening" | "stopping";

export interface AgentVoiceLabels {
  start: string;
  stop: string;
  starting: string;
  listening: string;
  stopping: string;
  unsupported: string;
  confirmConsent: string;
  cancel: string;
}

const defaultLabels: AgentVoiceLabels = {
  start: "Start voice input",
  stop: "Stop voice input",
  starting: "Starting voice input",
  listening: "Listening",
  stopping: "Stopping voice input",
  unsupported: "Voice input is unavailable in this host",
  confirmConsent: "Confirm voice input",
  cancel: "Cancel",
};

export interface AgentVoiceButtonProps {
  state: AgentVoiceState;
  supported?: boolean;
  disabled?: boolean;
  interimText?: string;
  notice?: string;
  consentMessage?: string;
  onStart: () => void | Promise<void>;
  onStop: () => void | Promise<void>;
  onCancel?: () => void | Promise<void>;
  labels?: Partial<AgentVoiceLabels>;
  className?: string;
}

export function AgentVoiceButton({
  state,
  supported = true,
  disabled = false,
  interimText,
  notice,
  consentMessage,
  onStart,
  onStop,
  onCancel,
  labels,
  className,
}: AgentVoiceButtonProps) {
  const text = { ...defaultLabels, ...labels };
  const [consentPending, setConsentPending] = useState(false);
  const active = state !== "idle";

  function handleClick() {
    if (disabled || state === "stopping" || !supported) return;
    if (state === "starting") {
      void (onCancel ?? onStop)();
      return;
    }
    if (state === "listening") {
      void onStop();
      return;
    }
    if (consentMessage && !consentPending) {
      setConsentPending(true);
      return;
    }
    setConsentPending(false);
    void onStart();
  }

  const buttonLabel = !supported
    ? text.unsupported
    : state === "starting"
      ? text.starting
      : state === "stopping"
        ? text.stopping
        : state === "listening"
          ? text.stop
          : consentPending
            ? text.confirmConsent
            : text.start;

  return <span className={`av-agent-voice ${className ?? ""}`} data-voice-state={state}>
    <button
      type="button"
      className="av-agent-voice-button"
      disabled={disabled || state === "stopping" || !supported}
      aria-pressed={active}
      aria-label={buttonLabel}
      title={buttonLabel}
      onClick={handleClick}
      onKeyDown={(event) => {
        if (event.key === "Escape" && consentPending) setConsentPending(false);
      }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {active
          ? <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
          : <>
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0" />
            <line x1="12" y1="18" x2="12" y2="21" />
          </>}
      </svg>
    </button>
    {state === "starting" && <span className="av-agent-voice-status" role="status">{text.starting}</span>}
    {state === "listening" && <span className="av-agent-voice-status" role="status">{text.listening}</span>}
    {state === "stopping" && <span className="av-agent-voice-status" role="status">{text.stopping}</span>}
    {interimText && <span className="av-agent-voice-status av-agent-voice-interim" aria-live="polite">{interimText}</span>}
    {consentPending && consentMessage && <>
      <span className="av-agent-voice-status" role="status">{consentMessage}</span>
      <button type="button" className="av-agent-secondary av-agent-voice-cancel" onClick={() => setConsentPending(false)}>
        {text.cancel}
      </button>
    </>}
    {notice && !consentPending && <span className="av-agent-voice-status av-agent-voice-notice" role="alert">{notice}</span>}
  </span>;
}
