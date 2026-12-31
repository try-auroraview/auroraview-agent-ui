"use client";

import { memo, useCallback, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import { AgentArtifactSurface, isAllowedArtifactUrl } from "./artifact-surface.js";
import { AgentChangedFilesCard, AgentParameterForm, type AgentParameterValue } from "./interactive-cards.js";
import { AgentImageGallery, type AgentGalleryImage } from "./media-gallery.js";
import { AgentDccIcon } from "./icons.js";
import { AgentFileReferenceChip } from "./surface-controls.js";
import { LiveTable } from "./live-table.js";
import { liveEventId } from "./live-layout.js";
import { validatePluginSurfaceDescriptor } from "./live-workspace-model.js";
import type {
  AgentLiveComponentNode, AgentLivePluginNode, AgentLiveReferenceNode, AgentLiveSurfaceModel, AgentLiveTableRow,
  AgentLiveSurfacePluginDescriptor, AgentLiveWorkspaceEvent, AgentLiveWorkspaceState, SetTableCellEvent,
} from "./live-workspace-types.js";

export type AgentLiveSurfacePluginRenderer = (context: {
  node: AgentLivePluginNode;
  surface: AgentLiveSurfaceModel;
  capabilities: AgentLiveWorkspaceState["capabilities"];
  onEvent: (event: AgentLiveWorkspaceEvent) => void;
}) => ReactNode;

export interface AgentLiveSurfaceRegistration {
  descriptor: AgentLiveSurfacePluginDescriptor;
  /** Check domain-specific fields before mounting the host component. */
  accepts?: (props: AgentLivePluginNode["props"]) => boolean;
  render: AgentLiveSurfacePluginRenderer;
}

export type AgentLiveSurfaceRegistry = Readonly<Record<string, AgentLiveSurfacePluginRenderer | AgentLiveSurfaceRegistration>>;

export interface AgentLiveSurfaceBindings {
  onEvent: (event: AgentLiveWorkspaceEvent) => void;
  registry?: AgentLiveSurfaceRegistry;
  onSelectImage?: (surfaceId: string, nodeId: string, image: AgentGalleryImage, index: number) => void;
  onSelectRow?: (surfaceId: string, nodeId: string, row: AgentLiveTableRow) => void;
  onSelectReference?: (surfaceId: string, nodeId: string, referenceId: string) => void;
  onSelectVersion?: (surfaceId: string, nodeId: string, versionId: string) => void;
  onSubmitForm?: (surfaceId: string, nodeId: string, values: Record<string, AgentParameterValue>) => void;
  /** Host policy. Wire data may further narrow, never extend, this list. */
  allowedArtifactOrigins?: readonly string[];
}

export interface AgentLiveSurfaceProps extends AgentLiveSurfaceBindings {
  surface: AgentLiveSurfaceModel;
  capabilities: AgentLiveWorkspaceState["capabilities"];
  header?: ReactNode;
  emptyState?: ReactNode;
  unsupportedPlugin?: string;
  deniedPlugin?: string;
  className?: string;
}

export interface AgentLiveSurfaceNodeProps extends Omit<AgentLiveSurfaceProps, "header" | "emptyState" | "className"> {
  node: AgentLiveComponentNode;
}

const Gallery = memo(AgentImageGallery);
const Form = memo(AgentParameterForm);
const Artifact = memo(AgentArtifactSurface);
const Changes = memo(AgentChangedFilesCard);

const References = memo(function References({ node, onSelect }: {
  node: AgentLiveReferenceNode;
  onSelect?: (id: string) => void;
}) {
  return <section className="av-live-references" aria-label={node.title}>
    {node.title && <h4>{node.title}</h4>}
    {node.items.map(item => <AgentFileReferenceChip key={item.id} referenceId={item.id}
      label={item.label} badge={item.badge} icon={item.app && <AgentDccIcon app={item.app} size={16} decorative />}
      onOpen={onSelect} />)}
  </section>;
});

/** Bind each leaf to stable intents, reading the last committed revision only at interaction time. */
function useNodeActions(props: AgentLiveSurfaceNodeProps) {
  const current = useRef(props);
  useLayoutEffect(() => { current.current = props; });
  const { surface: { id: surfaceId }, node: { id: nodeId } } = props;
  const readRevision = useCallback(() => current.current.surface.revision, []);
  return useMemo(() => ({
    readRevision,
    selectImage: (image: AgentGalleryImage, index: number) => current.current.onSelectImage?.(surfaceId, nodeId, image, index),
    selectRow: (row: AgentLiveTableRow) => current.current.onSelectRow?.(surfaceId, nodeId, row),
    selectReference: (id: string) => current.current.onSelectReference?.(surfaceId, nodeId, id),
    selectFile: (file: { id: string }) => current.current.onSelectReference?.(surfaceId, nodeId, file.id),
    selectVersion: (id: string) => current.current.onSelectVersion?.(surfaceId, nodeId, id),
    submit: (values: Record<string, AgentParameterValue>) => current.current.onSubmitForm?.(surfaceId, nodeId, values),
    editField: (fieldId: string, value: AgentParameterValue) => current.current.onEvent({
      eventId: liveEventId("edit"), source: "user", type: "surface.set-value",
      surfaceId, nodeId, baseRevision: readRevision(), fieldId, value,
    }),
    editCell: (edit: Pick<SetTableCellEvent, "rowId" | "columnId" | "value" | "baseRevision">) =>
      current.current.onEvent({ eventId: liveEventId("cell"), source: "user", type: "surface.set-cell", surfaceId, nodeId, ...edit }),
  }), [surfaceId, nodeId, readRevision]);
}

export function AgentLiveSurfaceNode(props: AgentLiveSurfaceNodeProps) {
  const { surface, node, capabilities, registry, onEvent, allowedArtifactOrigins } = props;
  const actions = useNodeActions(props);
  const canEdit = capabilities["surface.edit"];
  switch (node.kind) {
    case "image-gallery":
      return <Gallery title={node.title} images={node.images} layout={node.layout} columns={node.columns}
        onSelect={props.onSelectImage && actions.selectImage} />;
    case "data-table":
      return <LiveTable node={node} readRevision={actions.readRevision}
        onSelect={props.onSelectRow && actions.selectRow} onEdit={canEdit ? actions.editCell : undefined} />;
    case "parameter-form":
      return <Form title={node.title} description={node.description} fields={node.fields} values={node.values}
        submitting={node.submitting} disabled={node.disabled || !canEdit} onChange={actions.editField}
        onSubmit={props.onSubmitForm && actions.submit} />;
    case "changed-files":
      return <Changes title={node.title} files={node.files} onOpenFile={props.onSelectReference && actions.selectFile} />;
    case "references":
      return <References node={node} onSelect={props.onSelectReference && actions.selectReference} />;
    case "artifact": {
      const restricted = node.srcUrl && node.allowedOrigins && !isAllowedArtifactUrl(node.srcUrl, node.allowedOrigins);
      return <Artifact title={node.title} description={node.description} html={node.html} sandbox=""
        sourceCode={node.sourceCode} sourceLanguage={node.sourceLanguage} srcUrl={node.srcUrl}
        allowedOrigins={restricted ? undefined : allowedArtifactOrigins} versions={node.versions}
        onSelectVersion={props.onSelectVersion && actions.selectVersion}
        activeVersionId={node.activeVersionId} reviewStatus={node.reviewStatus} />;
    }
    case "plugin": {
      const entry = registry && Object.hasOwn(registry, node.pluginType) ? registry[node.pluginType] : undefined;
      const registration = typeof entry === "object" ? entry : undefined;
      const descriptor = registration?.descriptor;
      const Renderer = typeof entry === "function" ? entry : registration?.render;
      if (typeof Renderer !== "function" || (registration &&
        (!descriptor || descriptor.pluginType !== node.pluginType || !validatePluginSurfaceDescriptor(descriptor).ok))) {
        return <div className="av-live-node-unsupported" role="status" data-receipt-status="unsupported">
          {props.unsupportedPlugin ?? "Unsupported surface plugin"}: <code>{node.pluginType}</code>
        </div>;
      }
      if (descriptor?.capabilities?.some(capability => !capabilities[capability])) {
        return <div className="av-live-node-unsupported" role="status" data-receipt-status="denied">
          {props.deniedPlugin ?? "Surface permission required"}: {descriptor.displayName}
        </div>;
      }
      if (registration?.accepts && !registration.accepts(node.props)) {
        return <div className="av-live-node-unsupported" role="status" data-receipt-status="rejected">
          {props.unsupportedPlugin ?? "Unsupported surface plugin"}: {registration.descriptor.displayName}
        </div>;
      }
      return <Renderer node={node} surface={surface} capabilities={capabilities} onEvent={onEvent} />;
    }
  }
}

/** Render the surface inside a host pane, independently of the conversation shell. */
export function AgentLiveSurface({
  surface, header, emptyState = "No active surface", className, ...bindings
}: AgentLiveSurfaceProps) {
  return <section className={["av-live-surface", className].filter(Boolean).join(" ")}
    data-surface-id={surface.id} data-revision={surface.revision} aria-label={surface.title}>
    {header}
    <div className="av-live-surface-body" key={JSON.stringify([surface.sessionId, surface.id])}>
      {surface.nodes.length ? surface.nodes.map(node =>
        <AgentLiveSurfaceNode key={node.id} node={node} surface={surface} {...bindings} />)
        : <div className="av-live-node-unsupported">{emptyState}</div>}
    </div>
  </section>;
}
