# Connect the conversation to your host

Read the [ownership and identity contracts](contracts.md) first. Use the
[complete, type-checked host adapter](../examples/integration/host-workspace.tsx)
as the starting point. It takes real host state and handlers through props;
it does not create a transport, simulate a successful request, or choose a DCC.

## Install and mount

Follow the [installation steps](../README.md#install). Load
`@auroraview/agent-ui/styles.css` once and mount the workspace in a flex container
with a bounded height and `min-height: 0` where it nests inside another pane.
The [minimal wrapper](../examples/integration/quickstart.tsx) accepts the exported
`AgentThreadProps` directly.

Use `preset="desktop"` for a workbench or `preset="dcc"` for a dock. Give each
workspace a different `layoutKey`. Saved widths belong to that workspace, not to
a conversation. At narrow container widths, History/Chat/Preview navigation keeps
the conversation mounted. The optional `selectedPanel`/`onPanelChange` pair
lets the host reveal Preview after an attachment opens.

## Adapt and stream messages

| Prop | Supply from the host |
| --- | --- |
| `messages` | Committed `AgentMessage[]`, with stable IDs, normalized `user`/`assistant` roles, and text content |
| `pending` | One `AgentPendingTurn` with stable `key`, original user `input`, and the current assistant `text` |
| `enabled` | Whether a new send is allowed; this is a UI gate, not transport authorization |
| `onSend(content)` | Async handler bound to the current session; include the selected target ID separately |
| `onCancel()` | Async handler bound to the same pending run; omit when cancellation is unsupported |
| `status` | Host-rendered run status or an approval that must appear before the assistant finishes |

1. Create the pending turn once when the host starts a run.
2. Replace its text/activity snapshot as chunks arrive; keep its key stable.
3. On completion, commit the user and assistant messages and clear `pending` in
   the same host update.
4. On cancellation or failure, publish the actual outcome and clear or replace
   the pending state according to the host's transport contract.
5. On reconnect, restore the session snapshot before accepting another run.

Key `AgentThread` by session ID when changing conversations should reset the
draft. Keep that key stable when switching theme/skin or appending stream chunks.
`onSend` and `onCancel` return promises; report failures through host state rather
than leaving a rejection unhandled.

## Route a target

Supply `AgentComposerTargets` with stable IDs, labels, and optional search keywords.
The same picker is available from the @ button and the text trigger. Keep
`selectedId` in host state. At send time, resolve it against the session's current
target registry and enforce access; a target can disappear after it was rendered.
An absent selected target is displayed as unavailable, not silently substituted.

## Show activity and attachments

Normalize events with `readAgentActivities` and attach them to the assistant
message or pending turn that produced them. Tool, command, and diff cards are
read-only. Set `activityPresentation="trace"` for a compact disclosure; use
`AgentActivityTrace` directly when the host also supplies summary or notes.

The allowlisted `auroraview-tool`, `auroraview-command`, `auroraview-diff`, and
`auroraview-activity` fenced JSON forms are display extensions. Invalid or
oversized fences remain Markdown. Parsing them never executes a tool or creates
an approval.

Use `AgentAttachmentList` in `renderAssistantExtension(messageId)`. Supply
`AgentAttachment` records from that message's attachment store. `onOpen` receives
the record; look up its ID in the current session before opening a path or URL.
No path resolver or file reader is built into the component. Omitting `onOpen`
produces a read-only card; an empty list renders nothing. See the attachment
wiring in the [host adapter](../examples/integration/host-workspace.tsx).

## Submit approvals to their origin

Accept approval requests from a trusted host source and validate their shape
with `readAgentApproval`. Preserve `AgentApproval.id` across all surfaces and
retain its originating connection in the host store. The card emits only:

```json
{"approvalId":"scene-save-42","decision":"approve"}
```

The host's decision handler synchronously sets an in-flight latch, then submits
to that recorded origin. It owns asynchronous errors, duplicate prevention,
authorization, and the authoritative response. A successful send does not turn
the card into `approved`. Publish the response snapshot to every subscribed view.
After an ambiguous timeout, query the origin before permitting a retry.

Use `status` for a request whose `runId` matches `pending.key`. After the turn
commits, associate the same record with its assistant message and render it
through `renderAssistantExtension`. That extension is shown only when the
assistant message is no longer running. The host adapter demonstrates both.

Omit `onDecide` for a read-only receipt. `approved`, `rejected`, `cancelled`, and
`expired` have no decision buttons. Approval and successful execution are
different states; show execution through activity cards.

## Render an MCP App

For an MCP tool's declared UI resource, supply `AgentMcpApp` with:

| Prop | Contract |
| --- | --- |
| `resourceUri` | The exact `ui://` URI associated with this tool result |
| `sandboxUrl` | A credential-free HTTP(S) URL for the host's trusted sandbox proxy |
| `readResource` | Reader bound to the connection that produced this result, honoring its abort signal |
| `toolInput` / `toolResult` | Data from the same invocation |
| `hostContext` | Theme/locale supplied by the host |
| `callTool` | Omit for read-only apps; otherwise validate names, arguments, scope, and approval before forwarding |
| `renderError` | Optional rendering for setup/resource errors |

The reader returns exactly one resource with the requested URI and MIME type
`text/html;profile=mcp-app`, using text or base64-encoded UTF-8. The trusted proxy
relays MCP messages and hosts tool HTML in a sandboxed inner iframe. Keep its
production origin and CSP isolated from the application. The
[Studio proxy](../examples/studio/sandbox.html) is a local fixture, not a deployed
production sandbox. See the official
[MCP Apps reference host](https://github.com/modelcontextprotocol/ext-apps/tree/main/examples/basic-host)
for a complete host implementation.

## Connect browser and appearance

Use the [browser guide](browser.md) for native surfaces and the explicit
iframe fallback. Use [appearance configuration](skins.md) for themes, skins,
and host-provided context/model/permission/voice controls. CSS cannot style an
independent WebView or iframe; send its theme through the engine's own context.

## Verify the integration

Run `vx just install check audit` in this checkout and the consumer's own build.
Exercise send, stream, cancel, reconnect, history switching, target disappearance,
and an approval resolved on another surface. Verify the same origin/ID receives
the response. For browser hosts, test native hide/resize/teardown and stale events.
For MCP Apps, test the intended resource and rejection of other resources/tools.

| Symptom | Check |
| --- | --- |
| Approval appears only after a reply | Use `status` for the active run; committed extensions intentionally wait for completion |
| Wrong session handles a click | Bind callbacks to recorded session/connection IDs, not a global active connection |
| Native page covers a modal | Suspend/hide the native surface; map CSS-pixel bounds in the host |
| External page refuses an iframe | Use a native host WebView; the fallback preserves framing restrictions |
| Theme changes only the outer UI | Apply the context change in the embedded document/engine |
