---
name: auroraview-agent-ui
description: Integrate the AuroraView Agent UI React library into an existing agent chat, browser workbench, or DCC WebView. Use for AgentWorkspace, AgentThread, host-selected targets, streaming conversations, shadcn source installation, or sandboxed MCP App panels.
---

# Integrate AuroraView Agent UI

Find the React entry point, the application's conversation transport, and the
package manager or lockfile. The library requires React 19. Use the application's
existing transport, session IDs, auth, and native browser engine. Follow the
[host contracts](https://github.com/try-auroraview/auroraview-agent-ui/blob/main/docs/contracts.md)
and the complete, CI-type-checked
[host adapter](https://github.com/try-auroraview/auroraview-agent-ui/blob/main/examples/integration/host-workspace.tsx).

## Install

- Use the package when the app consumes a pinned build. Use a built checkout or
  install a tarball produced with `vx just pack` from the pinned source revision.
  Import the components from `@auroraview/agent-ui` and load
  `@auroraview/agent-ui/styles.css` once.
- Use the shadcn block when the user wants editable source. From the pinned
  repository run `vx just install registry`. Install the generated
  `dist/registry/agent-workspace.json` in the consuming shadcn project and import
  the generated components and stylesheet. Respect the app's aliases.

Use the project's Node 22.12+ build instructions. Match the package path and
revision already in the consumer lockfile, or regenerate the lockfile when
changing the dependency.

## Wire the host

1. Render `AgentThread` in an `AgentWorkspace` with the host's history and
   preview slots. Give the parent a bounded height. Use the `dcc` preset for a
   dock and a unique `layoutKey` for each resizable workspace.
2. Pass completed turns as `messages` and the current turn as `pending`. Keep
   its key stable across chunks. `onSend` starts the host request and
   `onCancel` cancels the same run. Replace the pending turn with the committed
   messages when the run completes. Key the thread by session when switching
   conversations should also reset the composer.
3. Supply `targets` only when the host can resolve stable target IDs. Keep the
   selected ID in host state and include it in the host request separately
   from the prompt. Resolve availability again when sending.
4. Add result views through `renderAssistantExtension(messageId)`. For an MCP
   App, pass the message's exact `ui://` URI, a trusted sandbox proxy URL,
   the result, and a resource reader scoped to the result's MCP connection.
   Leave `callTool` unset for read-only views. When enabled, enforce the
   app-visible tool allowlist and the host's approval rules in that callback.
5. Normalize activity and attachments in the host. Use `activityPresentation="trace"`
   for compact execution history. Resolve attachment IDs through the originating
   message/session store; the shared card does not read files.
6. Supply approvals only from a trusted host source. Preserve their origin and
   approval ID, latch submissions in the host, and update final status only from
   the authoritative response. Pending-run approvals belong in `status`, matched
   to `pending.key`; committed approvals belong in `renderAssistantExtension`.
7. For `AgentBrowser`, keep tab IDs, engine history, policy and lifecycle in the
   host. Use `AgentBrowserNativeSurface` to report CSS-pixel bounds to the native
   adapter. Use `AgentBrowserFrame` only for explicitly permitted embed origins;
   never introduce a framing-header bypass as a fallback.
8. Configure color with `data-agent-theme` and shape with `skin`/`decoration`.
   Supply environment/model/permission controls through composer slots. A skin
   does not select models, grant permission, or own persistence.

Check the consuming app's build. Exercise send, stream, cancel, history switching,
and the narrow layout where applicable. For MCP Apps, verify that the sandbox loads,
same-scope requests work, and other resources and tools are refused.
Run `vx just check audit` in this checkout. Contract example typechecks, component
tests and local documentation links are part of `check`; real native/DCC behavior
still needs a separate host integration run.

Read the [integration guide](https://github.com/try-auroraview/auroraview-agent-ui/blob/main/docs/integration.md)
for complete examples and the sandbox contract. Run the
[Studio example](https://github.com/try-auroraview/auroraview-agent-ui/tree/main/examples/studio)
for a working reference with local sample data.
