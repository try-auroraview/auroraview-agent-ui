# Reusable component inventory

This inventory records which AuroraView Agent UI components are shared views and
which behaviors stay in a host adapter. The package owns rendering and
interaction intent; an application owns sessions, transport, authorization, and
native resources. Host adapters for a specific DCC or desktop shell are outside
this package.

## Shared today

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentThread` | Controlled messages/pending turn, streaming text, composer, skins | Session/run IDs, transport, reconnect, send/cancel |
| `AgentMarkdown` | Streaming Markdown, reusable code frame/copy treatment, controlled link/media callbacks | Navigation, media sources, trust, approval |
| `AgentActivityList`, `AgentToolCard`, `AgentCommandCard`, `AgentDiffPreview` | Read-only normalized activity cards | Event normalization, ordering, filtering |
| `AgentActivityTrace` | Compact disclosure and expandable steps | Execution status and step provenance |
| `AgentApprovalCard` | Controlled status and decision intent | Origin connection, idempotency, authorization |
| `AgentAttachmentCard`, `AgentAttachmentList` | Escaped preview and open intent | Stable IDs, file/URL resolution, permissions |
| `AgentPresenceStatus`, `resolveAgentPresencePhase` | Calm Muse-style micro-status pill and normalized turn-phase resolver | Turn lifecycle state and localized detail overrides |
| `AgentChoiceCard`, `AgentParameterForm` | Controlled single-choice and structured parameter form intent | Prompt construction, validation policy, and tool dispatch |
| `AgentChangedFilesCard`, `AgentResourceCard` | Expandable changed-file summary (+/- totals) and inert/callback resource link card | Repository file loading, URL validation, and navigation policy |
| `AgentBrowser`, `AgentBrowserNativeSurface`, `AgentBrowserFrame` | Tab strip, address input, geometry reporting, explicit iframe fallback | Engine, navigation policy, tab state, lifecycle |
| `AgentMcpApp` | AppBridge and trusted resource/sandbox validation | Trusted proxy and connection-scoped tool authorization |
| `AgentWorkspace` | Resizable panes, compact dock adaptation | Panel content and host-built previews |

`AgentMarkdown` is the additive standalone code-view MVP, imported from the
`@auroraview/agent-ui/markdown` subpath. `AgentThread` keeps its own inline lazy
Markdown renderer, public API, styles, and source-registry install; the
standalone component stays out of the root export and the source registry so
registry installs remain self-contained. Both load the same
`@lobehub/streamdown` chunk. The code frame has a
language label, line numbers, and a copy button that reports clipboard failure
accurately. Untrusted Markdown stays content: raw HTML is escaped,
`javascript:`, `data:`, `file:`, and `vbscript:` URLs never reach a callback, and
no link renders as a browser-navigable anchor. Links render as host-driven,
keyboard-accessible controls only when `onLink` is supplied and become inert
text otherwise; media never loads from Markdown and only produces an `onMedia`
request when the host supplies that callback. Approval is never derived from
Markdown.

## Intended follow-up (not implemented here)

These candidates are documented, not built. They need a second concrete
consumer or approved payload contract before implementation.

- **AgentAuthGate / AccountStatus**: controlled states for signed out, signing
  in, expired, and error, with host retry/cancel callbacks. The shared UI must
  never receive or handle credentials or tokens.
- **AgentMediaSurface**: lazy preview with an approved source list, playback,
  error, and caption states, plus host slots. No capture, RTC, or relay in the
  shared package; the host resolves and authorizes every source.
- **Controlled choice/form/resource cards**: only when a second consumer needs
  them. Values and submissions stay controlled; prompt construction and
  approval remain host responsibilities.

Task/session state, transport retries, authentication, playback source,
approvals, and reconnection stay at the consumer boundary. The same package
tarball is intended for web, desktop, and DCC hosts; native acceptance for each
host is separate.
