"use client";

import type { ReactNode } from "react";

export interface AgentArtifactVersion {
  id: string;
  label: string;
  createdAt?: Date;
}

export interface AgentArtifactSurfaceLabels {
  version: string;
  openExternal: string;
  copyLink: string;
  empty: string;
  blockedOrigin: string;
  frameTitle: string;
}

const defaultLabels: AgentArtifactSurfaceLabels = {
  version: "Version",
  openExternal: "Open",
  copyLink: "Copy link",
  empty: "No artifact selected",
  blockedOrigin: "Artifact origin is not permitted by this host.",
  frameTitle: "Artifact preview",
};

export interface AgentArtifactSurfaceProps {
  title?: string;
  description?: string;
  versions?: readonly AgentArtifactVersion[];
  activeVersionId?: string;
  onSelectVersion?: (versionId: string) => void;
  /** Sandboxed inline HTML document rendered via iframe srcDoc. */
  html?: string;
  /** Remote artifact URL rendered only when its origin is in allowedOrigins. */
  srcUrl?: string;
  allowedOrigins?: readonly string[];
  sandbox?: string;
  onOpenExternal?: (url: string) => void;
  onCopyLink?: (url: string) => void;
  actions?: ReactNode;
  emptyState?: ReactNode;
  labels?: Partial<AgentArtifactSurfaceLabels>;
  className?: string;
}

function isAllowedArtifactUrl(raw: string, allowedOrigins?: readonly string[]): boolean {
  if (!allowedOrigins?.length) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    return allowedOrigins.includes(parsed.origin);
  } catch {
    return false;
  }
}

export function AgentArtifactSurface({
  title,
  description,
  versions,
  activeVersionId,
  onSelectVersion,
  html,
  srcUrl,
  allowedOrigins,
  sandbox = "allow-scripts",
  onOpenExternal,
  onCopyLink,
  actions,
  emptyState,
  labels,
  className,
}: AgentArtifactSurfaceProps) {
  const text = { ...defaultLabels, ...labels };
  const safeUrl = srcUrl && isAllowedArtifactUrl(srcUrl, allowedOrigins) ? srcUrl : undefined;
  const blockedUrl = Boolean(srcUrl && !safeUrl && !html);
  const hasContent = Boolean(html || safeUrl);

  return <section className={`av-agent-artifact-surface ${className ?? ""}`}>
    <header className="av-agent-surface-header">
      <div className="av-agent-surface-title-group">
        {title && <h3 className="av-agent-surface-title" title={title}>{title}</h3>}
        {description && <small className="av-agent-surface-subtitle" title={description}>{description}</small>}
      </div>
      <div className="av-agent-surface-actions">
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
    <div className="av-agent-artifact-stage">
      {html !== undefined
        ? <iframe
          className="av-agent-artifact-frame"
          title={title ?? text.frameTitle}
          sandbox={sandbox}
          srcDoc={html}
        />
        : safeUrl
          ? <iframe
            className="av-agent-artifact-frame"
            title={title ?? text.frameTitle}
            sandbox={sandbox}
            src={safeUrl}
            referrerPolicy="no-referrer"
          />
          : blockedUrl
            ? <p className="av-agent-session-empty" role="alert">{text.blockedOrigin}</p>
            : <div className="av-agent-preview-empty">{emptyState ?? text.empty}</div>}
    </div>
    {!hasContent && null}
  </section>;
}
