# AuroraView Agent UI

React 19 components for agent conversations, approval and activity views, and a
browser workspace in web, desktop, or DCC hosts. Your application owns transport,
session state, permissions, and native browser engines.

![Studio workspace with conversation history and a tool view](docs/images/desktop-workspace.png)

*Local Studio example. The current example also provides neutral dark/light
themes, configurable chat skins, and a browser preview.*

## Install

Use Node.js 22.12 or newer. Build a tarball from a pinned source checkout:

```sh
vx just install pack
```

Install the generated `auroraview-agent-ui-0.1.0.tgz` in your React application.
Import the stylesheet once. This package is not an agent backend.

<!-- example: examples/integration/quickstart.tsx -->
```tsx
import { AgentThread, AgentWorkspace, type AgentThreadProps } from "@auroraview/agent-ui";
import "@auroraview/agent-ui/styles.css";

export function Chat(props: AgentThreadProps) {
  return <main data-agent-theme="dark" style={{ display: "flex", height: "100dvh" }}>
    <AgentWorkspace preset="desktop" layoutKey="app.chat">
      <AgentThread {...props} />
    </AgentWorkspace>
  </main>;
}
```

Supply `messages`, `enabled`, and `onSend` through `AgentThreadProps`. Add `pending`
and `onCancel` for streaming. Use `preset="dcc"` inside a dock. Both presets adapt
to the container width and keep the conversation mounted during panel switching.
The [complete host adapter](examples/integration/host-workspace.tsx) shows scoped
send/cancel, active-run approvals, committed attachments, and native-browser slots.
CI checks these examples against the public package exports.

## Integrate by contract

Start with the [host integration contracts](docs/contracts.md).

| Task | Guide |
| --- | --- |
| Stream, cancel, reconnect, route targets, approvals and MCP Apps | [Conversation integration](docs/integration.md) |
| Connect native browser tabs or permitted embedded pages | [Browser integration](docs/browser.md) |
| Select dark/light themes, chat skins, and composer controls | [Appearance](docs/skins.md) |
| Evaluate further components for sharing | [Desktop reuse review](docs/desktop-reuse.md) |
| Shared component inventory and boundaries | [Component inventory](docs/component-inventory.md) |

The package includes `AgentActivityTrace`, tool/command/diff cards,
`AgentApprovalCard`, attachment cards, `AgentBrowser`, and `AgentMcpApp`.
The additive `AgentMarkdown` provides streaming Markdown with a reusable code
frame and controlled link/media callbacks; the existing `AgentThread` is
unchanged. Effects such as submitting approval, opening a file, or navigating a
native page remain in host callbacks.

## Try the local example

```sh
vx just install demo
```

Open [Studio](http://127.0.0.1:4178/examples/studio/) or its
[compact layout](http://127.0.0.1:4178/examples/studio/?dock).

- Switch Minimal, Studio, and Graphite skins without losing the draft.
- Use Browser for local page navigation, history, tabs, and page quoting.
- Open the Material handoff attachment in the browser preview.
- Select Scene change approval for two views of one in-memory approval record.

The example has no production authentication, agent backend, or native DCC
connection. Its local approval and browser state are fixtures, not native
acceptance evidence. For a production example build, provide an output directory
outside the checkout:

```sh
node node_modules/vite/bin/vite.js build --config examples/studio/vite.config.ts --outDir /path/to/output
```

This includes the Studio, sandbox proxy, and local browser document.

## Install editable source or the integration skill

Run `vx just registry`, copy the generated `dist/registry/agent-workspace.json`
into the consumer project, then run `npx shadcn@4.23.1 add ./agent-workspace.json`.
Import its generated components and `styles.css` from your configured directory.

For agent-assisted integration:

```sh
npx skills add try-auroraview/auroraview-agent-ui --skill auroraview-agent-ui
```

The [integration skill](skills/auroraview-agent-ui/SKILL.md) follows the same host
boundaries. Run `vx just install check audit` to test components, type-check public
examples, validate documentation links, build the registry, inspect package
contents, and audit production dependencies.


### Embedded input controls

Use `AgentComposerFooter` to keep auxiliary controls separate from send and stop.
`AgentVoiceButton` is controlled by the host's recorder. It never requests
microphone access, sends data, or submits the form on its own.
`AgentProjectPicker` takes an optional display name and callbacks. Leave the name
empty until the user explicitly chooses a folder. Keep paths, authorization
and project changes in the native session.
