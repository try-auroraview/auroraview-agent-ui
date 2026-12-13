"use client";

import { useState, type FormEvent, type ReactNode } from "react";

export interface AgentArtifactVersion {
  id: string;
  label: string;
  createdAt?: Date;
}

export type AgentArtifactReviewStatus = "open" | "approved" | "changes_requested";

export interface AgentArtifactSurfaceLabels {
  version: string;
  preview: string;
  source: string;
  feedback: string;
  feedbackPlaceholder: string;
  sendFeedback: string;
  cancelFeedback: string;
  openExternal: string;
  copyLink: string;
  empty: string;
  blockedOrigin: string;
  frameTitle: string;
  statusOpen: string;
  statusApproved: string;
  statusChangesRequested: string;
}

const defaultLabels: AgentArtifactSurfaceLabels = {
  version: "Version",
  preview: "Preview",
  source: "Source",
  feedback: "Feedback",
  feedbackPlaceholder: "Add review feedback…",
  sendFeedback: "Send",
  cancelFeedback: "Cancel",
  openExternal: "Open",
  copyLink: "Copy link",
  empty: "No artifact selected",
  blockedOrigin: "Artifact origin is not permitted by this host.",
  frameTitle: "Artifact preview",
  statusOpen: "Open",
  statusApproved: "Approved",
  statusChangesRequested: "Changes requested",
};

export interface AgentArtifactSurfaceProps {
  title?: string;
  description?: string;
  versions?: readonly AgentArtifactVersion[];
  activeVersionId?: string;
  onSelectVersion?: (versionId: string) => void;
  reviewStatus?: AgentArtifactReviewStatus;
  /** Sandboxed inline HTML document rendered via iframe srcDoc. */
  html?: string;
  /** Optional explicit source code shown in Source view (defaults to `html`). */
  sourceCode?: string;
  sourceLanguage?: string;
  /** Remote artifact URL rendered ONLY when its origin is explicitly listed in `allowedOrigins`. */
  srcUrl?: string;
  allowedOrigins?: readonly string[];
  sandbox?: string;
  showSourceToggle?: boolean;
  defaultViewMode?: "preview" | "source";
  onSendFeedback?: (feedback: string) => void;
  onOpenExternal?: (url: string) => void;
  onCopyLink?: (url: string) => void;
  actions?: ReactNode;
  emptyState?: ReactNode;
  labels?: Partial<AgentArtifactSurfaceLabels>;
  className?: string;
}

/** Validates that a remote artifact URL is HTTP(S) and its exact origin appears in `allowedOrigins`. */
export function isAllowedArtifactUrl(raw: string, allowedOrigins?: readonly string[]): boolean {
  if (!allowedOrigins?.length) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const allowedSet = new Set<string>();
    for (const candidate of allowedOrigins) {
      try {
        const originUrl = new URL(candidate);
        if (originUrl.protocol === "http:" || originUrl.protocol === "https:") {
          allowedSet.add(originUrl.origin);
        }
      } catch {
        // Ignore malformed allowlist entries.
      }
    }
    return allowedSet.has(parsed.origin);
  } catch {
    return false;
  }
}

function reviewStatusText(status: AgentArtifactReviewStatus, text: AgentArtifactSurfaceLabels): string {
  switch (status) {
    case "approved":
      return text.statusApproved;
    case "changes_requested":
      return text.statusChangesRequested;
    default:
      return text.statusOpen;
  }
}

