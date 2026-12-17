"use client";

import { cloneElement, Fragment, isValidElement, lazy, memo, Suspense, useEffect, useMemo, useRef, useState, type ComponentProps, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode } from "react";
import { splitMarkdownBlocks, useThrottledStreamingValue } from "./performance.js";
import { AgentDiagramBlock, parseMermaidDiagram } from "./diagrams.js";

/** Shared lazy chunk: the thread and standalone consumers use the same engine. */
const Streamdown = lazy(() => import("@lobehub/streamdown").then(({ Streamdown }) => ({ default: Streamdown })));

/** Schemes that can navigate, download, or execute code in a host. */
const BLOCKED_URL = /^(?:javascript|vbscript|data|file):/i;

export interface AgentMarkdownLink {
  href: string;
  text: string;
}

export interface AgentMarkdownMedia {
  src: string;
  alt: string;
}

export interface AgentMarkdownLabels {
  copy: string;
  copied: string;
  copyFailed: string;
  openLink: string;
  media: string;
  wrap?: string;
  unwrap?: string;
}

const english: AgentMarkdownLabels = {
  copy: "Copy code",
  copied: "Copied",
  copyFailed: "Copy failed",
  openLink: "Open link",
  media: "Preview media",
  wrap: "Wrap",
  unwrap: "No wrap",
};

type CalloutKind = "note" | "tip" | "important" | "warning" | "caution";

const CALLOUT_LABELS: Record<CalloutKind, string> = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
};

const CALLOUT_PATTERN = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]*\r?\n|[ \t]+|$)/i;

interface CalloutStripResult {
  matched: boolean;
  stopped: boolean;
  kind?: CalloutKind;
  node: ReactNode;
}

function stripCalloutMarker(node: ReactNode): CalloutStripResult {
  if (node === null || node === undefined || typeof node === "boolean") {
    return { matched: false, stopped: false, node };
  }
  if (typeof node === "string") {
    if (/^\s*$/.test(node)) return { matched: false, stopped: false, node };
    const match = CALLOUT_PATTERN.exec(node);
    if (match) {
      const kind = match[1].toLowerCase() as CalloutKind;
      const rest = node.slice(match[0].length);
      return { matched: true, stopped: true, kind, node: rest.length > 0 ? rest : null };
    }
    return { matched: false, stopped: true, node };
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      const res = stripCalloutMarker(node[i]);
      if (res.matched) {
        const next = [
          ...node.slice(0, i),
          ...(res.node !== null ? [res.node] : []),
          ...node.slice(i + 1),
        ];
        return { matched: true, stopped: true, kind: res.kind, node: next.length ? next : null };
      }
      if (res.stopped) return { matched: false, stopped: true, node };
    }
    return { matched: false, stopped: false, node };
  }
  if (isValidElement(node)) {
    const el = node as ReactElement<{ children?: ReactNode }>;
    if (el.props.children === undefined) return { matched: false, stopped: true, node };
    const res = stripCalloutMarker(el.props.children);
    if (!res.matched) return { matched: false, stopped: res.stopped, node };
    const empty =
      res.node === null ||
      (Array.isArray(res.node) &&
        res.node.every((c) => c === null || c === undefined || (typeof c === "string" && /^\s*$/.test(c))));
    if (empty) return { matched: true, stopped: true, kind: res.kind, node: null };
    // Non-intrinsic text wrappers (e.g. Streamdown's animated text leaf) may read
    // text from an AST node prop rather than children; replace with stripped text directly.
    if (typeof el.type !== "string" && typeof el.props.children === "string") {
      return { matched: true, stopped: true, kind: res.kind, node: res.node };
    }
    return { matched: true, stopped: true, kind: res.kind, node: cloneElement(el, undefined, res.node) };
  }
  return { matched: false, stopped: true, node };
}

export interface AgentMarkdownProps {
  content: string;
  /** Enable incremental chunking and adaptive throttling while tokens stream. */
  streaming?: boolean;
  /** Request navigation in the host. Unsafe URLs never reach this callback. */
  onLink?: (link: AgentMarkdownLink) => void;
  /** Request a media preview in the host; no media is loaded from Markdown. */
  onMedia?: (media: AgentMarkdownMedia) => void;
  labels?: Partial<AgentMarkdownLabels>;
}

