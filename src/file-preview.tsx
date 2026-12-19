"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import Markdown, { type Components } from "react-markdown";
import Papa from "papaparse";
import remarkGfm from "remark-gfm";
import { visit } from "unist-util-visit";
import type { Root } from "hast";
import { AgentIconButton } from "./collapsible.js";
import {
  applyAgentTextEdit, detectAgentFileFormat, formatAgentJson, splitAgentFileMetadata, type AgentFileFormat,
} from "./file-model.js";

export * from "./file-model.js";

export type AgentFilePreviewMode = "preview" | "raw" | "edit" | "split";

const defaults = {
  preview: "Preview", raw: "View source", edit: "Edit", split: "Edit and preview",
  copy: "Copy source", copied: "Copied", copyFailed: "Copy failed", comment: "Comment",
  metadata: "Metadata", empty: "Empty file", invalidJson: "Invalid JSON. Showing source.",
  invalidTable: "Invalid table. Showing source.", truncated: "Partial preview. View source for the full file.",
  largeFile: "Large file. Showing source.",
};
export type AgentFilePreviewLabels = typeof defaults;
export interface AgentFilePreviewProps {
  fileName: string;
  content: string;
  format?: AgentFileFormat;
  note?: ReactNode;
  mode?: AgentFilePreviewMode;
  onModeChange?: (mode: AgentFilePreviewMode) => void;
  onChange?: (source: string) => void;
  onCopy?: (source: string) => void | Promise<void>;
  editorRef?: Ref<HTMLTextAreaElement>;
  showToolbar?: boolean;
  labels?: Partial<AgentFilePreviewLabels>;
  className?: string;
}

const paths = {
  preview: "M2 12Q12 -4 22 12Q12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  raw: "m8 6-6 6 6 6m8-12 6 6-6 6M14 4l-4 16",
  edit: "m4 16 13-13 4 4-13 13-5 1ZM14 6l4 4",
  split: "M3 4h18v16H3ZM12 4v16",
  copy: "M9 9h12v12H9ZM15 6V3H3v12h3",
  copied: "m4 13 5 5L20 6",
  copyFailed: "m6 6 12 12M6 18 18 6",
};
function Glyph({ name }: { name: keyof typeof paths }) {
  return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={paths[name]} /></svg>;
}

// Markdown has parsed the fences and inline code already. Never parse raw HTML into a DOM.
function literalComments(label: string) {
  return () => (tree: Root) => {
    visit(tree, "raw", (node, index, parent) => {
      if (!parent || index === undefined || !node.value.startsWith("<!--") || !node.value.endsWith("-->")) return;
      parent.children[index] = { type: "element", tagName: "span",
        properties: { className: ["av-file-comment"], role: "note", ariaLabel: label },
        children: [{ type: "text", value: node.value.slice(4, -3).trim() }] };
    });
  };
}

function FileTable({ children }: { children?: ReactNode }) {
  return <div className="av-file-table" tabIndex={0}><table>{children}</table></div>;
}

const inertMarkdown: Components = {
  a: ({ children }) => <span className="av-file-reference">{children}</span>,
  img: ({ alt }) => <span className="av-file-reference">[{alt}]</span>,
  table: FileTable,
};

