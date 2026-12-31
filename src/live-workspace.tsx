"use client";

import { AgentWorkspace } from "./workspace.js";
import { AgentLiveSurface, type AgentLiveSurfaceBindings } from "./live-surface.js";
import { projectLiveLayout, type LiveLayoutProps } from "./live-layout.js";

export {
  AgentLiveSurfaceHeader, AgentLiveSurfaceLauncher, AgentLiveReceiptNotice,
  type AgentLiveWorkspaceLabels, type AgentLiveSurfaceHeaderProps,
  type AgentLiveSurfaceLauncherProps, type AgentLiveReceiptNoticeProps,
} from "./live-layout.js";
export {
  AgentLiveSurface, AgentLiveSurfaceNode, type AgentLiveSurfaceBindings, type AgentLiveSurfaceNodeProps,
  type AgentLiveSurfacePluginRenderer, type AgentLiveSurfaceProps, type AgentLiveSurfaceRegistration, type AgentLiveSurfaceRegistry,
} from "./live-surface.js";
export { validatePluginSurfaceDescriptor } from "./live-workspace-model.js";

export interface AgentLiveWorkspaceProps extends LiveLayoutProps, AgentLiveSurfaceBindings {}

/** Compose a controlled review and the existing conversation in one responsive shell. */
export function AgentLiveWorkspace({
  onSelectImage, onSelectReference, onSelectRow, onSelectVersion, onSubmitForm, allowedArtifactOrigins, registry, ...layout
}: AgentLiveWorkspaceProps) {
  const { state, onEvent, labels } = layout;
  const panels = projectLiveLayout(layout, (surface, header) =>
    <AgentLiveSurface surface={surface} header={header} capabilities={state.capabilities}
      onEvent={onEvent} registry={registry} allowedArtifactOrigins={allowedArtifactOrigins}
      onSelectImage={onSelectImage} onSelectReference={onSelectReference} onSelectRow={onSelectRow}
      onSelectVersion={onSelectVersion} onSubmitForm={onSubmitForm} emptyState={labels?.noSurface}
      unsupportedPlugin={labels?.unsupportedPlugin} deniedPlugin={labels?.deniedPlugin} />);
  return <AgentWorkspace {...panels} />;
}