function safeUrl(value: string | undefined): string | undefined {
  if (!value || BLOCKED_URL.test(value.trim())) return undefined;
  return value;
}

function CodeFrame({ children, className, node: _node, labels, ...rest }:
  ComponentProps<"code"> & { node?: unknown; labels: AgentMarkdownLabels }) {
  const [state, setState] = useState<"copy" | "copied" | "failed">("copy");
  const [wrapped, setWrapped] = useState(false);
  const reset = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (reset.current) clearTimeout(reset.current); }, []);

  const raw = String(children ?? "");
  const language = /language-([\w+-]+)/.exec(className ?? "")?.[1];
  if (!language && !raw.includes("\n")) return <code {...rest} className={className}>{children}</code>;

  const code = raw.replace(/\n$/, "");
  if (language?.toLowerCase() === "mermaid" && parseMermaidDiagram(code)) {
    return <AgentDiagramBlock code={code} language="mermaid" />;
  }
  const lines = code.split("\n");
  const wrapLabel = wrapped ? (labels.unwrap ?? english.unwrap ?? "No wrap") : (labels.wrap ?? english.wrap ?? "Wrap");
  const copy = async () => {
    let next: "copied" | "failed" = "failed";
    try {
      const clipboard = globalThis.navigator?.clipboard;
      if (clipboard) {
        await clipboard.writeText(code);
        next = "copied";
      }
    } catch { /* Report clipboard rejection as a failure. */ }
    if (reset.current) clearTimeout(reset.current);
    setState(next);
    reset.current = setTimeout(() => setState("copy"), 1800);
  };

  return <div className="av-agent-md-code" data-language={language ?? "text"} data-wrap={wrapped}>
    <div className="av-agent-md-code-head">
      <span className="av-agent-md-lang">{language ?? "code"}</span>
      <button
        type="button"
        className="av-agent-md-wrap"
        aria-pressed={wrapped}
        onClick={() => setWrapped((prev) => !prev)}
      >
        {wrapLabel}
      </button>
      <button type="button" className="av-agent-md-copy" onClick={() => void copy()}>
        {state === "failed" ? labels.copyFailed : state === "copied" ? labels.copied : labels.copy}
      </button>
      <span role="status" className="av-agent-md-copy-status">
        {state === "failed" ? labels.copyFailed : state === "copied" ? labels.copied : ""}
      </span>
    </div>
    <pre className="av-agent-md-pre"><code {...rest} className={className}>
      <span className="av-agent-md-lines" aria-hidden="true">
        {lines.map((_, index) => <span key={index}>{index + 1}</span>)}
      </span>
      <span className="av-agent-md-code-text">{lines.map((line, index) => <span key={index}>{line || " "}{"\n"}</span>)}</span>
    </code></pre>
  </div>;
}

interface MarkdownChunkProps {
  content: string;
  components: ComponentProps<typeof Streamdown>["components"];
}

const MarkdownChunk = memo(function MarkdownChunk({ content, components }: MarkdownChunkProps) {
  return (
    <Suspense fallback={<div className="av-agent-md-fallback">{content}</div>}>
      <Streamdown content={content} components={components} />
    </Suspense>
  );
});

/**
 * Streaming Markdown view. Markdown is untrusted content: raw HTML is escaped,
 * unsafe URLs never reach a callback, and links/media do nothing until the
 * host opts in. The host owns navigation, media sources, state, and approvals.
 */