/** Sandboxed HTML/remote artifact viewer with source inspector, versioning, and inline review feedback. */
export function AgentArtifactSurface({
  title,
  description,
  versions,
  activeVersionId,
  onSelectVersion,
  reviewStatus,
  html,
  sourceCode,
  sourceLanguage,
  srcUrl,
  allowedOrigins,
  sandbox = "allow-scripts",
  showSourceToggle,
  defaultViewMode,
  onSendFeedback,
  onOpenExternal,
  onCopyLink,
  actions,
  emptyState,
  labels,
  className,
}: AgentArtifactSurfaceProps) {
  const text = { ...defaultLabels, ...labels };
  const safeUrl = srcUrl && isAllowedArtifactUrl(srcUrl, allowedOrigins) ? srcUrl : undefined;
  const blockedUrl = Boolean(srcUrl && !safeUrl && html === undefined);
  const sourceText = sourceCode ?? html;
  const hasPreview = html !== undefined || Boolean(safeUrl);
  const canToggleSource = (showSourceToggle ?? sourceText !== undefined) && sourceText !== undefined;

  const [viewMode, setViewMode] = useState<"preview" | "source">(
    defaultViewMode ?? (!hasPreview && sourceText !== undefined ? "source" : "preview"),
  );
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackDraft, setFeedbackDraft] = useState("");

  const effectiveMode: "preview" | "source" =
    viewMode === "source" && sourceText !== undefined ? "source" : "preview";

  function handleFeedbackSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = feedbackDraft.trim();
    if (!trimmed || !onSendFeedback) return;
    onSendFeedback(trimmed);
    setFeedbackDraft("");
    setFeedbackOpen(false);
  }

  return (
    <section
      className={["av-agent-artifact-surface", className].filter(Boolean).join(" ")}
      data-view-mode={effectiveMode}
    >
      <header className="av-agent-surface-header">
        <div className="av-agent-surface-title-group">
          {title && <h3 className="av-agent-surface-title" title={title}>{title}</h3>}
          {reviewStatus && (
            <span
              className="av-agent-artifact-status"
              data-review-status={reviewStatus}
              role="status"
            >
              {reviewStatusText(reviewStatus, text)}
            </span>
          )}
          {description && (
            <small className="av-agent-surface-subtitle" title={description}>{description}</small>
          )}
        </div>

        <div className="av-agent-surface-actions">
          {canToggleSource && (
            <div className="av-agent-segmented" role="group" aria-label={title ?? text.frameTitle}>
              <button
                type="button"
                aria-pressed={effectiveMode === "preview"}
                onClick={() => setViewMode("preview")}
              >
                {text.preview}
              </button>
              <button
                type="button"
                aria-pressed={effectiveMode === "source"}
                onClick={() => setViewMode("source")}
              >
                {text.source}
              </button>
            </div>
          )}

          {versions && versions.length > 0 && onSelectVersion && (
            <select
              className="av-agent-artifact-version"
              aria-label={text.version}
              value={activeVersionId ?? versions[0].id}
              onChange={(event) => onSelectVersion(event.target.value)}
            >
              {versions.map((version) => (
                <option key={version.id} value={version.id}>{version.label}</option>
              ))}
            </select>
          )}

          {onSendFeedback && (
            <button
              type="button"
              className="av-agent-secondary av-agent-artifact-feedback-toggle"
              aria-expanded={feedbackOpen}
              onClick={() => setFeedbackOpen((open) => !open)}
            >
              {text.feedback}
            </button>
          )}

          {safeUrl && onCopyLink && (
            <button type="button" className="av-agent-secondary" onClick={() => onCopyLink(safeUrl)}>
              {text.copyLink}
            </button>
          )}

          {safeUrl && onOpenExternal && (
            <button type="button" className="av-agent-secondary" onClick={() => onOpenExternal(safeUrl)}>
              {text.openExternal}
            </button>
          )}

          {actions}
        </div>
      </header>

      {feedbackOpen && onSendFeedback && (
        <form className="av-agent-artifact-feedback" onSubmit={handleFeedbackSubmit}>
          <input
            type="text"
            className="av-agent-artifact-feedback-input"
            value={feedbackDraft}
            onChange={(event) => setFeedbackDraft(event.target.value)}
            placeholder={text.feedbackPlaceholder}
            aria-label={text.feedbackPlaceholder}
          />
          <button
            type="submit"
            className="av-agent-artifact-feedback-submit"
            disabled={!feedbackDraft.trim()}
          >
            {text.sendFeedback}
          </button>
          <button
            type="button"
            className="av-agent-secondary"
            onClick={() => {
              setFeedbackOpen(false);
              setFeedbackDraft("");
            }}
          >
            {text.cancelFeedback}
          </button>
        </form>
      )}

      <div className="av-agent-artifact-stage">
        {effectiveMode === "source" && sourceText !== undefined ? (
          <div className="av-agent-artifact-source-wrap">
            {sourceLanguage && <div className="av-agent-artifact-source-lang">{sourceLanguage}</div>}
            <pre className="av-agent-artifact-source">
              <code>{sourceText}</code>
            </pre>
          </div>
        ) : html !== undefined ? (
          <iframe
            className="av-agent-artifact-frame"
            title={title ?? text.frameTitle}
            sandbox={sandbox}
            srcDoc={html}
          />
        ) : safeUrl ? (
          <iframe
            className="av-agent-artifact-frame"
            title={title ?? text.frameTitle}
            sandbox={sandbox}
            src={safeUrl}
            referrerPolicy="no-referrer"
          />
        ) : blockedUrl ? (
          <p className="av-agent-artifact-blocked" role="alert">{text.blockedOrigin}</p>
        ) : (
          <div className="av-agent-preview-empty">{emptyState ?? text.empty}</div>
        )}
      </div>
    </section>
  );
}
