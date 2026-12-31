# Live Workspace

`AgentLiveWorkspace` keeps the same conversation mounted while a user opens a
review, docks chat on either side, splits the available width evenly or returns to
chat. The host supplies typed data, session identity and authoritative receipts.

## Choose the smallest view

An existing host can opt into local layout controls on its current
`AgentWorkspace` without introducing a second conversation or data store.
Give `livePreview` a stable surface and session ID. When the host changes,
use a different opaque `scopeKey` to reset the previous layout and pin. The
launcher only appears for an enabled, visible inspector. Hosts keep their
existing preview and compact navigation when the feature is disabled.

```tsx
import { AgentWorkspace, type AgentWorkspaceProps } from "@auroraview/agent-ui";

export function Inspector(props: AgentWorkspaceProps & { sessionId: string }) {
  const { sessionId, ...workspace } = props;
  return <AgentWorkspace {...workspace}
    livePreview={{ surfaceId: "inspector", sessionId, labels: { launch: "Focus preview" } }} />;
}
```

Use the controlled layer below when a host needs incremental data edits,
programmatic layout events or checkpoint receipts.

| Import from `@auroraview/agent-ui/live-workspace` | Use |
| --- | --- |
| `AgentLiveWorkspace` | A complete responsive chat, history and work surface. Pass the existing conversation as children. |
| `AgentLiveSurfaceLauncher` | An explicit, revision-bound open action inside a message or toolbar. Hidden for missing surfaces and denied promotion. |
| `AgentLiveSurface` | One work surface in a native dock or existing preview tab. The header is an optional slot. |
| `AgentLiveSurfaceHeader` | Same-session surface picker, revision and checkpoint details, pin, dock, split, save and restore. |
| `AgentLiveSurfaceNode` | A single node bound to its surface and host callbacks. |
| `AgentLiveReceiptNotice` | A status banner for rejected, denied, unsupported and conflicting operations. |

Import `@auroraview/agent-ui/styles.css` once for the complete component styles.
A host assembling CSS by feature can load `live-workspace.css` alongside its
selected content styles and theme.

```tsx
import { useReducer } from "react";
import {
  AgentLiveWorkspace, AgentLiveSurfaceLauncher,
} from "@auroraview/agent-ui/live-workspace";
import {
  applyAgentLiveWorkspaceEvent, createAgentLiveWorkspaceState,
  type AgentLiveSurfaceModel, type AgentLiveWorkspaceEvent,
} from "@auroraview/agent-ui/live-workspace-model";
import "@auroraview/agent-ui/styles.css";

export function Review({ surface, children }: {
  surface: AgentLiveSurfaceModel;
  children: React.ReactNode;
}) {
  const [state, dispatch] = useReducer(
    (prev: ReturnType<typeof createAgentLiveWorkspaceState>, event: AgentLiveWorkspaceEvent) =>
      applyAgentLiveWorkspaceEvent(prev, event).state,
    surface,
    initial => createAgentLiveWorkspaceState({ surfaces: [initial] }),
  );
  return <AgentLiveWorkspace state={state} onEvent={dispatch}
    header={state.layout.mode === "chat-first" &&
      <AgentLiveSurfaceLauncher state={state} surfaceId={surface.id} onEvent={dispatch} />}>
    {children}
  </AgentLiveWorkspace>;
}
```

The example initializes one session. Mount it with a different React key when the
active session changes. Feed validated updates for that session through the
reducer. Keep host approval, cancel and disconnect controls in `header`, `notices`
or `footer` so they remain available when a compact pane hides the conversation.

An existing `AgentWorkspace` host can keep its ordinary `preview`,
`previewVisible`, `selectedPanel`, `onPanelChange` and `resizeLabels` props.
A promoted review hides the existing inspector in an inert container. Restoring
the previous layout reveals the same React subtree and the host's previous
selection. Use `AgentOverlayProvider` to suspend native children while the
inspector is covered. Native engines and navigation history remain host-owned.
Set `layout.primaryPercent` for a custom review width independent of
`layout.previewPercent` for the inspector.

To promote the inspector itself, register a surface with a stable ID and
`nodes: []`, pass that ID as `previewSurfaceId` and keep `previewVisible` true.
The existing preview remains mounted in the same slot. The shared toolbar and
layout wrap it without creating a second browser, editor or native child.
Only bind a host-authorized surface ID to that slot.

## Layout and edits

- The default is `chat-first`. Promotion allocates 64% of the room remaining after
  history to the work surface. Split starts at 50%. Minimum panel widths, host
  overrides and user resizing take precedence. A stable `layoutKey` stores these
  proportions separately from ordinary previews. The history pane stays first.
- `layout.pinned` blocks agent suggestions, moves, restores and unpinning.
  The user can still change the layout. Compact navigation uses the measured
  container, supports top or bottom controls and keeps the panes mounted.
- `surface.patch-node`, `surface.set-value` and `surface.set-cell` preserve the
  identities of unchanged siblings. Table columns opt into direct editing with
  `editor: "number"` or `editor: "text"`. Enter or blur commits, Escape cancels,
  and IME confirmation stays with the editor. The revision at focus guards a
  pending edit against a newer streamed revision.
