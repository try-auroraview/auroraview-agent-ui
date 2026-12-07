# Configure conversation appearance

Choose color and structure separately. `data-agent-theme="dark"` or `"light"`
sets the palette on a wrapper. `AgentThread.skin` selects the conversation shape.
This complete wrapper is type-checked against the public API:

<!-- example: examples/integration/appearance.tsx -->
```tsx
import { AgentThread, type AgentThreadProps } from "@auroraview/agent-ui";
import "@auroraview/agent-ui/styles.css";

export function SkinnedChat(props: AgentThreadProps) {
  return <div data-agent-theme="dark" style={{ display: "flex", height: "100%" }}>
    <AgentThread {...props} skin="studio" decoration="constellation" />
  </div>;
}
```

## Choose a skin

| Prop | Values and default |
| --- | --- |
| `skin` | `minimal` (default), `studio`, `graphite` |
| `decoration` | `none` (default), `constellation` |
| `activityPresentation` | `cards` (default), `trace` |

Minimal uses one quiet input frame. Studio adds the double input frame,
context row, round send button, and asymmetric user bubble. Graphite uses
tighter padding and smaller corners. Constellation adds a static particle
texture and top edge; it has no input handling or animation.

Changing these props in place preserves the draft. Changing the React session
key intentionally resets it. Store appearance preferences in the host's existing
settings system; this package does not persist them.

## Supply host controls

| Slot | Placement |
| --- | --- |
| `composerContext` | Environment/project controls above the input |
| `controls` | Model or other controls beside the @ trigger |
| `composerActions` | Permission/voice controls beside Send |

Each slot accepts a React node. The host owns control state and effects: selecting
a model, resolving a project, granting permission, or recording audio. Rendering
a slot does not implement those operations. The
[host adapter](../examples/integration/host-workspace.tsx) passes these slots
through without coupling them to transport.

## Override tokens

`styles.css` already includes `themes.css` and `skins.css`; load it once.
Import the separate CSS exports only when the application supplies its own base
styles. The package fetches no fonts. Its theme prefers locally available Inter
and JetBrains Mono, then platform fonts.

Set color tokens on the theme wrapper. Use `--av-agent-accent` and
`--av-agent-accent-text` for primary buttons, `--av-agent-link` for links, and
`--av-agent-muted` for supporting text. Surface tokens include
`--av-agent-canvas`, `--av-agent-card-bg`, `--av-agent-composer-bg`, and
`--av-agent-user-bg`.

Override structural tokens on the thread after loading the package stylesheet:

```css
.my-workspace .av-agent-thread {
  --av-agent-composer-radius: 18px;
  --av-agent-user-radius: 12px;
}
```

An iframe or native WebView has an independent document; inherited CSS stops at
that boundary. For MCP Apps, send `hostContext.theme` and handle
`ui/notifications/host-context-changed` inside the app. The
[Studio tool view](../examples/studio/timing-view.html) demonstrates that flow.

The Studio skin picker, theme switch and example agent selector are local
presentation state, not a production model or authorization backend.
