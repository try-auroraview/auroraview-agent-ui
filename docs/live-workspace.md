# Live Workspace Contract

`AgentLiveWorkspace` extends `AgentWorkspace` with an opt-in, host-agnostic declarative surface layer. It preserves the chat-first default while letting an explicit user request or permitted agent proposal promote a deterministic content surface (`AgentImageGallery`, `AgentDataTable`, `AgentParameterForm`, or `AgentArtifactSurface`) and dock the same active conversation alongside it.

## Ownership Boundaries

1. **Agent UI SDK (`@auroraview/agent-ui`)**: Renders a versioned declarative model (`auroraview.live-workspace/v1`), preserves draft/IME/scroll/controls across layout switches, validates event deduplication and revision checks in the pure reducer, and emits typed user intents.
2. **Host or Domain SDK**: Owns authoritative data, capability permissions, readback verification, and applying scoped edits. Disabled or unsupported capabilities return explicit `denied` or `unsupported` receipts.
3. **CueMesh / Library Store**: Owns durable checkpoint persistence via `AgentArtifactRef` (`id`, `version`, `digest`, `source`, `taskId`, `sessionId`, `label`). The renderer never writes files or creates a private artifact database.

## State and Receipts

Use `createAgentLiveWorkspaceState`, `applyAgentLiveWorkspaceEvent`, and `inspectAgentLiveWorkspace` from `@auroraview/agent-ui/live-workspace-model`:

- **Layout modes**: `chat-first` (default), `surface-focus`, and `split`, with `dockSide` (`left` or `right`) and narrow-screen `compactPane` switching.
- **Pin override**: When `layout.pinned` is `true`, agent `layout.propose` events are rejected with `reason: "layout-pinned"`.
- **Incremental patches**: `surface.patch-node`, `surface.set-value`, and `surface.set-cell` replace only the targeted node object, leaving unaffected nodes untouched.
- **Optimistic concurrency**: Supplying a stale `baseRevision` returns a `conflict` receipt without mutating the surface.
- **Deduplication**: Replaying an already-processed `eventId` returns a `duplicate` receipt with no state change.

## Third-Party Plugin Registration

Register additional declarative surface types explicitly through the `registry` prop and validate metadata with `validatePluginSurfaceDescriptor`. Arbitrary HTML/JS execution and privileged host command injection are not allowed; unregistered `pluginType` values render an explicit unsupported receipt instead of running untrusted content.

```tsx
import { AgentLiveWorkspace, validatePluginSurfaceDescriptor } from "@auroraview/agent-ui/live-workspace";

const descriptor = {
  pluginType: "acme.scene-summary",
  displayName: "Scene summary",
  version: "1.0.0",
};

const check = validatePluginSurfaceDescriptor(descriptor);
if (check.ok) {
  // Pass renderer in <AgentLiveWorkspace registry={{ [descriptor.pluginType]: renderSummary }} ... />
}
```

## Current Scope

This SDK slice covers the versioned contract, reusable `AgentLiveWorkspace` component, integration example, and automated unit/DOM tests. Native desktop window integration, DCC host acceptance, and cross-client handoff remain in downstream host repositories.
