# Desktop component reuse review

The shared workbench adapts presentation from DCC Buddy Desktop. The
installed Desktop release determines which entry points are available.
Keep its locked SDK version until a verified release provides a newer one.

The shared package owns rendering and interaction contracts. DCC-MCP hosts own
connections, file access, permissions, dispatch, and session state. A callback
receives an identity or value; the host decides what it means and where it goes.

## Live review controls

The [Live Workspace](live-workspace.md) uses primitives extracted from
`src/components/ui/WorkspacePrimitives.tsx`. Consumers can also use them
independently through `@auroraview/agent-ui/surface-controls`.

| Desktop pattern | Shared component | Host responsibility |
| --- | --- | --- |
| SurfaceIconButton | `AgentIconButton` | Supply a label, active state, indicator tone and callback |
| Non-wrapping action group | `AgentSurfaceToolbar` | Choose primary controls and secondary actions for the inline disclosure |
| SurfaceActionPill | `AgentSurfaceActionPill` | Supply action or toggle semantics, icon, label and optional trailing content |
| FileReferenceChip | `AgentFileReferenceChip` | Resolve the opaque handle, path, line range, media kind and context menu |
| Integration and provider marks | `AgentIconProvider`, `AgentHostIcon`, `AgentDccIcon` | Verify and mount the [offline host pack](live-viewport-and-icons.md#sharing-a-host-icon-pack) |

Desktop can use the released icon-button primitive immediately. Its current
file adapter retains path parsing, media classification and open actions.
The new surface controls and host icon bridge require a package that exports
these subpaths. Never substitute a floating branch or an unverified tarball.

## Other shared views

| Priority | Desktop source | Reusable part | Changes needed before sharing |
| --- | --- | --- | --- |
| Extracted | `src/components/AgUiWidgets.tsx:52`, `:192` | `DocumentPreviewCard` and `AttachedFileCardList`: preview, type badge, size, open action | Replace `AttachedFileRef` with a small attachment model; localize labels; keep file opening in callbacks. Make file classification replaceable so the package does not own a DCC catalog. |
| Extracted | `src/components/chat/ActivityTraceDisclosure.tsx:108` | Compact execution summary, expandable steps, optional reasoning notes | Normalize `ExecutionStep` in the host; move CueMesh filtering and DCC name stripping out of the view. Use explicit status/kind and labels instead of guessing operation type from text. Keep existing tool/command/diff cards as detail views. |
| Extracted | `src/components/RichMarkdown.tsx:592` | `AgentMarkdown`: code frame, language label, line numbers, copy feedback | Extracted as a standalone view with controlled link/media callbacks. Clipboard failure is reported accurately. The fenced-JSON router stays in the host; the package keeps its streaming Markdown renderer. |
| Extracted | `src/components/AgUiWidgets.tsx` (`choices`, `form`) | Choice rows and parameter fields | Use controlled values and structured callbacks. The current form builds a Chinese prompt and routes `send`/`draft`; prompt construction and submission belong to the host. Validate payloads and keep selection separate from approval. |
| Extracted | `src/components/AgUiWidgets.tsx` (`changed-files`) | Changed-file summary, add/remove totals, expandable paths | Reuse the existing diff preview. Pass stable file identities and an open callback; keep repository resolution and loading outside the card. |
| Extracted | `src/components/AgUiWidgets.tsx` (`link-card`) | Resource link card with title, subtitle, badge, open callback | Keep URL validation and external/in-app navigation policy in the host adapter. |
| Optional package | `src/components/UniversalAssetViewport.tsx:783` | Image/model preview, inspection controls, capture toolbar | It brings Three.js and many loaders and consumes `LoadedWorkspaceFile`. Use a lazy optional package with generic asset descriptors and host-provided URLs; remove prompt generation from the renderer. |
| Low priority | `src/components/qr/SvgQrCode.tsx:250` | SVG QR presentation | Remove the WeCom fallback URL and fixed accessibility label. Audit the custom encoder before sharing it; QR generation is not needed in the base conversation bundle. |

## Keep host adapters separate

| Source | Why the complete component stays in Desktop | Possible shared view |
| --- | --- | --- |
| `src/windows/main/HybridComposer.tsx` | Voice transport, workbench store, DCC catalog, permissions, files, prompt insertion | Attachment strip, target pill, controlled option picker, composer action slots |
| `src/windows/main/RightMultiTabPane.tsx` | Workbench tab state, bridge paths, git data, workspace files, capture actions | Controlled tab strip and preview toolbar, with content supplied as slots |
| `src/components/browser/StandardBrowserSurface.tsx` | Browser navigation and workbench state | Address/status/toolbar presentation |
| `src/components/editor/RightMarkdownEditorSurface.tsx` | CueMesh saving, personal-document rules, `useWorkbenchStore` | Editor toolbar and preview frame with loading/saving callbacks |
| `src/components/viewport/DccLiveViewportSurface.tsx` | CueMesh polling, DCC selection, capture writes to the composer store | Frame presentation with host-supplied pause/capture controls |
| `src/windows/main/WorkspaceFilePickerModal.tsx` | Workspace search, filesystem semantics, attachment mutation | Generic searchable list with host-provided items/actions |
| Brand widgets, instance sidebar, marketplace/feed/settings pages | DCC catalog, branding, account/runtime state, product navigation | Host slots; brand/catalog assets belong in a separate DCC package |

`RichMarkdown` as a whole also stays in the host: it resolves bridge media URLs,
opens external resources, interprets DCC deep links, and dispatches interactive
fences. Its code/attachment/link subviews are the reusable pieces.

## Palette adopted here

`src/themes.css` translates the Desktop `src/styles/tokens.css` dark and light
palettes into scoped `--av-agent-*` tokens. No Tailwind, global resets, Google
Fonts downloads, runtime store, or DCC-specific token names are required.

| Visual role | Desktop token | Shared token | Dark value |
| --- | --- | --- | --- |
| Conversation canvas | `--dcc-canvas` | `--av-agent-canvas` | `#18181b` |
| Header chrome | `--dcc-titlebar` | `--av-agent-chrome` | `#111113` |
| Side pane | `--dcc-pane` | `--av-agent-pane` | `#151518` |
| Cards / composer | `--dcc-card` | `--av-agent-card-bg`, `--av-agent-composer-bg` | `#202024` |
| User message | `--dcc-user` | `--av-agent-user-bg` | `#28282e` |
| Primary text | `--dcc-text` | `--av-agent-text` | `#f0f0f2` |
| Supporting text | `--dcc-secondary` | `--av-agent-muted` | `#b0b0b8` |
| Tertiary text | `--dcc-muted` | `--av-agent-subtle` | `#7e7e87` |
| Primary control | `--dcc-send-bg`, `--dcc-send-fg` | `--av-agent-accent`, `--av-agent-accent-text` | `#f0f0f2` / `#141416` |
| Links | `--dcc-link` | `--av-agent-link` | `#7cb4ff` |

Primary buttons remain neutral; links and execution status use separate tokens.
The Studio uses this palette for its frame and embedded example, with a dark/light
switch. Existing custom token overrides remain supported.

See the [component inventory](component-inventory.md) for the current view
contracts, the [browser guide](browser.md) for native geometry, and
[appearance](skins.md) for host theming.
