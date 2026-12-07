"use client";

import { lazy, Suspense, useState, type ReactNode } from "react";

const Markdown = lazy(() => import("@lobehub/streamdown").then(({ Streamdown }) => ({ default: Streamdown })));

export type AgentMarkdownMode = "preview" | "source" | "split";

export interface AgentMarkdownSurfaceLabels {
  preview: string;
  source: string;
  split: string;
  save: string;
  saving: string;
  copy: string;
  copied: string;
  editorLabel: string;
  empty: string;
}

const defaultLabels: AgentMarkdownSurfaceLabels = {
  preview: "Preview",
  source: "Source",
  split: "Split",
  save: "Save",
  saving: "Saving…",
  copy: "Copy",
  copied: "Copied",
  editorLabel: "Markdown source",
  empty: "Nothing to preview",
};

export interface AgentMarkdownSurfaceProps {
  title?: string;
  path?: string;
  value: string;
  mode?: AgentMarkdownMode;
  defaultMode?: AgentMarkdownMode;
  onModeChange?: (mode: AgentMarkdownMode) => void;
  readOnly?: boolean;
  dirty?: boolean;
  saving?: boolean;
  onChange?: (value: string) => void;
  onSave?: (value: string) => void | Promise<void>;
  onCopy?: (value: string) => void | Promise<void>;
  actions?: ReactNode;
  labels?: Partial<AgentMarkdownSurfaceLabels>;
  className?: string;
}

export function AgentMarkdownSurface({
  title,
  path,
  value,
  mode,
  defaultMode = "preview",
  onModeChange,
  readOnly = true,
  dirty = false,
  saving = false,
  onChange,
  onSave,
  onCopy,
  actions,
  labels,
  className,
}: AgentMarkdownSurfaceProps) {
  const text = { ...defaultLabels, ...labels };
  const [internalMode, setInternalMode] = useState<AgentMarkdownMode>(defaultMode);
  const [copied, setCopied] = useState(false);
  const activeMode: AgentMarkdownMode = readOnly && (mode ?? internalMode) === "split"
    ? "preview"
    : (mode ?? internalMode);

  function setMode(next: AgentMarkdownMode) {
    setInternalMode(next);
    onModeChange?.(next);
  }

  async function handleCopy() {
    if (onCopy) {
      await onCopy(value);
    } else if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  const modes: AgentMarkdownMode[] = readOnly ? ["preview", "source"] : ["preview", "split", "source"];

  return <section className={`av-agent-markdown-surface ${className ?? ""}`} data-mode={activeMode}>
    <header className="av-agent-surface-header">
      <div className="av-agent-surface-title-group">
        {title && <h3 className="av-agent-surface-title" title={title}>{title}</h3>}
        {path && <small className="av-agent-surface-subtitle" title={path}>{path}</small>}
        {dirty && <span className="av-agent-surface-dirty" aria-hidden="true">●</span>}
      </div>
      <div className="av-agent-surface-actions">
        <div className="av-agent-segmented" role="group">
          {modes.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={activeMode === item}
              onClick={() => setMode(item)}
            >
              {text[item]}
            </button>
          ))}
        </div>
        <button type="button" className="av-agent-secondary" onClick={() => void handleCopy()}>
          {copied ? text.copied : text.copy}
        </button>
        {!readOnly && onSave && (
          <button
            type="button"
            className="av-agent-secondary"
            disabled={saving || !dirty}
            onClick={() => void onSave(value)}
          >
            {saving ? text.saving : text.save}
          </button>
        )}
        {actions}
      </div>
    </header>
    <div className="av-agent-markdown-body" data-mode={activeMode}>
      {(activeMode === "source" || activeMode === "split") && (
        <textarea
          className="av-agent-markdown-editor"
          aria-label={text.editorLabel}
          value={value}
          readOnly={readOnly}
          onChange={(event) => onChange?.(event.target.value)}
          spellCheck={false}
        />
      )}
      {(activeMode === "preview" || activeMode === "split") && (
        <div className="av-agent-markdown-preview av-agent-reply">
          {value.trim()
            ? <Suspense fallback={<pre>{value}</pre>}><Markdown content={value} /></Suspense>
            : <p className="av-agent-session-empty">{text.empty}</p>}
        </div>
      )}
    </div>
  </section>;
}
