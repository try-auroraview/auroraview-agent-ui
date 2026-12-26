# Unified Streaming Transcript (`@auroraview/agent-ui/transcript`)

`AgentTranscript` provides one reusable, host-agnostic renderer for streaming rich content, AG-UI event snapshots/deltas, and isolated MCP Apps across Desktop and embedded DCC assistant panels.

## Subpath exports

- `@auroraview/agent-ui/transcript` — `AgentTranscript` component plus all reducer, projection, and authorization helpers.
- `@auroraview/agent-ui/transcript-model` — Dependency-free `auroraview.transcript/v1` schema, deterministic reducer, safe RFC 6902 JSON Patch helper (`applyJsonPatch`), and MCP App tool authorization gate (`authorizeMcpToolCall`).
- `@auroraview/agent-ui/transcript-fixture` — Single shared deterministic protocol fixture (`TRANSCRIPT_PROTOCOL_FIXTURE` and `createTranscriptFixtureEvents`).
- `@auroraview/agent-ui/transcript.css` — Scoped stylesheet built on `--av-agent-*` dark/light tokens (also imported by `@auroraview/agent-ui/styles.css`).

## Reused Agent UI primitives

- `AgentToolCard` & `AgentDiffPreview` for tool call lifecycle and unified diffs.
- `AgentAttachmentList` for files/images plus safe HTTP(S)/same-origin `<audio controls>` playback.
- `AgentApprovalCard` for read-only or host-controlled approval decisions.
- `AgentMcpApp` wrapped with explicit capability and allowlist checks (`authorizeMcpToolCall`).
- `AgentSessionTimeline` and `AgentPresenceStatus` for run steps and status badges.
- `AgentAlertBanner`, `AgentBadge`, and `useConversationScroll` for typed fallbacks, cursor counters, and scroll-position preservation during streaming.

## Protocol guarantees

| Concern | Contract |
| --- | --- |
| Schema version | `auroraview.transcript/v1`; unknown schemas render a visible `unsupported` fallback block. |
| Provenance | Every block keeps `source`, `eventId`, `cursor`, and optional `provider`, `nativeSessionId`, `turnId`, `timestamp`. |
| Snapshots & deltas | `STATE_SNAPSHOT` replaces state; `STATE_DELTA` applies bounded RFC 6902 `add`/`replace`/`remove` and blocks `__proto__`, `constructor`, and `prototype`. |
| Reconnect & replay | `reconnectCursor` advances monotonically. Duplicate `eventId` values increment `duplicateCount`; stale `cursor <= lastCursor` events increment `staleCount`. |
| Disabled marker capability | When `capabilities.markers === false` (or `historical: true`), markers render strictly read-only with `historicalReadOnly: true`, an explicit hint, and zero revival controls. |
| Typed unsupported fallback | Unknown events, unsupported schemas, or disabled capabilities render an `AgentAlertBanner` carrying the raw event type, reason, and summary instead of silently dropping data. |
| Isolated MCP Apps | `AgentMcpApp` runs only when `sandboxUrl`, `readMcpResource`, and `capabilities.mcpApps !== false` are present; unauthorized tool calls are refused via `authorizeMcpToolCall` before reaching the host. |
| Security | Markdown escapes raw HTML, blocks `javascript:`/`vbscript:`/`data:`/`file:` URLs, and never renders navigable `<a href>` elements; audio URLs are validated with `isSafeTranscriptUrl`. |

## Consumer coordination

- **Desktop external conversation reference & continuation (`dcc-mcp/dcc-mcp-desktop#281`)**: Feed mapped host events into `reduceTranscriptBatch`, keep `showProvenance` enabled to display source/cursor lineage, and pass `markers: false` when a provider does not support live markers so historical markers remain read-only.
- **Desktop unified Skill/Plugin/MCP management (`dcc-mcp/dcc-mcp-desktop#282`)**: Pass the runtime's effective `allowedMcpTools` and capability flags directly into `AgentTranscript` and `authorizeMcpToolCall`; disabled or unsupported capabilities surface visibly without false success.

See [host integration contracts](contracts.md) and the [type-checked integration example](../examples/integration/transcript.tsx).