- `references` nodes take `items` with an opaque `id`, display `label`, optional
  `badge` and optional `app`. `changed-files` nodes reuse the existing diff card.
  `onSelectReference` receives surface ID, node ID and reference ID. The host
  resolves access. Images, table rows, form submission and artifact versions
  have separate callbacks.
- The state schema remains `auroraview.live-workspace/v1`. An event ID identifies
  one operation. The reducer remembers 256 IDs and the latest 64 receipts.
  `inspectAgentLiveWorkspace` reports the layout, compact selection, capabilities,
  revisions and latest receipt. Persistent replay tracking belongs to the host.
- Use `baseRevision` for edits, layout changes and save results. A conflict keeps
  the current data. Fetch the authoritative version before a deliberate retry.
  A host registers a refreshed surface under the same ID only with the same
  task/session identity and a newer revision.

## Persistence and content policy

Pass `onPersistArtifact` to request a checkpoint. The save action is unavailable
during a pending save or without `artifact.persist`. Only the host supplies
`artifact.receipt` events. A successful checkpoint can attach an `AgentArtifactRef`
with ID, version, digest, source, task and session identity. Further edits clear
the saved indicator and retain the last reference. CueMesh or the embedding
application owns storage and readback.

Supply `allowedArtifactOrigins` on the host component to enable remote artifact
previews. An allowlist on a node can only narrow this policy. Inline HTML uses
an iframe with an empty sandbox permission set. Direct interactive applications
belong in a host-registered component with the existing trusted bridge.

## Register a host component

Keep the registry and renderer identities stable. Simple function entries remain
supported. A descriptor entry also checks required capabilities and an optional
domain validator before React mounts the component.

```tsx
import type { AgentLiveSurfaceRegistry } from "@auroraview/agent-ui/live-workspace";

const registry: AgentLiveSurfaceRegistry = {
  "studio.summary": {
    descriptor: {
      pluginType: "studio.summary", displayName: "Summary", version: "1.0.0",
      capabilities: ["surface.edit"],
    },
    accepts: props => typeof props.summary === "string",
    render: ({ node }) => <p>{String(node.props.summary)}</p>,
  },
};
```

Pass `registry` to the workspace or a standalone surface. Only explicitly owned
keys resolve. Unknown, denied and invalid registrations produce local status
messages. Treat all wire data as untrusted and authenticate the event source in
the adapter before dispatch. A presentation callback cannot grant authority.

## Render a Desktop A2UI document

The optional `@auroraview/agent-ui/a2ui` entry supports the Desktop
`a2ui.v1` profile. This is a specific 12-component subset. It accepts columns,
rows, cards, text, buttons, lists, list items, text fields, checkboxes,
progress bars, approved raster images and dividers. It never applies document
styles, HTML or callbacks. Use the React-free `a2ui-model` entry for validation.

```tsx
import { AgentA2UISurface, normalizeAgentA2UISurface, type AgentA2UIActionEvent } from "@auroraview/agent-ui/a2ui";

export function Tab({ payload, session, submit }: {
  payload: unknown;
  session: string;
  submit: (event: AgentA2UIActionEvent) => void;
}) {
  const surface = normalizeAgentA2UISurface(payload);
  if (!surface) return <p role="status">Invalid review document</p>;
  return <AgentA2UISurface surface={surface} scopeKey={session} onAction={submit} />;
}
```

Use `createAgentA2UIRegistration({ onAction })` under the `"a2ui.v1"`
registry key to embed the same view inside a Live Workspace. Put the
document in the plugin node's `props.document`. Keep the registration stable.
The enclosing edit capability controls the inputs and actions. The adapter
preserves local fields across revisions of one document and clears them on
scope, source agent or document changes. A host may control data explicitly
with `values` and `onChange`. Only reachable fields are submitted.

An action supplies its component ID, document ID, revision, source agent,
scalar context and separate field values. The host decides which values to
forward and where to dispatch. Unknown nested action data disables the action.
Without `allowImage(src, componentId)`, an image is displayed as its alternative
text. Explicitly authorize only scoped, permitted raster sources.

The normalizer accepts direct documents, `surface`, `message.createSurface`
and the first surface in a bounded `messages` envelope. It accepts up to 128
components, 32 children per container and 12 levels below the root. It rejects
ambiguous IDs, missing references, cycles, repeated children and foreign
protocols. Unreachable controls cannot contribute values to an action.
Blueprints, Spaces, event routing and session persistence stay with the host.

## Local review

The [typed example](../examples/integration/live-workspace.tsx) runs in
[Studio](http://127.0.0.1:4178/examples/studio/?live-workspace) after building
the package. Open the review, change one cell, try `主光 0.6` in the conversation,
then save and inspect a read-only checkpoint. Try the same flow with a narrow
dock, and restore chat to see the draft. The local host keeps one disposable
checkpoint in memory. External Library persistence, a running agent and native
DCC scene edits require their own host integrations.
