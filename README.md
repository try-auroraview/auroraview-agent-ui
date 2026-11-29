# AuroraView Agent UI

React 19 components for agent conversations in a browser, desktop workbench,
or DCC WebView. Combine resizable history and preview panes, streamed chat,
`@` target selection, and sandboxed MCP Apps. The host supplies its own
transport, session state, and authentication.

![Desktop workspace with session history, an agent conversation, an embedded render timing chart, and a shot preview](docs/images/desktop-workspace.png)

*Actual Studio example running in Chromium with local sample data.*

## Bring the skill into your project

```sh
npx skills add try-auroraview/auroraview-agent-ui --skill auroraview-agent-ui
```

Then ask your agent to use `$auroraview-agent-ui` to connect the workspace to your
existing React app. The skill covers package or shadcn installation, adapting
your message stream, and scoping MCP App callbacks. [Read the skill](skills/auroraview-agent-ui/SKILL.md)

## Add the components

Build the package tarball from a pinned checkout using Node.js 22.12 or newer.

```sh
vx just install pack
```

Install the generated `auroraview-agent-ui-0.1.0.tgz` in your React project with
`npm install /path/to/auroraview-agent-ui-0.1.0.tgz` or the equivalent command for
your package manager.

```tsx
import { AgentAvatar, AgentThread, AgentWorkspace } from "@auroraview/agent-ui";
import "@auroraview/agent-ui/styles.css";

<div style={{ display: "flex", height: "100dvh" }}>
  <AgentWorkspace preset="desktop" layoutKey="studio.desktop" history={history} preview={preview}>
    <AgentThread
      messages={messages}
      pending={pending}
      enabled={connected}
      onSend={sendMessage}
      onCancel={cancelRun}
      assistantIdentity={<AgentAvatar avatar="ST" />}
    />
  </AgentWorkspace>
</div>
```

Pass committed messages and the current streaming turn through props. Use
`preset="dcc"` where the workspace will live inside a dock. At narrow container
widths it switches to panel navigation and keeps the conversation mounted.

<img src="docs/images/compact-workspace.png" alt="The same Studio chat in a narrow workspace with History, Chat, and Preview tabs" width="390" />

## Advanced integration

- Stream, cancel, and restore conversations using the host's run and session IDs.
- Persist widths per workspace and localize the panel and thread controls.
- Route sends through a stable, host-resolved `@` target ID.
- Render approvals, attachments, or a sandboxed MCP App under the reply that produced them.

See the [integration guide](docs/integration.md) for code examples and the
sandbox contract. The [Studio example](examples/studio) combines the workspace,
target picker, and MCP Apps renderer without a backend.

```sh
vx just install demo
```

Open [the local Studio example](http://127.0.0.1:4178/examples/studio/) or
[its compact layout](http://127.0.0.1:4178/examples/studio/?dock).

## Install editable source

Run `vx just registry` in the built checkout, then give
`dist/registry/agent-workspace.json` to shadcn. From your consumer project use
`npx shadcn@4.23.1 add ./agent-workspace.json` with a local copy of the generated
item, or substitute its hosted URL. Import the generated components and
`styles.css` from your configured components directory.

Run `vx just check audit` to build TypeScript and the registry, inspect the npm
pack contents, and audit production dependencies.