export function AgentMarkdown({ content, streaming = false, onLink, onMedia, labels }: AgentMarkdownProps) {
  const throttledContent = useThrottledStreamingValue(content, streaming);
  const text = useMemo<AgentMarkdownLabels>(() => ({ ...english, ...labels }), [labels]);
  const components = useMemo(() => {
    const img = ({ src, alt, node: _node }: ComponentProps<"img"> & { node?: unknown }) => {
      const source = safeUrl(src);
      if (!onMedia || !source) return <span role="img" aria-label={alt ?? ""} data-av-agent-media-source={source ?? ""} />;
      return <button type="button" className="av-agent-md-media" title={text.media}
        onClick={() => onMedia({ src: source, alt: alt ?? "" })}>{alt || text.media}</button>;
    };
    // Replace media images with a placeholder inside a link subtree so the two
    // actions never nest. Returns the sanitized children plus extracted images.
    const splitMedia = (node: ReactNode, out: ReactElement[]): ReactNode => {
      if (Array.isArray(node)) return node.map((child) => splitMedia(child, out));
      if (!isValidElement(node)) return node;
      const el = node as ReactElement<{ src?: string; children?: ReactNode }>;
      if (el.type === img) {
        if (onMedia && safeUrl(el.props.src)) {
          out.push(<Fragment key={`media-${out.length}`}>{el}</Fragment>);
          return null;
        }
        return el;
      }
      if (!el.props.children) return el;
      const next = splitMedia(el.props.children, out);
      // Drop formatting wrappers emptied by extracting their media child.
      if (next === null || (Array.isArray(next) && next.every((c) => c === null || c === undefined))) return null;
      return cloneElement(el, undefined, next);
    };
    return {
      a: ({ children, href, node: _node, ...props }: ComponentProps<"a"> & { node?: unknown }) => {
        const target = safeUrl(href);
        // Untrusted links never become browser-navigable anchors. Every activation
        // is an explicit host request; without a callback the link stays inert text.
        if (!target || !onLink) return <span>{children}</span>;
        const extracted: ReactElement[] = [];
        const rest = splitMedia(children, extracted);
        const activate = (event: MouseEvent<HTMLSpanElement> | KeyboardEvent<HTMLSpanElement>) => {
          const node = event.currentTarget;
          const imageLabel = node.querySelector("[role='img']")?.getAttribute("aria-label") ?? "";
          onLink({ href: target, text: node.textContent || imageLabel });
        };
        // No aria-label: the visible text is the accessible name so screen readers
        // distinguish links. `title` stays as a discoverability tooltip only.
        // Media previews are flat siblings, never nested in the focusable link.
        // When media was extracted the preview buttons are the only focusable
        // controls for a media-only link. Whitespace left between extracted
        // images is not a visible name, so it must not keep an empty link focusable.
        const hasVisibleText = (node: ReactNode): boolean => {
          if (typeof node === "string") return /\S/.test(node);
          if (Array.isArray(node)) return node.some(hasVisibleText);
          if (isValidElement(node)) {
            const el = node as ReactElement<{ children?: ReactNode }>;
            // A non-extractable image (unsafe URL or no callback) still carries
            // its alt as the link name, so it counts as visible content.
            return el.type === img || hasVisibleText(el.props.children);
          }
          return false;
        };
        const restEmpty = !hasVisibleText(rest);
        const link = extracted.length > 0 && restEmpty ? null
          : <span {...props} data-av-agent-link={target} role="link" tabIndex={0}
              title={text.openLink}
              onClick={activate} onKeyDown={(event: KeyboardEvent<HTMLSpanElement>) => {
                if (event.key === "Enter" || event.key === " ") activate(event);
              }}>
              {rest}
            </span>;
        return <>{extracted}{link}</>;
      },
      img,
      blockquote: ({ children, node: _node, ...props }: ComponentProps<"blockquote"> & { node?: unknown }) => {
        const stripped = stripCalloutMarker(children);
        if (stripped.matched && stripped.kind) {
          const heading = CALLOUT_LABELS[stripped.kind];
          return (
            <aside className="av-agent-md-callout" data-callout={stripped.kind} aria-label={heading}>
              <div className="av-agent-md-callout-title">{heading}</div>
              {stripped.node}
            </aside>
          );
        }
        return <blockquote {...props}>{children}</blockquote>;
      },
      /* The frame owns its own pre; transparently unwrap the engine's wrapper. */
      pre: ({ children }: ComponentProps<"pre">) => <>{children}</>,
      code: (props: ComponentProps<"code"> & { node?: unknown }) => <CodeFrame {...props} labels={text} />,
    };
  }, [onLink, onMedia, text]);

  const blocks = useMemo(() => (streaming ? splitMarkdownBlocks(throttledContent) : null), [streaming, throttledContent]);

  if (!streaming || !blocks) {
    return (
      <div className="av-agent-markdown">
        <MarkdownChunk content={content} components={components} />
      </div>
    );
  }

  return (
    <div className="av-agent-markdown">
      {blocks.settled.map((block, index) => (
        <MarkdownChunk key={index} content={block} components={components} />
      ))}
      {(blocks.tail.length > 0 || blocks.settled.length === 0) && (
        <MarkdownChunk key="tail" content={blocks.tail} components={components} />
      )}
    </div>
  );
}
