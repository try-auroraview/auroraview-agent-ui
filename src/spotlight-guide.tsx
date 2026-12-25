"use client";

import { useEffect, useState } from "react";

export interface AgentSpotlightStep {
  id: string;
  /** Matches `[data-guide="<anchor>"]` in the active document. */
  anchor: string;
  title: string;
  body: string;
}

export interface AgentSpotlightGuideProps {
  steps: readonly AgentSpotlightStep[];
  activeIndex: number | null;
  onStepChange: (index: number | null) => void;
  onDismiss?: () => void;
  labels?: Partial<{ back: string; next: string; done: string; skip: string; stepOf: (c: number, t: number) => string }>;
  className?: string;
}

interface AnchorBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

function findGuideAnchor(name: string): Element | null {
  for (const element of document.querySelectorAll("[data-guide]")) {
    if (element.getAttribute("data-guide") === name) return element;
  }
  return null;
}

function useAnchorBox(anchor: string | null): AnchorBox | null {
  const [box, setBox] = useState<AnchorBox | null>(null);
  useEffect(() => {
    setBox(null);
    if (!anchor || typeof document === "undefined") return;
    const names = anchor.split(/\s+/).filter(Boolean);
    let target: Element | null = null;
    let rafId = 0;

    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => schedule()) : null;

    function measure() {
      if (!target || !target.isConnected) {
        setBox(null);
        return;
      }
      const rect = target.getBoundingClientRect();
      setBox((previous) => (
        previous && previous.left === rect.left && previous.top === rect.top
          && previous.width === rect.width && previous.height === rect.height
          ? previous
          : { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
      ));
    }

    function locate() {
      rafId = 0;
      const found = names.map(findGuideAnchor).find(Boolean) ?? null;
      if (found !== target) {
        if (target && resizeObserver) resizeObserver.unobserve(target);
        target = found;
        if (found) {
          resizeObserver?.observe(found);
          if (typeof found.scrollIntoView === "function") {
            const tall = found.getBoundingClientRect().height > (window.innerHeight || 720) * 0.6;
            found.scrollIntoView({ block: tall ? "start" : "center", behavior: "smooth" });
          }
        }
      }
      measure();
    }

    function schedule() {
      if (!rafId) rafId = requestAnimationFrame(locate);
    }

    locate();
    const mutations = typeof MutationObserver !== "undefined" ? new MutationObserver(schedule) : null;
    mutations?.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", measure);
    document.addEventListener("scroll", measure, true);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      mutations?.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener("resize", measure);
      document.removeEventListener("scroll", measure, true);
    };
  }, [anchor]);

  return box;
}

/** Declarative non-blocking walkthrough overlay tracking `[data-guide]` elements. */
export function AgentSpotlightGuide({
  steps, activeIndex, onStepChange, onDismiss, labels: overrides, className,
}: AgentSpotlightGuideProps) {
  const valid = activeIndex !== null && activeIndex >= 0 && activeIndex < steps.length;
  const step = valid ? steps[activeIndex] : null;
  const box = useAnchorBox(step?.anchor ?? null);
  const labels = {
    back: "Back",
    next: "Next",
    done: "Done",
    skip: "Skip",
    stepOf: (c: number, t: number) => `${c} / ${t}`,
    ...overrides,
  };

  useEffect(() => {
    if (!valid) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onStepChange(null);
        onDismiss?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [valid, onStepChange, onDismiss]);

  if (!step || activeIndex === null) return null;

  const isFirst = activeIndex === 0;
  const isLast = activeIndex === steps.length - 1;
  const pad = 6;
  const ringStyle = box ? {
    left: Math.max(0, box.left - pad),
    top: Math.max(0, box.top - pad),
    width: box.width + pad * 2,
    height: box.height + pad * 2,
  } : undefined;

  const close = () => {
    onStepChange(null);
    onDismiss?.();
  };

  return <div className={["av-agent-guide-layer", className].filter(Boolean).join(" ")} role="dialog"
    aria-modal="false" aria-label={step.title}>
    {ringStyle && <div className="av-agent-guide-ring" style={ringStyle} aria-hidden="true" />}
    <div className="av-agent-guide-card">
      <header className="av-agent-guide-head">
        <strong>{step.title}</strong>
        <span>{labels.stepOf(activeIndex + 1, steps.length)}</span>
      </header>
      <p>{step.body}</p>
      <footer className="av-agent-guide-actions">
        <button type="button" onClick={close}>{labels.skip}</button>
        <span className="av-agent-guide-spacer" />
        {!isFirst && (
          <button type="button" onClick={() => onStepChange(activeIndex - 1)}>{labels.back}</button>
        )}
        <button type="button" data-primary="true"
          onClick={() => (isLast ? close() : onStepChange(activeIndex + 1))}>
          {isLast ? labels.done : labels.next}
        </button>
      </footer>
    </div>
  </div>;
}
