"use client";

import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ComponentProps, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";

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
}

const english: AgentMarkdownLabels = {
  copy: "Copy code",
  copied: "Copied",
  copyFailed: "Copy failed",
  openLink: "Open link",
  media: "Preview media",
};

export interface AgentMarkdownProps {
  content: string;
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
  const reset = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (reset.current) clearTimeout(reset.current); }, []);

  const raw = String(children ?? "");
  const language = /language-([\w+-]+)/.exec(className ?? "")?.[1];
  if (!language && !raw.includes("\n")) return <code {...rest} className={className}>{children}</code>;

  const code = raw.replace(/\n$/, "");
  const lines = code.split("\n");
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

  return <div className="av-agent-md-code" data-language={language ?? "text"}>
    <div className="av-agent-md-code-head">
      <span className="av-agent-md-lang">{language ?? "code"}</span>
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

/**
 * Streaming Markdown view. Markdown is untrusted content: raw HTML is escaped,
 * unsafe URLs never reach a callback, and links/media do nothing until the
 * host opts in. The host owns navigation, media sources, state, and approvals.
 */
export function AgentMarkdown({ content, onLink, onMedia, labels }: AgentMarkdownProps) {
  const text = useMemo<AgentMarkdownLabels>(() => ({ ...english, ...labels }), [labels]);
  const components = useMemo(() => ({
    a: ({ children, href, node: _node, ...props }: ComponentProps<"a"> & { node?: unknown }) => {
      const target = safeUrl(href);
      if (!target) return <span>{children}</span>;
      const activate = (event: MouseEvent<HTMLAnchorElement> | KeyboardEvent<HTMLAnchorElement>) => {
        event.preventDefault();
        onLink?.({
          href: event.currentTarget.getAttribute("data-av-agent-href") ?? target,
          text: event.currentTarget.textContent ?? "",
        });
      };
      return <a {...props} href={target} data-av-agent-href={target} title={onLink ? text.openLink : undefined}
        tabIndex={onLink ? 0 : undefined} role={onLink ? "link" : undefined}
        onClick={onLink ? activate : undefined}
        onKeyDown={onLink ? (event) => { if (event.key === "Enter") activate(event); } : undefined}>
        {children}
      </a>;
    },
    img: ({ src, alt, node: _node }: ComponentProps<"img"> & { node?: unknown }) => {
      const source = safeUrl(src);
      if (!onMedia || !source) return <span role="img" aria-label={alt ?? ""} data-av-agent-media-source={source ?? ""} />;
      return <button type="button" className="av-agent-md-media" title={text.media}
        onClick={() => onMedia({ src: source, alt: alt ?? "" })}>{alt || text.media}</button>;
    },
    /* The frame owns its own pre; transparently unwrap the engine's wrapper. */
    pre: ({ children }: ComponentProps<"pre">) => <>{children}</>,
    code: (props: ComponentProps<"code"> & { node?: unknown }) => <CodeFrame {...props} labels={text} />,
  }), [onLink, onMedia, text]);

  return <div className="av-agent-markdown"><Suspense fallback={<div className="av-agent-md-fallback">{content}</div>}>
    <Streamdown content={content} components={components} />
  </Suspense></div>;
}
