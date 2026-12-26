# Host integration contracts

This page defines the boundary between the React package and its host. Exported
TypeScript types in [src/index.ts](../src/index.ts) are the API reference. The
[complete host adapter](../examples/integration/host-workspace.tsx) imports that
public API and is type-checked in CI. Its `HostSession`, `HostActions`, and
`NativeBrowserPanelProps` are example application types, not package exports or
an additional network protocol.

## Ownership

| Surface | Package owns | Host owns |
| --- | --- | --- |
| Conversation | Rendering, composer draft, presentation controls | Session/run IDs, transport, history, reconnect, errors |
| Targets | Picker and selected-target display | Target discovery, selection state, availability and authorization at send time |
| Activity | Validated read-only cards and disclosure state | Event normalization, ordering, filtering, final execution status |
| Approval | Display and decision intent | Origin connection, in-flight latch, authorization, idempotency, final result |
| Attachments | Escaped preview and open intent | Stable IDs, file/URL resolution, permission checks, reading or downloading |
| Browser | Tab strip, address input, callback routing, geometry observation | Engine, tab state, native history, navigation policy, profile and lifecycle |
| MCP App | AppBridge and resource/sandbox validation | Trusted proxy, connection-scoped readers and app-visible tool authorization |
| Appearance | Theme tokens, skins, optional decoration | Model, machine, project, permission and voice controls; preference persistence |
| Tool setup | `AgentInstallPanel` renders host-provided tool/runtime/dependency snapshots and emits `{ type, toolId }` intents | Native-first discovery and binding, existing configuration and login data, VX-only fallback provisioning, installation, command execution, PATH/environment changes, official download resolution, permissions, and feedback |

The package does not supply a gateway, filesystem, approval backend, or native
browser engine. User-intent callbacks request actions; resource loaders and
geometry/lifecycle callbacks also run during mounting, updates, and teardown.
Keep those host handlers idempotent and validate the target and authorization
before producing an external effect.

## Tool setup contract

`AgentInstallPanel` is a controlled view. The host supplies one `AgentInstallTool`
per selectable tool and replaces the snapshot after every discovery or install
transition. The panel never probes the machine, runs a command, edits PATH,
opens a URL, requests credentials, or changes a configuration directory.

For a first-run flow, the host should expose a detected native runtime as the
first runtime option and keep `selectedSource: "native"` when the existing
runtime and session are usable. Its `configuration: "preserved"` state should be
visible in the option metadata. If no native runtime exists, the host can expose
the VX option and select it. A native option with `invalid`, `conflict`, or
`authentication: "required"` remains an explicit state so the UI does not turn
it into a fresh-install request.

VX-managed Node.js and npm belong in `dependencies` with `source: "vx"`. Pass an
`environmentNotice` when the command needs a new terminal or when PATH remains
unchanged. The panel has no PATH-writing action. `installCommand` is display-only
input from the trusted host. Copy, install, retry, login, official-download,
recheck, runtime selection, and feedback buttons only emit a typed action with
the tool ID. The host performs the effect and publishes the resulting status.

## Identity and update rules

| Identifier | Required behavior |
| --- | --- |
| `AgentMessage.id` | Stable and unique within the displayed session. The thread renders `user` and `assistant` roles; normalize other runtime roles in the host. |
| `AgentPendingTurn.key` | One stable run ID across stream chunks. Pending message IDs are `<key>-user` and `<key>-assistant`; do not collide with committed message IDs. |
| `AgentTarget.id` | Resolve against the same session again when sending; a visible target may have disconnected. |
| `AgentApproval.id` | Preserve the origin's ID across all views and responses. A host may need an additional connection/session scope when IDs are not globally unique. |
| `AgentAttachment.id` | Resolve against the message/session attachment store when opening; it is not an implicit filesystem path. |
| `AgentBrowserTab.id` | Route every action and engine event to this tab. Do not substitute the current global active tab. |

Supply new snapshot objects/arrays when state changes. Replace a completed
pending turn with its committed messages and clear `pending` in one host update.
On reconnect, restore the host snapshot before accepting a new run. A React key
of the session ID resets a draft on session change; keep that key stable when
changing a skin, theme, or the text of a pending turn.

## Callback completion

`onSend` and `onCancel` return promises. They must target the captured session and
run and handle transport failures in the host store. Other intent callbacks,
including `onDecide`, browser actions, and attachment opening, return `void`.
Their host handlers must own asynchronous errors and publish loading/error
snapshots; passing an uncaught async function does not give the view error
handling. A fulfilled request is not proof that an operation finished.

Approval requests enter through a trusted host source, never model Markdown.
`readAgentApproval` checks the normalized shape, not trust or authorization.
The rendered decision is:

```json
{"approvalId":"scene-save-42","decision":"approve"}
```

Keep the origin connection alongside that ID in the host. Set `submitting`
synchronously and prevent duplicate requests before starting I/O. Publish the
origin's result to every subscribed view. On an ambiguous timeout, read back the
origin state before allowing retry. `approved` authorizes work; execution success
is a separate activity status.

`renderAssistantExtension` is called for committed replies after their running
state ends. While a run waits for approval, use the thread's `status` slot and
match the view to `pending.key`. Move the same approval record to its committed
message on completion. The complete host adapter demonstrates both placements.

## Browser and native lifecycle

`AgentBrowser` requires `renderSurface`. It does not select a native engine or
silently fall back to an iframe. The host updates `url`, `title`, `status`,
`canGoBack`, and `canGoForward` from the actual engine. An unavailable active ID
displays the first remaining tab; this fallback does not emit `onSelect`.

`AgentBrowserNativeSurface` reports tab identity, visibility and viewport-relative
CSS-pixel bounds. The host maps coordinates, serializes native operations,
rejects stale generations, and owns destruction. Pass `suspended` while a host
modal covers a native child. A `visible: false` report requests hiding, not
destroying. Single-child hosts must not let an inactive tab's update hide or
navigate the active child's session. See the [browser guide](browser.md).

`AgentBrowserFrame` is an explicit alternative for embeddable pages. It rejects
initial URLs outside `allowedOrigins`; it does not police later redirects or
page navigation. It rejects `about:blank`, even though the address resolver and
native-browser route allow that address. The iframe load event is not reliable
evidence of cross-origin page availability. Use the native route for full sites.

## Acceptance evidence

CI checks public-API host examples, component interaction tests, local Markdown
links, JSON examples, registry generation, package contents, and production
dependency audit. These checks establish the React/host contract, not native DCC
connectivity. Native acceptance additionally needs the real host, engine events,
window/geometry mapping, teardown and approval round trips. The Studio is a
local fixture; it does not supply production authentication, models, or a gateway.

Continue with [conversation integration](integration.md), [unified transcript](transcript.md), [browser integration](browser.md),
[workbench HUD & observability](workbench-hud.md), or [appearance configuration](skins.md).
