"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ReadResourceRequest, ReadResourceResult } from "@modelcontextprotocol/sdk/types.js";
import type { AppBridge } from "@modelcontextprotocol/ext-apps/app-bridge";
import { AgentDiffPreview, AgentToolCard } from "./activity.js";
import { AgentApprovalCard } from "./approval.js";
import type { AgentApprovalDecision } from "./approval-model.js";
import { AgentAttachmentList } from "./attachment.js";
import { formatDuration } from "./format.js";
import { AgentMcpApp } from "./mcp-app.js";
import { AgentAlertBanner } from "./navigation-feedback.js";
import { useConversationScroll } from "./performance.js";
import { AgentPresenceStatus } from "./presence.js";
import { AgentSessionTimeline } from "./session-timeline.js";
import { AgentBadge } from "./ui-primitives.js";
import {
  authorizeMcpToolCall,
  isSafeTranscriptUrl,
  projectTranscriptTimeline,
  type AgentTranscriptAttachmentItem,
  type AgentTranscriptBlock,
  type AgentTranscriptCapabilities,
  type AgentTranscriptMcpAppBlock,
  type AgentTranscriptState,
} from "./transcript-model.js";

const BLOCKED_URL = /^(?:javascript|vbscript|data|file):/i;

export * from "./transcript-model.js";

export interface AgentTranscriptLabels {
  heading: string;
  empty: string;
  latest: string;
  cursor: string;
  duplicates: string;
  stale: string;
  sharedState: string;
  timeline: string;
  historicalMarker: string;
  markerReadOnlyHint: string;
  unsupportedTitle: string;
  copyJson: string;
  copied: string;
  copyFailed: string;
  mcpFallback: string;
  mcpUnauthorized: string;
  audioLabel: string;
  userRole: string;
  assistantRole: string;
  systemRole: string;
}

const DEFAULT_LABELS: AgentTranscriptLabels = {
  heading: "Unified transcript",
  empty: "No transcript events received yet.",
  latest: "Jump to latest",
  cursor: "Cursor",
  duplicates: "Duplicates ignored",
  stale: "Stale ignored",
  sharedState: "Shared state",
  timeline: "Progress timeline",
  historicalMarker: "Historical (read-only)",
  markerReadOnlyHint: "Marker capability is disabled on this surface; rendered as a read-only record without revival.",
  unsupportedTitle: "Unsupported content",
  copyJson: "Copy JSON",
  copied: "Copied",
  copyFailed: "Copy failed",
  mcpFallback: "MCP App preview unavailable on this host.",
  mcpUnauthorized: "Tool call blocked by host authorization policy.",
  audioLabel: "Audio attachment",
  userRole: "User",
  assistantRole: "Assistant",
  systemRole: "System",
};

export interface AgentTranscriptProps {
  state: AgentTranscriptState;
  capabilities?: AgentTranscriptCapabilities;
  /** Optional custom Markdown renderer (e.g. `AgentMarkdown` from `@auroraview/agent-ui/markdown`). */
  renderMarkdown?: (content: string, streaming: boolean) => ReactNode;
  sandboxUrl?: URL;
  readMcpResource?: (
    params: ReadResourceRequest["params"],
    context: Parameters<NonNullable<AppBridge["oncalltool"]>>[1],
  ) => Promise<ReadResourceResult>;
  callMcpTool?: NonNullable<AppBridge["oncalltool"]>;
  onMcpToolRefused?: (info: { toolName: string; reason: string; appId: string }) => void;
  onApprovalDecide?: (decision: AgentApprovalDecision) => void;
  onOpenAttachment?: (attachment: AgentTranscriptAttachmentItem) => void;
  showStateInspector?: boolean;
  showTimeline?: boolean;
  showProvenance?: boolean;
  labels?: Partial<AgentTranscriptLabels>;
  className?: string;
}

function DefaultMarkdown({ content }: { content: string }) {
  const components = useMemo(() => ({
    a: ({ children, href }: { children?: ReactNode; href?: string }) => {
      if (!href || BLOCKED_URL.test(href.trim())) return <span>{children}</span>;
      return <span data-av-inert-link={href}>{children}</span>;
    },
    img: ({ alt }: { alt?: string }) => <span role="img" aria-label={alt ?? "image"}>{alt || "image"}</span>,
  }), []);
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {content}
    </ReactMarkdown>
  );
}

