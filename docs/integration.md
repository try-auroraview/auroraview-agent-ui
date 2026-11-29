# Integration guide

## Stream a conversation

Keep session state in the host and pass a snapshot to the thread. Use stable message
IDs. During a run, retain the last committed messages and update only the text of
the pending turn.

```tsx
<AgentThread
  key={session.id}
  messages={session.messages}
  pending={session.pending}
  enabled={connection.ready}
  onSend={(content) => transport.send({ sessionId: session.id, content, targetId })}
  onCancel={() => transport.cancel({ runId: session.activeRunId })}
  formatTime={(date) => timeFormatter.format(date)}
/>
```

Create `pending` once with `{ key, input, text, createdAt }`, where `key` is the
run ID. On completion, commit the user and assistant messages and clear
`pending` in the same state update. Reset or restore the host state on reconnect
before submitting another run. Key the thread by session if switching sessions
should reset the composer draft.

## Adapt to a dock

Put the workspace inside a height-constrained flex container. Give each surface a
different `layoutKey` so saved widths can persist independently. The workspace
uses its container width, including when a WebView is docked inside a wider app.

```tsx
<div style={{ display: "flex", height: "100dvh", minHeight: 0 }}>
  <AgentWorkspace
    preset="dcc"
    layoutKey="studio.dock"
    layout={{ compactBelow: 840, historyPercent: 24, previewPercent: 30 }}
    history={<SessionList />}
    preview={<ShotPreview />}
    selectedPanel={panel}
    onPanelChange={setPanel}
    labels={{ history: "Sessions", conversation: "Chat", preview: "Shot" }}
  >
    <StudioThread />
  </AgentWorkspace>
</div>
```

Use `previewVisible` to control whether the preview is available. On a wide
surface, a separator can be dragged or adjusted with the arrow keys. On a narrow
surface, panel navigation keeps the conversation mounted when changing panels.

Override `--av-agent-text`, `--av-agent-muted`, `--av-agent-border`,
`--av-agent-accent`, `--av-agent-user-bg`, and `--av-agent-composer-bg` on a
container that wraps the workspace. Use the thread's `labels` and workspace's
`resizeLabels` for localized control names.

## Give each agent an identity

`AgentAvatar` accepts a short label, a web image URL, an
`open-bot-avatar:<preset>` selector, or a validated Open Bot Avatar definition.
Use `avatarPresets` to populate a preset picker and `validAvatar` to check
imported definitions before saving them. Presets and JSON avatars render
locally.

## Route a message to a host target

Supply `targets` with stable IDs, display labels, and search keywords. The
composer exposes the same picker from its `@` button and text trigger.

```tsx
<AgentThread
  messages={messages}
  enabled={connected}
  targets={{ items: availableTargets, selectedId: targetId, onSelect: setTargetId }}
  onSend={async (content) => {
    const target = targetId ? await resolveTarget(targetId) : undefined;
    await send({ content, target });
  }}
/>
```

Resolve the selected ID against the current host session when sending. The target
can go away after the picker has rendered.

## Render MCP Apps under a reply

Store extensions alongside their assistant message IDs. Use
`renderAssistantExtension` for tool views, approvals, or attachments. MCP Apps
use the official MCP Apps AppBridge. Supply the resource URI declared by the tool
and route each callback through the connection that produced the result.

```tsx
<AgentThread
  messages={messages}
  enabled={connected}
  onSend={send}
  renderAssistantExtension={(id) => {
    const view = viewsByMessage.get(id);
    if (!view) return null;
    return (
      <AgentMcpApp
        toolName={view.toolName}
        resourceUri={view.resourceUri}
        sandboxUrl={trustedSandboxProxy}
        readResource={({ uri }, { signal }) =>
          view.connection.readResource({ uri }, { signal })
        }
        toolInput={view.arguments}
        toolResult={view.result}
        hostContext={{ theme: "dark", locale: "en-US" }}
      />
    );
  }}
/>
```

The reader returns a single resource with the exact URI and MIME type
`text/html;profile=mcp-app`. Text and base64 UTF-8 payloads are supported. The
sandbox proxy is a trusted HTTP(S) page supplied by the host. It relays MCP
messages and renders tool HTML in an inner sandboxed iframe without same-origin
access. Prefer an isolated proxy origin and a restrictive CSP for production.
Treat the same-origin proxy in the Studio example as a local fixture. [MCP Apps reference host](https://github.com/modelcontextprotocol/ext-apps/tree/main/examples/basic-host)

The sample above is read-only. To enable tool calls, supply `callTool`. Validate
the tool name and arguments against the app-visible tools for that connection,
then apply any required write approval before forwarding. Use `renderError` to
present a setup error in the same conversation.
