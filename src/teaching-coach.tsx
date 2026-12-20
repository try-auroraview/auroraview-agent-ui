"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useOverlayOcclusion } from "./overlay-context.js";

/* -------------------------------------------------------------------------- */
/* Standalone Host-Agnostic Global Teaching Agent & Dynamic Island Contracts  */
/* -------------------------------------------------------------------------- */

export type AgentTeachingMode = "observe" | "coach" | "assist";

export type AgentTeachingStatus =
  | "idle"
  | "guiding"
  | "correcting"
  | "assisting"
  | "completed"
  | "paused";

export type AgentTeachingSurface = "island" | "hud";

export type AgentTeachingPlacement =
  | "inline"
  | "top-center"
  | "bottom-left"
  | "bottom-right";

export interface AgentTeachingRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AgentTeachingStep {
  id: string;
  title: string;
  instruction: string;
  /** CSS selector in the current DOM to highlight with a click-through beacon ring. */
  targetSelector?: string;
  /** Explicit viewport/screen rect (enables standalone transparent OS/DCC overlays). */
  targetRect?: AgentTeachingRect | null;
  /** Short callout tag anchored next to the target beacon. */
  targetLabel?: string;
  /** Keycap sequence shown as tactile shortcut badges, e.g. `["Ctrl+Z", "E", "Z", "2", "Enter"]`. */
  shortcuts?: readonly string[];
  /** Whether the one-click "Do this step for me" handoff button is enabled (default true). */
  canAssist?: boolean;
  /** Auto-advance when the user clicks the matched DOM `targetSelector` (default true). */
  autoAdvanceOnClick?: boolean;
  /** Default correction hint when the user flags a mistake or stalls. */
  fallbackCorrection?: string;
}

export interface AgentTeachingCorrection {
  headline: string;
  detail: string;
  shortcuts?: readonly string[];
  stuckSeconds?: number;
}

export interface AgentTeachingFlow {
  id: string;
  title: string;
  appName?: string;
  companionName?: string;
  steps: readonly AgentTeachingStep[];
}

export interface AgentTeachingCoachLabels {
  modeObserve?: string;
  modeCoach?: string;
  modeAssist?: string;
  assistStep?: string;
  assistingStep?: string;
  undoAssist?: string;
  markDone?: string;
  nextStep?: string;
  prevStep?: string;
  restart?: string;
  close?: string;
  expand?: string;
  collapse?: string;
  stuckPrompt?: string;
  wrongMoveQuick?: string;
  askPlaceholder?: string;
  completedTitle?: string;
  completedHint?: string;
}

const DEFAULT_LABELS: Required<AgentTeachingCoachLabels> = {
  modeObserve: "Observe",
  modeCoach: "Coach",
  modeAssist: "Assist",
  assistStep: "Do this step",
  assistingStep: "Working…",
  undoAssist: "Undo handoff",
  markDone: "Done",
  nextStep: "Next",
  prevStep: "Back",
  restart: "Restart",
  close: "Exit",
  expand: "Expand",
  collapse: "Compact",
  stuckPrompt: "Stuck? Click Do this step and control returns to you.",
  wrongMoveQuick: "Made a mistake",
  askPlaceholder: "Ask coach or describe what happened…",
  completedTitle: "Walkthrough complete",
  completedHint: "All guided steps verified.",
};

/* -------------------------------------------------------------------------- */
/* State Hook: useTeachingCoach                                               */
/* -------------------------------------------------------------------------- */

export interface UseTeachingCoachOptions {
  initialActive?: boolean;
  initialMode?: AgentTeachingMode;
  /** Emit a gentle stuck hint after N idle seconds in `coach` mode (0 disables). */
  stallAfterSeconds?: number;
  onAssistStep?: (step: AgentTeachingStep, stepIndex: number) => void | Promise<void>;
  onUndoAssist?: (step: AgentTeachingStep, stepIndex: number) => void | Promise<void>;
  onStepChange?: (step: AgentTeachingStep, stepIndex: number) => void;
  onComplete?: (flow: AgentTeachingFlow) => void;
}