function FileBody({ content, format, labels }: {
  content: string; format: AgentFileFormat; labels: AgentFilePreviewLabels;
}) {
  if (!content) return <p>{labels.empty}</p>;
  if (content.length > 512 * 1024 && format !== "text" && format !== "code") {
    return <><p role="status">{labels.largeFile}</p><pre>{content}</pre></>;
  }
  if (format === "csv" || format === "tsv") {
    const { data, errors } = Papa.parse<string[]>(content, {
      delimiter: format === "csv" ? "," : "\t", preview: 202, skipEmptyLines: true,
    });
    if (errors.length || !data.length) return <><p role="status">{labels.invalidTable}</p><pre>{content}</pre></>;
    const truncated = data.length > 201 || data.some(row => row.length > 50);
    return <>
      {truncated && <p role="status">{labels.truncated}</p>}
      <FileTable>
        <thead><tr>{data[0].slice(0, 50).map((cell, i) => <th key={i} scope="col">{cell}</th>)}</tr></thead>
        <tbody>{data.slice(1, 201).map((row, i) =>
          <tr key={i}>{row.slice(0, 50).map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}
        </tbody>
      </FileTable>
    </>;
  }
  if (format === "markdown") {
    const { metadata, body } = splitAgentFileMetadata(content);
    return <>
      {metadata && <details className="av-file-metadata" open>
        <summary>{labels.metadata}</summary><pre>{metadata}</pre>
      </details>}
      <Markdown components={inertMarkdown} remarkPlugins={[remarkGfm]}
        rehypePlugins={[literalComments(labels.comment)]} urlTransform={() => ""}>{body}</Markdown>
    </>;
  }
  if (format === "json" || format === "jsonl") {
    const formatted = formatAgentJson(content, format === "jsonl");
    return <>
      {formatted === undefined && <p role="status">{labels.invalidJson}</p>}
      <pre><code>{formatted ?? content}</code></pre>
    </>;
  }
  return format === "text" ? <div className="av-file-text">{content}</div> : <pre><code>{content}</code></pre>;
}

function CopySource({ content, onCopy, labels }: Pick<AgentFilePreviewProps, "content" | "onCopy"> & {
  labels: AgentFilePreviewLabels;
}) {
  const [status, setStatus] = useState<"copy" | "copied" | "copyFailed">("copy");
  const request = useRef(0);
  useEffect(() => {
    setStatus("copy");
    return () => { request.current++; };
  }, [content]);
  useEffect(() => {
    if (status === "copy") return;
    const timer = setTimeout(() => setStatus("copy"), 2000);
    return () => clearTimeout(timer);
  }, [status]);
  const copy = async () => {
    const id = ++request.current;
    try {
      if (onCopy) await onCopy(content);
      else await navigator.clipboard.writeText(content);
      if (id === request.current) setStatus("copied");
    } catch {
      if (id === request.current) setStatus("copyFailed");
    }
  };
  return <>
    <AgentIconButton label={labels[status]} onClick={copy}><Glyph name={status} /></AgentIconButton>
    <span className="av-sr-only" role="status">{status === "copy" ? "" : labels[status]}</span>
  </>;
}

export function AgentFilePreview({
  fileName, content, format = detectAgentFileFormat(fileName), note, mode, onModeChange,
  onChange, onCopy, editorRef, showToolbar = true, labels: messages, className,
}: AgentFilePreviewProps) {
  const [localMode, setLocalMode] = useState<AgentFilePreviewMode>("preview");
  const labels = useMemo(() => ({ ...defaults, ...messages }), [messages]);
  const requested = mode ?? localMode;
  const view = !onChange && (requested === "edit" || requested === "split") ? "preview" : requested;
  const modes: AgentFilePreviewMode[] = onChange ? ["preview", "raw", "edit", "split"] : ["preview", "raw"];
  return <section className={["av-file-preview", className].filter(Boolean).join(" ")} aria-label={fileName} data-mode={view}>
    {showToolbar && <div className="av-file-actions" role="group" aria-label={fileName}>
      <span className="av-file-name" title={fileName}>{fileName.split(/[\\/]/).at(-1)}</span>
      {modes.map(id => <AgentIconButton key={id} label={labels[id]} active={id === view}
        aria-pressed={id === view} onClick={() => {
          if (mode === undefined) setLocalMode(id);
          onModeChange?.(id);
        }}><Glyph name={id} /></AgentIconButton>)}
      <CopySource content={content} onCopy={onCopy} labels={labels} />
    </div>}
    {note && <aside className="av-file-note">{note}</aside>}
    <div className="av-file-panes">
      {(view === "edit" || view === "split") && <textarea ref={editorRef} spellCheck={false}
        aria-label={labels.edit + " " + fileName} value={content.replace(/\r\n?/g, "\n")}
        onChange={event => onChange?.(applyAgentTextEdit(content, event.currentTarget.value))} />}
      {view !== "edit" && <article tabIndex={0} aria-label={view === "raw" ? labels.raw : labels.preview}>
        {view === "raw" ? <pre>{content}</pre> : <FileBody format={format} content={content} labels={labels} />}
      </article>}
    </div>
  </section>;
}
