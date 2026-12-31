"use client";

import { useMemo, useState, type ReactNode } from "react";
import { AgentButton, AgentCard, AgentCheckbox, AgentInput, AgentProgressBar } from "./ui-primitives.js";
import {
  AGENT_A2UI_PROTOCOL, isA2UIRasterHint, normalizeAgentA2UISurface,
  type AgentA2UIAction, type AgentA2UIDocument, type AgentA2UIValue, type AgentA2UIValues,
} from "./a2ui-model.js";
import type { AgentLiveSurfaceRegistration } from "./live-surface.js";

export * from "./a2ui-model.js";

export interface AgentA2UIActionEvent {
  surfaceId: string;
  componentId: string;
  revision?: number;
  sourceAgentId?: string;
  action: AgentA2UIAction;
  values: AgentA2UIValues;
}

export interface AgentA2UISurfaceProps {
  surface: AgentA2UIDocument;
  /** Additional host scope for a tab that can change connection or session. */
  scopeKey?: string;
  values?: AgentA2UIValues;
  onChange?: (componentId: string, value: AgentA2UIValue) => void;
  onAction?: (event: AgentA2UIActionEvent) => void;
  /** The host approves the exact raster hint. No URL is fetched without this callback. */
  allowImage?: (src: string, componentId: string) => boolean;
  disabled?: boolean;
  className?: string;
  labels?: Partial<{ invalid: string; field: string; action: string; progress: string; image: string }>;
}

function fields(surface: AgentA2UIDocument, values: AgentA2UIValues) {
  const result: Record<string, AgentA2UIValue> = {};
  for (const { id, type, props } of surface.components) {
    const raw = values[id];
    if (type === "TextField") result[id] = typeof raw === "string" ? raw.slice(0, 4096) : String(props.value ?? "");
    if (type === "CheckBox") result[id] = typeof raw === "boolean" ? raw : props.checked === true;
  }
  return result;
}

function Tree({ surface, values, onChange, onAction, allowImage, disabled, className, labels }: AgentA2UISurfaceProps) {
  const [local, setLocal] = useState<AgentA2UIValues>({});
  const byId = useMemo(() => new Map(surface.components.map(child => [child.id, child])), [surface]);
  const current = fields(surface, values ?? local);

  function update(id: string, value: AgentA2UIValue) {
    if (values === undefined) setLocal(previous => ({ ...previous, [id]: value }));
    onChange?.(id, value);
  }

  function render(id: string): ReactNode {
    const { type, props, children, action } = byId.get(id)!;
    const text = typeof props.text === "string" ? props.text : "";
    const locked = !!disabled || props.disabled === true;
    const readonly = locked || (values !== undefined && !onChange);
    switch (type) {
      case "Column":
      case "Row":
      case "List":
        return <div key={id} className="av-a2ui-group" data-flow={type}>
          {children.map(render)}
        </div>;
      case "Card":
        return <AgentCard key={id} title={text}><div className="av-a2ui-group">{children.map(render)}</div></AgentCard>;
      case "Text":
        return <p key={id}>{text}</p>;
      case "Button":
      case "ListItem":
        return <AgentButton key={id} variant={type === "Button" ? "primary" : "ghost"}
          disabled={locked || !action || !onAction} onClick={() => {
            if (locked || !action || !onAction) return;
            onAction({ surfaceId: surface.surfaceId, componentId: id, revision: surface.revision,
              sourceAgentId: surface.sourceAgentId, action, values: current });
          }}>{text || labels?.action || "Apply"}</AgentButton>;
      case "TextField":
        return <AgentInput key={id} label={text || labels?.field || "Value"} value={String(current[id])}
          placeholder={typeof props.placeholder === "string" ? props.placeholder : undefined}
          maxLength={4096} disabled={readonly} onChange={event => update(id, event.currentTarget.value)} />;
      case "CheckBox":
        return <AgentCheckbox key={id} label={text || labels?.field || "Value"} checked={current[id] === true}
          disabled={readonly} onChange={value => update(id, value)} />;
      case "Progress":
        return <AgentProgressBar key={id} label={text || labels?.progress || "Progress"} value={Number(props.value)} showValue />;
      case "Image": {
        const alt = String(props.alt ?? (text || labels?.image || "Image"));
        const src = props.src;
        return isA2UIRasterHint(src) && allowImage?.(src, id) === true
          ? <img key={id} src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" />
          : <span key={id} className="av-a2ui-image-label">{alt}</span>;
      }
      case "Divider": return <hr key={id} />;
    }
  }

  return <section className={["av-a2ui", className].filter(Boolean).join(" ")} aria-label={surface.title}
    data-surface-id={surface.surfaceId} data-revision={surface.revision}>
    <header><h3>{surface.title}</h3>{surface.sourceAgentId && <small>{surface.sourceAgentId}</small>}</header>
    {render(surface.rootId)}
  </section>;
}

/** Render only a normalized a2ui.v1 tree. The host owns action routing and approval. */
export function AgentA2UISurface({ surface: input, scopeKey, ...props }: AgentA2UISurfaceProps) {
  const surface = useMemo(() => normalizeAgentA2UISurface(input), [input]);
  if (!surface) return <div className="av-live-node-unsupported" role="status" data-receipt-status="rejected">
    {props.labels?.invalid ?? "Invalid surface document"}
  </div>;
  return <Tree key={JSON.stringify([scopeKey, surface.surfaceId, surface.sourceAgentId])} surface={surface} {...props} />;
}

/** Create once per host binding. Store the document in the plugin node's props.document. */
export function createAgentA2UIRegistration(
  options: Omit<AgentA2UISurfaceProps, "surface" | "scopeKey"> = {},
): AgentLiveSurfaceRegistration {
  return {
    descriptor: { pluginType: AGENT_A2UI_PROTOCOL, displayName: "A2UI", version: "1.0.0" },
    render({ surface, node, capabilities }) {
      return <AgentA2UISurface {...options}
        surface={node.props.document as AgentA2UIDocument}
        scopeKey={JSON.stringify([surface.sessionId, surface.id, node.id])}
        disabled={options.disabled || !capabilities["surface.edit"]} />;
    },
  };
}