export interface UseTeachingCoachResult {
  flow: AgentTeachingFlow | null;
  active: boolean;
  mode: AgentTeachingMode;
  status: AgentTeachingStatus;
  stepIndex: number;
  currentStep: AgentTeachingStep | null;
  totalSteps: number;
  correction: AgentTeachingCorrection | null;
  canUndoAssist: boolean;
  completedStepIds: readonly string[];
  start: (nextFlow?: AgentTeachingFlow, startStepIndex?: number) => void;
  stop: () => void;
  restart: () => void;
  setMode: (mode: AgentTeachingMode) => void;
  nextStep: () => void;
  prevStep: () => void;
  goToStep: (index: number) => void;
  reportCorrection: (correction: AgentTeachingCorrection) => void;
  clearCorrection: () => void;
  triggerAssist: () => Promise<void>;
  undoAssist: () => Promise<void>;
}

export function useTeachingCoach(
  initialFlow: AgentTeachingFlow | null,
  options: UseTeachingCoachOptions = {},
): UseTeachingCoachResult {
  const {
    initialActive = false,
    initialMode = "coach",
    stallAfterSeconds = 0,
    onAssistStep,
    onUndoAssist,
    onStepChange,
    onComplete,
  } = options;

  const [flow, setFlow] = useState<AgentTeachingFlow | null>(initialFlow);
  const [active, setActive] = useState<boolean>(Boolean(initialActive && initialFlow));
  const [mode, setMode] = useState<AgentTeachingMode>(initialMode);
  const [status, setStatus] = useState<AgentTeachingStatus>(
    initialActive && initialFlow ? "guiding" : "idle",
  );
  const [stepIndex, setStepIndex] = useState(0);
  const [correction, setCorrection] = useState<AgentTeachingCorrection | null>(null);
  const [completedStepIds, setCompletedStepIds] = useState<string[]>([]);
  const [lastAssistedIndex, setLastAssistedIndex] = useState<number | null>(null);

  const totalSteps = flow?.steps.length ?? 0;
  const currentStep =
    flow && stepIndex >= 0 && stepIndex < flow.steps.length ? flow.steps[stepIndex]! : null;

  const start = useCallback(
    (nextFlow?: AgentTeachingFlow, startStepIndex = 0) => {
      const targetFlow = nextFlow ?? flow;
      if (!targetFlow || targetFlow.steps.length === 0) return;
      const clamped = Math.max(0, Math.min(targetFlow.steps.length - 1, startStepIndex));
      setFlow(targetFlow);
      setActive(true);
      setStepIndex(clamped);
      setCorrection(null);
      setCompletedStepIds([]);
      setLastAssistedIndex(null);
      setStatus("guiding");
      onStepChange?.(targetFlow.steps[clamped]!, clamped);
    },
    [flow, onStepChange],
  );

  const stop = useCallback(() => {
    setActive(false);
    setStatus("idle");
    setCorrection(null);
    setLastAssistedIndex(null);
  }, []);

  const restart = useCallback(() => {
    if (!flow) return;
    start(flow, 0);
  }, [flow, start]);

  const goToStep = useCallback(
    (index: number) => {
      if (!flow || flow.steps.length === 0) return;
      const clamped = Math.max(0, Math.min(flow.steps.length - 1, index));
      setStepIndex(clamped);
      setCorrection(null);
      setStatus("guiding");
      onStepChange?.(flow.steps[clamped]!, clamped);
    },
    [flow, onStepChange],
  );

  const nextStep = useCallback(() => {
    if (!flow || flow.steps.length === 0) return;
    const step = flow.steps[stepIndex];
    if (step) {
      setCompletedStepIds((prev) => (prev.includes(step.id) ? prev : [...prev, step.id]));
    }
    setCorrection(null);
    if (stepIndex + 1 >= flow.steps.length) {
      setStatus("completed");
      onComplete?.(flow);
      return;
    }
    const nextIdx = stepIndex + 1;
    setStepIndex(nextIdx);
    setStatus("guiding");
    onStepChange?.(flow.steps[nextIdx]!, nextIdx);
  }, [flow, stepIndex, onComplete, onStepChange]);

  const prevStep = useCallback(() => {
    if (!flow || stepIndex <= 0) return;
    const prevIdx = stepIndex - 1;
    setStepIndex(prevIdx);
    setCorrection(null);
    setStatus("guiding");
    onStepChange?.(flow.steps[prevIdx]!, prevIdx);
  }, [flow, stepIndex, onStepChange]);

  const reportCorrection = useCallback((nextCorrection: AgentTeachingCorrection) => {
    setCorrection(nextCorrection);
    setStatus("correcting");
  }, []);

  const clearCorrection = useCallback(() => {
    setCorrection(null);
    setStatus((prev) => (prev === "correcting" ? "guiding" : prev));
  }, []);

  const triggerAssist = useCallback(async () => {
    if (!flow || !currentStep || status === "assisting") return;
    setStatus("assisting");
    setCorrection(null);
    const assistedIdx = stepIndex;
    try {
      await onAssistStep?.(currentStep, assistedIdx);
      setLastAssistedIndex(assistedIdx);
      setCompletedStepIds((prev) =>
        prev.includes(currentStep.id) ? prev : [...prev, currentStep.id],
      );
      if (assistedIdx + 1 >= flow.steps.length) {
        setStatus("completed");
        onComplete?.(flow);
      } else {
        const nextIdx = assistedIdx + 1;
        setStepIndex(nextIdx);
        setStatus("guiding");
        onStepChange?.(flow.steps[nextIdx]!, nextIdx);
      }
    } catch (err) {
      setStatus("correcting");
      setCorrection({
        headline: "Assist paused",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }, [flow, currentStep, status, stepIndex, onAssistStep, onComplete, onStepChange]);

  const undoAssist = useCallback(async () => {
    if (!flow || lastAssistedIndex === null) return;
    const targetStep = flow.steps[lastAssistedIndex];
    if (!targetStep) return;
    await onUndoAssist?.(targetStep, lastAssistedIndex);
    setStepIndex(lastAssistedIndex);
    setCompletedStepIds((prev) => prev.filter((id) => id !== targetStep.id));
    setLastAssistedIndex(null);
    setCorrection(null);
    setStatus("guiding");
    onStepChange?.(targetStep, lastAssistedIndex);
  }, [flow, lastAssistedIndex, onUndoAssist, onStepChange]);

  // Optional gentle stall detector in coach mode
  useEffect(() => {
    if (!active || mode !== "coach" || status !== "guiding" || stallAfterSeconds <= 0 || !currentStep) {
      return;
    }
    const timer = setTimeout(() => {
      setCorrection((existing) =>
        existing ?? {
          headline: "Need a hand?",
          detail:
            currentStep.fallbackCorrection ||
            DEFAULT_LABELS.stuckPrompt,
          shortcuts: currentStep.shortcuts,
          stuckSeconds: stallAfterSeconds,
        },
      );
      setStatus("correcting");
    }, stallAfterSeconds * 1000);
    return () => clearTimeout(timer);
  }, [active, mode, status, stallAfterSeconds, currentStep]);

  return {
    flow,
    active,
    mode,
    status,
    stepIndex,
    currentStep,
    totalSteps,
    correction,
    canUndoAssist: lastAssistedIndex !== null,
    completedStepIds,
    start,
    stop,
    restart,
    setMode,
    nextStep,
    prevStep,
    goToStep,
    reportCorrection,
    clearCorrection,
    triggerAssist,
    undoAssist,
  };
}

/* -------------------------------------------------------------------------- */
/* Companion Emblem SVG (Host-Agnostic Default Avatar)                        */
/* -------------------------------------------------------------------------- */

function TeachingCompanionGlyph({ status }: { status: AgentTeachingStatus }) {
  const tone =
    status === "correcting"
      ? "#f59e0b"
      : status === "completed"
        ? "#10b981"
        : status === "assisting"
          ? "#38bdf8"
          : "currentColor";
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke={tone}
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="6" width="16" height="13" rx="4" />
      <circle cx="9.5" cy="12" r="1.2" fill={tone} stroke="none" />
      <circle cx="14.5" cy="12" r="1.2" fill={tone} stroke="none" />
      <path d="M12 2.5V6" />
      {status === "correcting" ? (
        <path d="M9.5 16c1.2-.8 3.8-.8 5 0" />
      ) : status === "completed" ? (
        <path d="M9 15.2c1.4 1.3 4.6 1.3 6 0" />
      ) : (
        <path d="M9.5 15.5h5" />
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 1. AgentTeachingSpotlight (Click-Through Target Ring & Callout)            */
/* -------------------------------------------------------------------------- */

export interface AgentTeachingSpotlightProps {
  active: boolean;
  step: AgentTeachingStep | null;
  stepIndex: number;
  totalSteps: number;
  status: AgentTeachingStatus;
  /** Subtle backdrop dim around the target cutout (default false for non-intrusive DCC/HUD use). */
  dimBackdrop?: boolean;
  /** Padding around the highlighted target in px (default 6). */
  padding?: number;
  /** Fired when the user actually clicks the matched DOM target element. */
  onTargetActivated?: (step: AgentTeachingStep) => void;
}

export function AgentTeachingSpotlight({
  active,
  step,
  stepIndex,
  totalSteps,
  status,
  dimBackdrop = false,
  padding = 6,
  onTargetActivated,
}: AgentTeachingSpotlightProps) {
  const [measuredRect, setMeasuredRect] = useState<AgentTeachingRect | null>(null);

  useEffect(() => {
    if (!active || !step) {
      setMeasuredRect(null);
      return;
    }

    if (step.targetRect) {
      setMeasuredRect(step.targetRect);
      return;
    }

    if (!step.targetSelector || typeof document === "undefined") {
      setMeasuredRect(null);
      return;
    }

    const selector = step.targetSelector;
    let rafId = 0;

    const measure = () => {
      try {
        const el = document.querySelector(selector);
        if (!el) {
          setMeasuredRect(null);
          return;
        }
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) {
          setMeasuredRect(null);
          return;
        }
        setMeasuredRect((prev) => {
          if (
            prev &&
            Math.abs(prev.x - r.left) < 0.5 &&
            Math.abs(prev.y - r.top) < 0.5 &&
            Math.abs(prev.width - r.width) < 0.5 &&
            Math.abs(prev.height - r.height) < 0.5
          ) {
            return prev;
          }
          return { x: r.left, y: r.top, width: r.width, height: r.height };
        });
      } catch {
        setMeasuredRect(null);
      }
    };

    const scheduleMeasure = () => {
      if (typeof window === "undefined") return;
      cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("resize", scheduleMeasure, { passive: true });
    window.addEventListener("scroll", scheduleMeasure, { passive: true, capture: true });

    let ro: ResizeObserver | null = null;
    try {
      const el = document.querySelector(selector);
      if (el && typeof ResizeObserver !== "undefined") {
        ro = new ResizeObserver(scheduleMeasure);
        // An inline coach or dock can move a fixed-size target by resizing its ancestors.
        for (let ancestor: Element | null = el; ancestor; ancestor = ancestor.parentElement)
          ro.observe(ancestor);
      }
    } catch {
      // ignore invalid selector
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", scheduleMeasure);
      window.removeEventListener("scroll", scheduleMeasure, { capture: true });
      ro?.disconnect();
    };
  }, [active, step]);

  // Listen in capture phase so clicking the real highlighted control auto-advances without blocking it.
  useEffect(() => {
    if (
      !active ||
      !step ||
      !step.targetSelector ||
      step.autoAdvanceOnClick === false ||
      !onTargetActivated ||
      typeof document === "undefined"
    ) {
      return;
    }
    const selector = step.targetSelector;
    const onCaptureClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      try {
        if (target.matches(selector) || target.closest(selector)) {
          onTargetActivated(step);
        }
      } catch {
        // ignore invalid selector
      }
    };
    document.addEventListener("click", onCaptureClick, true);
    return () => document.removeEventListener("click", onCaptureClick, true);
  }, [active, step, onTargetActivated]);

  if (!active || !step || !measuredRect || status === "completed") return null;

  const left = Math.max(2, measuredRect.x - padding);
  const top = Math.max(2, measuredRect.y - padding);
  const width = measuredRect.width + padding * 2;
  const height = measuredRect.height + padding * 2;
  const placeBelow = top < 44;

  return (
    <div
      className="av-teach-spotlight-layer"
      data-testid="agent-teaching-spotlight"
      data-status={status}
      aria-hidden="true"
    >
      <div
        className={`av-teach-spotlight-ring${dimBackdrop ? " is-dimmed" : ""}`}
        style={{
          left: `${left}px`,
          top: `${top}px`,
          width: `${width}px`,
          height: `${height}px`,
        }}
      >
        <span className="av-teach-spotlight-pulse" />
        <span
          className={`av-teach-spotlight-tag${placeBelow ? " is-below" : ""}`}
          data-testid="agent-teaching-spotlight-tag"
        >
          <span className="av-teach-spotlight-step">
            {stepIndex + 1}/{Math.max(1, totalSteps)}
          </span>
          <span>{step.targetLabel || step.title}</span>
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentTeachingIsland (Dynamic Island & Viewport HUD Surface)             */
/* -------------------------------------------------------------------------- */

export interface AgentTeachingIslandProps {
  active: boolean;
  flow: AgentTeachingFlow | null;
  step: AgentTeachingStep | null;
  stepIndex: number;
  totalSteps: number;
  mode: AgentTeachingMode;
  status: AgentTeachingStatus;
  correction?: AgentTeachingCorrection | null;
  canUndoAssist?: boolean;
  /** `"island"` renders a top-center morphing Dynamic Island; `"hud"` renders a corner companion card. */
  surface?: AgentTeachingSurface;
  placement?: AgentTeachingPlacement;
  defaultExpanded?: boolean;
  avatar?: ReactNode;
  labels?: AgentTeachingCoachLabels;
  onModeChange?: (mode: AgentTeachingMode) => void;
  onAssistStep?: () => void | Promise<void>;
  onUndoAssist?: () => void | Promise<void>;
  onNextStep?: () => void;
  onPrevStep?: () => void;
  onRestart?: () => void;
  onClose?: () => void;
  onReportMistake?: () => void;
  onDismissCorrection?: () => void;
  onAskCoach?: (message: string) => void | Promise<void>;
  className?: string;
}

export function AgentTeachingIsland({
  active,
  flow,
  step,
  stepIndex,
  totalSteps,
  mode,
  status,
  correction = null,
  canUndoAssist = false,
  surface = "island",
  placement = surface === "island" ? "top-center" : "bottom-left",
  defaultExpanded = true,
  avatar,
  labels: rawLabels,
  onModeChange,
  onAssistStep,
  onUndoAssist,
  onNextStep,
  onPrevStep,
  onRestart,
  onClose,
  onReportMistake,
  onDismissCorrection,
  onAskCoach,
  className,
}: AgentTeachingIslandProps) {
  const L = useMemo(() => ({ ...DEFAULT_LABELS, ...rawLabels }), [rawLabels]);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [askDraft, setAskDraft] = useState("");
  const [askOpen, setAskOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useOverlayOcclusion(active && expanded && placement !== "inline");

  // Auto-expand when a correction arrives or teaching finishes
  useEffect(() => {
    if (status === "correcting" || status === "completed") {
      setExpanded(true);
    }
  }, [status]);

  // Escape collapses island to compact pill (never abruptly exits flow)
  useEffect(() => {
    if (!active || !expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.isComposing && !e.defaultPrevented &&
          (placement !== "inline" || (e.target instanceof Node && rootRef.current?.contains(e.target)))) {
        if (rootRef.current?.contains(document.activeElement))
          rootRef.current.querySelector<HTMLButtonElement>(".av-teach-identity")?.focus();
        setExpanded(false);
        setAskOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, expanded, placement]);

  if (!active || !flow) return null;

  const companion = flow.companionName || "Coach";
  const shortcuts = correction?.shortcuts ?? step?.shortcuts ?? [];
  const canAssist = step?.canAssist !== false && Boolean(onAssistStep);
  const isAssisting = status === "assisting";
  const isCorrecting = status === "correcting" && Boolean(correction);
  const isCompleted = status === "completed";

  const handleAskSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = askDraft.trim();
    if (!trimmed || !onAskCoach) return;
    setAskDraft("");
    setAskOpen(false);
    void onAskCoach(trimmed);
  };

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label={`${companion} · ${flow.title}`}
      aria-live="polite"
      data-testid="agent-teaching-island"
      data-surface={surface}
      data-placement={placement}
      data-state={status}
      data-expanded={expanded ? "true" : "false"}
      className={`av-teach-root av-teach-surface-${surface} av-teach-place-${placement}${expanded ? " is-expanded" : " is-compact"}${className ? ` ${className}` : ""}`}
    >
      {/* Compact Dynamic Island Pill Header (always visible) */}
      <div className="av-teach-bar">
        <button
          type="button"
          className="av-teach-identity"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={`${expanded ? L.collapse : L.expand} · ${step?.title ?? flow.title}`}
          title={expanded ? L.collapse : L.expand}
        >
          <span className="av-teach-avatar" data-status={status}>
            {avatar ?? <TeachingCompanionGlyph status={status} />}
          </span>
          <span className="av-teach-meta">
            <span className="av-teach-name">{companion}</span>
            {isCorrecting && correction ? (
              <span className="av-teach-alert-pill" data-testid="agent-teaching-correction-badge">
                {correction.headline}
              </span>
            ) : isCompleted ? (
              <span className="av-teach-done-pill">{L.completedTitle}</span>
            ) : (
              <span className="av-teach-step-pill" data-testid="agent-teaching-step-counter">
                {stepIndex + 1}/{Math.max(1, totalSteps)}
              </span>
            )}
          </span>
          {!expanded && step && !isCompleted && (
            <span className="av-teach-compact-title">{step.title}</span>
          )}
        </button>

        <div className="av-teach-bar-actions">
          {!isCompleted && canAssist && (
            <button
              type="button"
              data-testid="agent-teaching-assist-btn"
              className="av-teach-assist-btn"
              disabled={isAssisting}
              onClick={() => void onAssistStep?.()}
              aria-label={isAssisting ? L.assistingStep : L.assistStep}
              title={isAssisting ? L.assistingStep : L.assistStep}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
              </svg>
              <span>{isAssisting ? L.assistingStep : L.assistStep}</span>
            </button>
          )}
          {canUndoAssist && onUndoAssist && (
            <button
              type="button"
              data-testid="agent-teaching-undo-btn"
              className="av-teach-icon-btn"
              onClick={() => void onUndoAssist()}
              title={L.undoAssist}
              aria-label={L.undoAssist}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 7v6h6" />
                <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
              </svg>
            </button>
          )}
          <button
            type="button"
            className="av-teach-icon-btn"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? L.collapse : L.expand}
            title={expanded ? L.collapse : L.expand}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {expanded ? <path d="m18 15-6-6-6 6" /> : <path d="m6 9 6 6 6-6" />}
            </svg>
          </button>
          {onClose && (
            <button
              type="button"
              data-testid="agent-teaching-close-btn"
              className="av-teach-icon-btn"
              onClick={onClose}
              aria-label={L.close}
              title={L.close}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Expanded Dynamic Island / HUD Body */}
      {expanded && (
        <div className="av-teach-body">
          {/* Segmented step progress rail */}
          {totalSteps > 1 && (
            <div className="av-teach-progress" aria-hidden="true">
              {flow.steps.map((s, idx) => (
                <span
                  key={s.id}
                  className={`av-teach-progress-seg${
                    isCompleted || idx < stepIndex
                      ? " is-done"
                      : idx === stepIndex
                        ? " is-current"
                        : ""
                  }`}
                />
              ))}
            </div>
          )}

          {isCompleted ? (
            <div className="av-teach-complete-box" data-testid="agent-teaching-completed">
              <div className="av-teach-complete-title">{L.completedTitle}</div>
              <div className="av-teach-complete-hint">
                {flow.title} · {L.completedHint}
              </div>
              <div className="av-teach-footer">
                {onRestart && (
                  <button type="button" className="av-teach-chip-btn" onClick={onRestart}>
                    {L.restart}
                  </button>
                )}
                {onClose && (
                  <button
                    type="button"
                    className="av-teach-chip-btn is-primary"
                    onClick={onClose}
                  >
                    {L.close}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Correction Banner (amber warning matching viewport coach HUD) */}
              {isCorrecting && correction ? (
                <div className="av-teach-correction" data-testid="agent-teaching-correction-box">
                  <div className="av-teach-correction-head">
                    <span>{correction.headline}</span>
                    {onDismissCorrection && (
                      <button
                        type="button"
                        className="av-teach-link-btn"
                        onClick={onDismissCorrection}
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <p className="av-teach-correction-detail">{correction.detail}</p>
                </div>
              ) : (
                step && (
                  <div className="av-teach-step-copy">
                    <div className="av-teach-step-title">
                      {flow.appName && <span className="av-teach-app-tag">{flow.appName}</span>}
                      <span>{step.title}</span>
                    </div>
                    <p className="av-teach-step-desc">{step.instruction}</p>
                  </div>
                )
              )}

              {/* Tactile Shortcut Keycaps Sequence (e.g. Ctrl+Z -> E -> Z -> 2 -> Enter) */}
              {shortcuts.length > 0 && (
                <div className="av-teach-shortcuts" data-testid="agent-teaching-shortcuts">
                  {shortcuts.map((key, idx) => (
                    <span key={`${key}-${idx}`} className="av-teach-shortcut-item">
                      {idx > 0 && (
                        <span className="av-teach-shortcut-arrow" aria-hidden="true">
                          →
                        </span>
                      )}
                      <kbd className="av-teach-kbd">{key}</kbd>
                    </span>
                  ))}
                </div>
              )}

              {/* Optional Natural-Language Quick Input */}
              {askOpen && onAskCoach && (
                <form className="av-teach-ask-form" onSubmit={handleAskSubmit}>
                  <input
                    type="text"
                    className="av-teach-ask-input"
                    value={askDraft}
                    onChange={(e) => setAskDraft(e.target.value)}
                    placeholder={L.askPlaceholder}
                    autoFocus
                  />
                  <button type="submit" className="av-teach-chip-btn is-primary">
                    ↵
                  </button>
                </form>
              )}

              {/* Compact Footer: Mode Switcher + Step Nav + Mistake / Ask */}
              <div className="av-teach-footer">
                {onModeChange && (
                  <div className="av-teach-mode-seg" role="group" aria-label="Teaching mode">
                    {(["observe", "coach", "assist"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        data-testid={`agent-teaching-mode-${m}`}
                        className={`av-teach-mode-btn${mode === m ? " is-active" : ""}`}
                        onClick={() => onModeChange(m)}
                      >
                        {m === "observe"
                          ? L.modeObserve
                          : m === "coach"
                            ? L.modeCoach
                            : L.modeAssist}
                      </button>
                    ))}
                  </div>
                )}

                <div className="av-teach-nav-group">
                  {onReportMistake && !isCorrecting && (
                    <button
                      type="button"
                      data-testid="agent-teaching-mistake-btn"
                      className="av-teach-chip-btn"
                      onClick={onReportMistake}
                      title={L.wrongMoveQuick}
                    >
                      ?
                    </button>
                  )}
                  {onAskCoach && (
                    <button
                      type="button"
                      data-testid="agent-teaching-ask-toggle"
                      className="av-teach-chip-btn"
                      onClick={() => setAskOpen((v) => !v)}
                      title={L.askPlaceholder}
                    >
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                        <line x1="12" y1="19" x2="12" y2="22" />
                      </svg>
                    </button>
                  )}
                  {onPrevStep && stepIndex > 0 && (
                    <button
                      type="button"
                      className="av-teach-chip-btn"
                      onClick={onPrevStep}
                      aria-label={L.prevStep}
                    >
                      ‹
                    </button>
                  )}
                  {onNextStep && (
                    <button
                      type="button"
                      data-testid="agent-teaching-next-btn"
                      className="av-teach-chip-btn is-primary"
                      onClick={onNextStep}
                    >
                      {stepIndex + 1 >= totalSteps ? L.markDone : L.nextStep}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentTeachingCoachOverlay (Unified Spotlight + Dynamic Island / HUD)    */
/* -------------------------------------------------------------------------- */

export interface AgentTeachingCoachOverlayProps
  extends Omit<
    AgentTeachingIslandProps,
    "step" | "stepIndex" | "totalSteps" | "mode" | "status" | "correction" | "canUndoAssist"
  > {
  coach: UseTeachingCoachResult;
  dimBackdrop?: boolean;
  spotlightPadding?: number;
}

export function AgentTeachingCoachOverlay({
  coach,
  dimBackdrop = false,
  spotlightPadding = 6,
  ...islandProps
}: AgentTeachingCoachOverlayProps) {
  return (
    <>
      <AgentTeachingSpotlight
        active={coach.active}
        step={coach.currentStep}
        stepIndex={coach.stepIndex}
        totalSteps={coach.totalSteps}
        status={coach.status}
        dimBackdrop={dimBackdrop}
        padding={spotlightPadding}
        onTargetActivated={() => coach.nextStep()}
      />
      <AgentTeachingIsland
        {...islandProps}
        active={coach.active}
        flow={coach.flow}
        step={coach.currentStep}
        stepIndex={coach.stepIndex}
        totalSteps={coach.totalSteps}
        mode={coach.mode}
        status={coach.status}
        correction={coach.correction}
        canUndoAssist={coach.canUndoAssist}
        onModeChange={islandProps.onModeChange ?? coach.setMode}
        onAssistStep={islandProps.onAssistStep ?? coach.triggerAssist}
        onUndoAssist={islandProps.onUndoAssist ?? coach.undoAssist}
        onNextStep={islandProps.onNextStep ?? coach.nextStep}
        onPrevStep={islandProps.onPrevStep ?? coach.prevStep}
        onRestart={islandProps.onRestart ?? coach.restart}
        onClose={islandProps.onClose ?? coach.stop}
        onDismissCorrection={islandProps.onDismissCorrection ?? coach.clearCorrection}
        onReportMistake={
          islandProps.onReportMistake ??
          (() => {
            if (!coach.currentStep) return;
            coach.reportCorrection({
              headline: "Check this step",
              detail:
                coach.currentStep.fallbackCorrection ||
                "Undo the last action and follow the highlighted control or shortcuts.",
              shortcuts: coach.currentStep.shortcuts,
            });
          })
        }
      />
    </>
  );
}