function JsonBlock({ title, value, labels }: { title?: string; value: unknown; labels: AgentTranscriptLabels }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const formatted = useMemo(() => {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }, [value]);

  const copy = async () => {
    try {
      if (!globalThis.navigator?.clipboard?.writeText) throw new Error("unavailable");
      await globalThis.navigator.clipboard.writeText(formatted);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  return (
    <section className="av-tr-card av-tr-json" aria-label={title ?? "Structured JSON"}>
      <header className="av-tr-card-head">
        <strong>{title ?? "Structured JSON"}</strong>
        <button type="button" className="av-tr-btn" onClick={() => void copy()}>
          {copyState === "copied" ? labels.copied : copyState === "failed" ? labels.copyFailed : labels.copyJson}
        </button>
      </header>
      <pre className="av-tr-json-pre"><code>{formatted}</code></pre>
    </section>
  );
}

function McpAppSlot({
  block,
  capabilities,
  sandboxUrl,
  readMcpResource,
  callMcpTool,
  onMcpToolRefused,
  labels,
}: {
  block: AgentTranscriptMcpAppBlock;
  capabilities: AgentTranscriptCapabilities;
  sandboxUrl?: URL;
  readMcpResource?: AgentTranscriptProps["readMcpResource"];
  callMcpTool?: NonNullable<AppBridge["oncalltool"]>;
  onMcpToolRefused?: AgentTranscriptProps["onMcpToolRefused"];
  labels: AgentTranscriptLabels;
}) {
  const [refusedReason, setRefusedReason] = useState<string | null>(null);
  const guardedCallTool = useMemo<NonNullable<AppBridge["oncalltool"]> | undefined>(() => {
    if (!callMcpTool) return undefined;
    return async (params, context) => {
      const verdict = authorizeMcpToolCall({ name: params.name }, capabilities);
      if (!verdict.allowed) {
        const reason = verdict.reason ?? labels.mcpUnauthorized;
        setRefusedReason(reason);
        onMcpToolRefused?.({ toolName: params.name, reason, appId: block.id });
        throw new Error(reason);
      }
      setRefusedReason(null);
      return callMcpTool(params, context);
    };
  }, [block.id, callMcpTool, capabilities, labels.mcpUnauthorized, onMcpToolRefused]);

  if (!sandboxUrl || !readMcpResource || capabilities.mcpApps === false) {
    return (
      <section className="av-tr-card av-tr-mcp-fallback" data-testid={`mcp-fallback-${block.id}`}>
        <header className="av-tr-card-head">
          <strong>{block.toolName}</strong>
          <AgentBadge tone="neutral">{block.resourceUri}</AgentBadge>
        </header>
        <p className="av-tr-muted">{labels.mcpFallback}</p>
        {block.toolResult?.content?.[0]?.text && (
          <pre className="av-tr-json-pre">{block.toolResult.content[0].text}</pre>
        )}
      </section>
    );
  }

  return (
    <section className="av-tr-card av-tr-mcp-card" data-testid={`mcp-app-${block.id}`}>
      <header className="av-tr-card-head">
        <strong>{block.toolName}</strong>
        <AgentBadge tone="info">Isolated MCP App</AgentBadge>
      </header>
      {refusedReason && (
        <AgentAlertBanner tone="warn" title={labels.mcpUnauthorized} description={refusedReason} />
      )}
      <AgentMcpApp
        toolName={block.toolName}
        resourceUri={block.resourceUri}
        sandboxUrl={sandboxUrl}
        readResource={readMcpResource}
        toolInput={block.toolInput}
        toolResult={block.toolResult}
        callTool={guardedCallTool}
        renderError={(err) => (
          <AgentAlertBanner tone="danger" title={labels.mcpFallback} description={err.message} />
        )}
      />
    </section>
  );
}

function ProvenanceLine({ block }: { block: AgentTranscriptBlock }) {
  const { source, provider, cursor, eventId } = block.provenance;
  return (
    <div className="av-tr-provenance" data-event-id={eventId}>
      <span>{source}</span>
      {provider && <span>{provider}</span>}
      <span>#{cursor}</span>
    </div>
  );
}

/**
 * Host-agnostic, streaming-rich unified transcript renderer supporting Markdown,
 * AG-UI state snapshots/deltas, tool calls, diffs, attachments (including audio),
 * approvals, historical read-only markers, isolated MCP Apps, and typed
 * unsupported fallbacks.
 */
export function AgentTranscript({
  state,
  capabilities = {},
  renderMarkdown,
  sandboxUrl,
  readMcpResource,
  callMcpTool,
  onMcpToolRefused,
  onApprovalDecide,
  onOpenAttachment,
  showStateInspector = true,
  showTimeline = true,
  showProvenance = false,
  labels: overrides,
  className,
}: AgentTranscriptProps) {
  const labels = useMemo(() => ({ ...DEFAULT_LABELS, ...overrides }), [overrides]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const { pinned, scrollToBottom } = useConversationScroll(scrollRef, contentRef);
  const timeline = useMemo(() => projectTranscriptTimeline(state), [state]);
  const [stateOpen, setStateOpen] = useState(false);

  const renderBlock = useCallback((block: AgentTranscriptBlock) => {
    const blockKey = `${block.kind}:${block.id}`;
    switch (block.kind) {
      case "text": {
        const roleLabel = block.role === "user"
          ? labels.userRole
          : block.role === "system" ? labels.systemRole : labels.assistantRole;
        return (
          <article
            key={blockKey}
            data-turn-anchor={block.id}
            data-role={block.role}
            data-streaming={block.streaming ? "true" : "false"}
            className="av-tr-msg"
          >
            <header className="av-tr-msg-head">
              <span className="av-tr-role">{roleLabel}</span>
              {block.streaming && <AgentBadge tone="info">Streaming</AgentBadge>}
              {showProvenance && <ProvenanceLine block={block} />}
            </header>
            <div className="av-tr-msg-body">
              {capabilities.markdown === false
                ? <div className="av-tr-md-fallback">{block.content}</div>
                : renderMarkdown
                  ? renderMarkdown(block.content, block.streaming)
                  : <DefaultMarkdown content={block.content} />}
            </div>
          </article>
        );
      }
      case "tool":
        return (
          <div key={blockKey} className="av-tr-block" data-block-kind="tool">
            <AgentToolCard activity={block.activity} />
            {showProvenance && <ProvenanceLine block={block} />}
          </div>
        );
      case "diff":
        return (
          <div key={blockKey} className="av-tr-block" data-block-kind="diff">
            <AgentDiffPreview activity={block.activity} />
            {showProvenance && <ProvenanceLine block={block} />}
          </div>
        );
      case "json":
        return (
          <div key={blockKey} className="av-tr-block" data-block-kind="json">
            <JsonBlock title={block.title} value={block.value} labels={labels} />
            {showProvenance && <ProvenanceLine block={block} />}
          </div>
        );
      case "attachment": {
        const att = block.attachment;
        const safeAudio = att.kind === "audio" && isSafeTranscriptUrl(att.mediaUrl);
        return (
          <div key={blockKey} className="av-tr-block" data-block-kind="attachment">
            {safeAudio ? (
              <section className="av-tr-card av-tr-audio" aria-label={`${labels.audioLabel}: ${att.name}`}>
                <header className="av-tr-card-head">
                  <strong>{att.name}</strong>
                  <span className="av-tr-muted">
                    {att.durationMs !== undefined ? formatDuration(att.durationMs) : (att.typeLabel ?? "Audio")}
                  </span>
                </header>
                <audio controls preload="metadata" src={att.mediaUrl} className="av-tr-audio-el">
                  {att.name}
                </audio>
              </section>
            ) : (
              <AgentAttachmentList
                attachments={[{ ...att, kind: att.kind === "audio" ? "file" : att.kind }]}
                onOpen={onOpenAttachment ? () => onOpenAttachment(att) : undefined}
              />
            )}
            {showProvenance && <ProvenanceLine block={block} />}
          </div>
        );
      }
      case "approval":
        return (
          <div key={blockKey} className="av-tr-block" data-block-kind="approval">
            <AgentApprovalCard approval={block.approval} onDecide={onApprovalDecide} />
            {showProvenance && <ProvenanceLine block={block} />}
          </div>
        );
      case "marker":
        return (
          <aside
            key={blockKey}
            data-block-kind="marker"
            data-readonly={block.historicalReadOnly ? "true" : "false"}
            className="av-tr-card av-tr-marker"
            aria-label={block.historicalReadOnly ? `${labels.historicalMarker}: ${block.label}` : block.label}
          >
            <header className="av-tr-card-head">
              <strong>{block.label}</strong>
              <AgentBadge tone={block.historicalReadOnly ? "neutral" : "info"}>
                {block.historicalReadOnly ? labels.historicalMarker : (block.status ?? "Active")}
              </AgentBadge>
            </header>
            {block.detail && <p className="av-tr-muted">{block.detail}</p>}
            {block.historicalReadOnly && (
              <p className="av-tr-hint" data-testid={`marker-readonly-hint-${block.id}`}>
                {labels.markerReadOnlyHint}
              </p>
            )}
            {showProvenance && <ProvenanceLine block={block} />}
          </aside>
        );
      case "mcp-app":
        return (
          <div key={blockKey} className="av-tr-block" data-block-kind="mcp-app">
            <McpAppSlot
              block={block}
              capabilities={capabilities}
              sandboxUrl={sandboxUrl}
              readMcpResource={readMcpResource}
              callMcpTool={callMcpTool}
              onMcpToolRefused={onMcpToolRefused}
              labels={labels}
            />
            {showProvenance && <ProvenanceLine block={block} />}
          </div>
        );
      case "unsupported":
        return (
          <aside
            key={blockKey}
            data-block-kind="unsupported"
            data-raw-type={block.rawType}
            className="av-tr-block"
          >
            <AgentAlertBanner
              tone="warn"
              title={`${labels.unsupportedTitle}: ${block.rawType}`}
              description={block.summary ? `${block.reason} — ${block.summary}` : block.reason}
            />
            {showProvenance && <ProvenanceLine block={block} />}
          </aside>
        );
      case "step":
        return null;
    }
  }, [capabilities, callMcpTool, labels, onApprovalDecide, onMcpToolRefused, onOpenAttachment, readMcpResource, renderMarkdown, sandboxUrl, showProvenance]);

  const hasSharedState = Object.keys(state.sharedState).length > 0;
  const presencePhase = state.status === "running"
    ? "streaming"
    : state.status === "failed" ? "error" : state.status === "completed" ? "done" : "idle";

  return (
    <section
      className={["av-tr-root", className].filter(Boolean).join(" ")}
      aria-label={labels.heading}
      data-transcript-schema={state.schema}
      data-transcript-status={state.status}
    >
      <header className="av-tr-topbar">
        <div className="av-tr-topbar-title">
          <AgentPresenceStatus phase={presencePhase} />
          <span className="av-tr-session-id">{state.sessionId}</span>
        </div>
        <div className="av-tr-metrics" aria-label="Replay cursor metrics">
          <AgentBadge tone="neutral">{labels.cursor}: {state.reconnectCursor}</AgentBadge>
          {state.duplicateCount > 0 && (
            <AgentBadge tone="warn">{labels.duplicates}: {state.duplicateCount}</AgentBadge>
          )}
          {state.staleCount > 0 && (
            <AgentBadge tone="warn">{labels.stale}: {state.staleCount}</AgentBadge>
          )}
        </div>
      </header>

      {showTimeline && timeline.length > 0 && (
        <div className="av-tr-timeline" aria-label={labels.timeline}>
          <AgentSessionTimeline turns={timeline} />
        </div>
      )}

      {showStateInspector && hasSharedState && (
        <div className="av-tr-state-inspector">
          <button
            type="button"
            className="av-tr-btn"
            aria-expanded={stateOpen}
            onClick={() => setStateOpen((open) => !open)}
          >
            {labels.sharedState} {stateOpen ? "⌄" : "›"}
          </button>
          {stateOpen && (
            <pre className="av-tr-json-pre" data-testid="transcript-shared-state">
              <code>{JSON.stringify(state.sharedState, null, 2)}</code>
            </pre>
          )}
        </div>
      )}

      <div ref={scrollRef} className="av-tr-viewport" role="log" aria-live="polite">
        <div ref={contentRef} className="av-tr-content">
          {state.blocks.length === 0 ? (
            <p className="av-tr-empty">{labels.empty}</p>
          ) : (
            state.blocks.map(renderBlock)
          )}
        </div>
      </div>

      {!pinned && (
        <button
          type="button"
          className="av-tr-latest-btn"
          onClick={() => scrollToBottom("smooth")}
        >
          {labels.latest}
        </button>
      )}
    </section>
  );
}
