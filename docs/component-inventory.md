# Reusable component inventory

This inventory records which AuroraView Agent UI components are shared views and
which behaviors stay in a host adapter. The package owns rendering and
interaction intent; an application owns sessions, transport, authorization, and
native resources. Host adapters for a specific DCC or desktop shell are outside
this package.

For the capability-group gap tracking matrix (implemented / reusable existing /
partial / absent / app-specific) and slice sequencing, see
[Interaction Capability Coverage Matrix](interaction-capability-matrix.md).

## Shared today

### Theme & Customization

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentThemeProvider`, `useAgentUiConfig`, `AGENT_DEFAULT_UI_CONFIG`, `AGENT_PALETTE_PRESETS`, `AGENT_SKIN_PRESETS` | Scoped `data-agent-*` wrapper (theme, palette, skin, density, radius, weight, decoration, activity mode, dock), nested config merge, sanitized CSS token overrides, optional occlusion bridge | Preference persistence, OS/host theme detection, native surface suspension |
| `AgentAppearancePanel` | Controlled theme, palette, skin, density, radius, activity view, and decoration controls emitting partial `AgentUiConfig` patches | Settings storage, default profiles, and workspace sync |

### Conversation & Composer

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentThread` | Controlled messages/pending turn, streaming text, `@` targets, `$` skills, `/` commands, composer slots (`composerTop`, `composerContext`, `controls`, `composerActions`), draft bridge, message actions, skins, density, activity presentation | Session/run IDs, transport, reconnect, send/cancel, target/skill/command resolution, retry/fork/edit/feedback effects |
| `AgentMarkdown` (`@auroraview/agent-ui/markdown`) | Streaming Markdown, reusable code frame/copy treatment, controlled link/media callbacks | Navigation, media sources, trust, approval |
| `AgentOptionPicker` | Searchable grouped listbox popover for model, provider, or preset selection with keyboard navigation and overlay occlusion | Available options, active selection, model/provider routing |
| `AgentEffortPicker`, `AgentEffortSignalBars`, `AGENT_DEFAULT_EFFORT_OPTIONS` | Reasoning effort selector with signal-bar icons built on `AgentOptionPicker` | Effort-to-request parameter mapping and model capability checks |
| `AgentModeSelector` | Segmented radio group or popover picker for execution/permission modes with tone accents | Execution mode policy, sandbox enforcement, permission grants |
| `AgentContextMeter` | Token budget progress ring and breakdown popover (input/output/cached/reasoning tokens, session total, cost, rate limit, auto-compact/compact/memory intents) | Token accounting, pricing, compaction execution, memory viewer |
| `AgentPromptQueue` | Collapsible queued follow-up prompt list with steer, edit, remove, and clear-all intents | Queue ordering, interruption/steering transport, draft handoff |
| `AgentComposerChips` | Dismissible/inspectable context chips (`file`, `image`, `target`, `skill`, `quote`, `scene`, `thread`) with safe preview URL validation and overflow toggle | Attachment/context storage, file resolution, chip inspection |
| `AgentPromptSuggestions` | Starter card or pill grid for empty states and follow-up prompts | Suggestion generation and prompt submission |
| `AgentComposerFooter`, `AgentProjectPicker`, `AgentVoiceButton` | Auxiliary composer footer layout, controlled folder display/picker trigger, controlled microphone state button | Directory handles, native dialogs, microphone permissions, audio capture/transcription |
| `AgentAvatar`, `avatarPresets`, `validAvatar` | Deterministic SVG bot avatar presets, validated JSON avatars, or explicit HTTP(S) image/monogram rendering | Identity assignment and avatar URL trust |
| `AgentPresenceStatus`, `resolveAgentPresencePhase` | Calm Muse-style micro-status pill and deterministic turn-phase resolver | Turn lifecycle state and localized detail overrides |
| `CompositionBoundary`, `editsText`, `formatElapsedDuration`, `useActivityClock`, `useSmoothStreamedText` | IME/WebView Enter-key guard, DCC viewport shortcut isolation predicate, live elapsed clock, smooth text reveal hook | Native keystroke routing and stream buffering |

### Streaming & Reasoning Cards

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentActivityDots` | Calm 3-dot staggered pulse indicator (`compact`, `regular`, `typing`), reduced-motion safe | Active run state |
| `AgentStreamingCard` | Reusable live streaming card primitive (`card`, `inline`, `borderless`) with smooth text reveal, live elapsed clock, progress bar, collapsible body, and header/footer slots | Stream lifecycle, progress telemetry, cancel/retry actions |
| `AgentReasoningCard` | Borderless chain-of-thought disclosure with monochrome steps, live elapsed clock, token count, display modes (`minimal`, `steps_only`, `expanded`, `hidden`), and `onOpenFile` intent | Reasoning stream normalization, visibility preferences, file opening |
| `AgentPlanCard` | Dynamic multi-step plan and checklist card with progress bar, step selection, and approve/reject/edit actions | Plan state machine, approval persistence, execution dispatch |
| `AgentSubagentCard`, `AgentSubagentList` | Multi-agent / specialist trace cards with role tones (`lead`, `model`, `rig`, `skin`, `anim`, `param`, `lookdev`, `code`), pending approval counts, and inspect/cancel/return-to-parent intents | Subagent orchestration, session navigation, cancellation |
| `AgentCitationPill`, `AgentSourcesCard` | Inline `[n]` citation markers and expandable grounding sources strip; zero `<a href>` navigation, blocks unsafe URL schemes | Source ranking, URL authorization, external/browser opening |
| `AgentCheckpointBar` | Timeline checkpoint divider with file count, timestamp, and compare/restore intents | Snapshot storage, diff computation, rollback execution |
| `AgentTurnRecoveryCard` | Classified interrupted-turn alert card with hint, collapsible raw log, retry, and start-fresh intents | Failure classification, retry transport, session reset |
| `AgentActivityList`, `AgentToolCard`, `AgentCommandCard`, `AgentDiffPreview`, `parseUnifiedDiff`, `readAgentActivities`, `mergeAgentActivities`, `parseAgentActivityFences` | Read-only normalized tool, command, and unified-diff cards plus allowlisted fence parsers | Event normalization, ordering, filtering, execution provenance |
| `AgentActivityTrace` | Compact disclosure and expandable execution step list | Execution status and step provenance |

### Interactive & Approval Cards

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentApprovalCard`, `readAgentApproval` | Controlled approval status and decision intent (`approve`, `reject`, or custom options) | Origin connection, in-flight latch, idempotency, authorization, final result |
| `AgentChoiceCard`, `AgentParameterForm` | Controlled single-choice decision card and structured parameter form intent | Prompt construction, validation policy, and tool dispatch |
| `AgentChangedFilesCard`, `AgentResourceCard` | Expandable changed-file summary (`+`/`-` totals) and inert/callback resource link card | Repository file loading, URL validation, and navigation policy |
| `AgentAttachmentCard`, `AgentAttachmentList` | Escaped attachment preview and open intent | Stable IDs, file/URL resolution, permissions |

### Overlays

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentOverlayProvider`, `useOverlayOcclusion` | Reference-counted overlay occlusion context notifying hosts when open overlays transition between `0` and `>0` | Hiding or suspending native HWND/WebView/viewport child surfaces |
| `AgentDialog` | Accessible modal dialog (`sm`, `md`, `lg`) with Tab focus loop, focus restore, Escape/backdrop close, and occlusion registration | Open state and destructive/confirmation actions |
| `AgentDrawer` | Accessible left/right slide-over drawer with custom width, focus management, and occlusion registration | Open state and drawer panel content |
| `AgentContextMenu` | Viewport-clamped keyboard-navigable menu with icons, shortcuts, separators, danger tone, and occlusion registration | Anchor coordinates, menu item permissions, command execution |

### Workbench & Media Review

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentWorkspace` | Resizable history/conversation/preview panes, `desktop`/`dcc` presets, optional header/footer, `dockPosition` hint, compact mode navigation | Panel content, persisted layout policy, host-built previews |
| `AgentLiveWorkspace`, `AgentLiveSurfaceLauncher` | Promote a registered surface, dock the same chat, split, pin and restore | Session identity, authorized events and compact access to critical actions |
| `AgentLiveSurface`, `AgentLiveSurfaceHeader`, `AgentLiveSurfaceNode`, `AgentLiveReceiptNotice` | Independently mounted review panes, scoped form and cell edits, host plugin slots and receipt notices | Data validation, plugin code, checkpoint writes and readback |
| `AgentSurfaceToolbar`, `AgentSurfaceActionPill`, `AgentFileReferenceChip` | Adaptive action row, toggles and file/line badges | Command availability, file handles and navigation |
| `AgentIconProvider`, `AgentHostIcon`, `AgentDccIcon` | Scoped identity and UI glyphs from one pack | Asset permissions, integrity checks and URL resolution |
| `AgentSessionList` | Grouped, searchable conversation list with pinned section, status dots, unread counts, context-menu trigger, and compact rail mode | Session CRUD, pinning, unread tracking, search indexing |
| `AgentPreviewTabs` | Accessible WAI-ARIA tab container with `keepMounted` default, dirty markers, badges, closable tabs, and keyboard navigation | Open preview tab state and tab panel lifecycle |
| `AgentArtifactSurface`, `isAllowedArtifactUrl` | Sandboxed HTML `srcDoc` or allowlisted-origin remote artifact preview with Preview/Source toggle, version selector, review status, and inline feedback form | Artifact storage, version history, origin allowlist, feedback routing |
| `AgentImageGallery`, `AgentLightbox`, `AgentViewportCompare`, `isSafeImageUrl` | Grid/filmstrip gallery with safe URL validation and per-image retry; occlusion-aware fullscreen lightbox with Fit/1:1 zoom; interactive A/B wipe comparison slider | Image/render authorization, local asset URLs, review actions |
| `AgentMediaPreview`, `AgentGeneratedImageCard`, `isSafeMediaUrl`, `formatMediaTimestamp` (`@auroraview/agent-ui/media-preview`) | Host-neutral image/video stage with zoom/reset, load/error/retry, playback, real timestamps, conditional source FPS, optional external-open/copy/lightbox actions; generated-image card with typed generating/ready/failed status, known or indeterminate progress, prompt/provider label, localized actions, and injected host callbacks | Native URL/credential resolution, external navigation & clipboard permissions, generation transport, provider/DCC defaults, thread/revision guards |

### DCC & Office Primitives

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentNumberScrubber`, `AgentVectorInput` | Precision drag/keyboard numeric scrubber (`Shift` 0.1×, `Alt` 10×, click-to-edit) and multi-axis XYZ/RGB vector control | Parameter binding, undo/redo transactions, live DCC scene writes |
| `AgentSceneOutliner` | Accessible collapsible 3D scene hierarchy tree with search, `@` mention callback, lock indicators, and visibility toggles | Scene graph queries, viewport selection, node visibility mutation |
| `AgentSlideOutlineCard` | Presentation slide outline list with status badges (`unchanged`, `modified`, `added`, `review`) and active slide selection | Deck parsing, slide navigation, presentation edits |
| `AgentDocumentPatchCard` | Inline before/after document patch review card with tokenized diff surfaces and accept/reject intents | Document diff generation, patch application, revision tracking |
| `AgentHostContextBar` | Collapsible read-only DCC or desktop runtime key-value property strip | Live host telemetry and context refresh |
| `resolveAgentHostSurface`, `AGENT_HOST_CONTRACT_SCHEMA`, `AgentMemoryBridge` | Host-surface URL query resolver (no hardcoded DCC defaults) and host-agnostic personal memory interface types | DCC bridge injection, memory file I/O, recall backend |

### Browser & MCP Apps

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentBrowser`, `AgentBrowserNativeSurface`, `AgentBrowserFrame`, `resolveAgentBrowserAddress` | Tab strip, address input, viewport-relative geometry reporting, explicit allowlisted iframe fallback | Browser engine, navigation policy, tab state, profile and lifecycle |
| `AgentMcpApp` | AppBridge and trusted resource/sandbox validation | Trusted proxy and connection-scoped tool authorization |

### Marketplace, Auth & MCP Hub

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentMarketplaceCatalog` | Searchable skill, plugin, MCP, and agent catalog with scope (`All`, `Installed`, `Updates`) and category filters, install/update/enable/disable/configure intents, and bundled skill/MCP/try-prompt pills | Registry queries, install/update transactions, package lifecycle, and prompt dispatch |
| `AgentAuthGate` | 2-stage runtime readiness (`ready`, `starting`, `missing`, `unsupported`) and controlled external OAuth/account gate (`signed_out`, `signing_in`, `connected`, `expired`, `error`), multi-account switcher, scope summary, and retry/cancel intents; never renders credential or token inputs | OAuth flows, token storage, account switching, and runtime startup |
| `AgentPermissionMatrix` | Capability & tool permission matrix with 3-way `Allow` / `Ask` / `Deny` segmented controls, `unavailable` and `locked` badges, and `onResetAll` intent | Policy enforcement, sandbox rules, and permission persistence |
| `AgentMcpServerList`, `AgentMcpServerCard` | MCP server management list and card with connection status (`connected`, `disconnected`, `testing`, `needs_login`, `error`), transport pill, OAuth login CTA, enable/test/configure actions, bound-agent badges, and expandable tool drawer | Server process lifecycle, transport connections, OAuth login, and tool execution |

### Tool Setup

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentInstallPanel` (`@auroraview/agent-ui/agent-install-panel`) | Controlled multi-tool setup surface for detection, missing dependencies, install progress/failure, login-required, invalid configuration, conflicts, command availability, native/VX runtime selection, install-command copy, official-download, recheck, retry, and feedback intents. Native options are rendered before VX options, while selected runtime and every status remain host-controlled. | Runtime discovery, native-first selection policy, existing configuration and login data, VX provisioning, installation and command execution, permissions, PATH/environment changes, official URL resolution, and feedback routing |

### Data Visualization & Magpie Widgets

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentMetricGrid` | Responsive 2–4 column KPI metric card grid with formatted values, positive/negative/neutral delta badges, inline SVG sparklines, and card selection intent | Telemetry aggregation, metric queries, and drill-down navigation |
| `AgentChartCard` | Accessible SVG `bar`, `line`, and `donut` chart card with interactive kind switcher, threshold rule line, active datum inspection, and CSV/JSON export intents | Data querying, series transformations, and file export generation |
| `AgentDataTable` | Searchable, sortable, windowed virtual data table (virtualizes rows above `virtualizeAbove`) with custom cell renderers, row selection, and CSV/JSON export intents | Dataset querying, server-side paging/filtering, and export handling |
| `AgentDataInspector` | Collection/document tree inspector with collection tabs, expandable formatted JSON previews, copy status, and refresh intent | Database/store queries, schema inspection, and refresh transport |
| `AgentPresencePeers` | Multiplayer peer avatar stack with colored borders, "You" indicator, status tooltips, and `+N` overflow badge | Room membership, cursor/presence sync, and peer status updates |

### Creative DCC 3D, PBR & Image Editing

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentModelViewport` | Interactive 3D mesh canvas viewport with turntable orbit, zoom, shading modes (`shaded`, `wireframe`, `normals`, `uv`), grid toggle, geometry/stats readout, animation clip/timeline transport, and capture-to-chat/send-to-DCC intents | Geometry loading, DCC scene synchronization, and screenshot routing |
| `AgentTextureInspector` | PBR material & texture slot inspector (`baseColor`, `normal`, `roughness`, `metallic`, `ao`, `height`) with RGBA channel isolation filters, tiling/UV grid preview, exposure EV control, safe URL validation, and bind-in-DCC/capture intents | Texture asset resolution, shader graph binding, and file permissions |
| `AgentImageEditor` | Layered canvas markup & inpaint-mask editor with brush/eraser/rect/arrow tools, color swatches, brush size, undo/redo, Fit/1:1 zoom, original compare toggle, safe image URL validation, and PNG/mask export or send-to-DCC intents | Image authorization, inpaint/edit dispatch, and file storage |

### Smart Canvas & Node Graph

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentNodeCanvas` | Interactive node-graph canvas with pan/zoom, snap-to-grid, minimap, node cards (`agent`, `dcc`, `tool`, `media`, `data`, `note`) with status badges and typed input/output ports, animated/active edges, and node move/connect/add/run intents | Graph execution engine, node registry, persistence, and topological scheduling |

### Performance & Virtualization

| Component | Reuse contract | Host owns |
| --- | --- | --- |
| `AgentVirtualList` | Fixed-height windowed virtual list for large message histories, artifact tables, or picker lists mounting only the visible viewport slice plus `overscan` rows | Item dataset ownership, row rendering, and selection/load-more triggers |
| `splitMarkdownBlocks`, `useThrottledStreamingValue`, `useConversationScroll` | Incremental top-level Markdown block splitter (`settled` vs `tail`, fence-aware), adaptive stream throttling hook, and bottom-pinned/prepend-preserving scroll hook | Stream buffering, history pagination, and scroll container layout |

## Subpath exports

Import from the root `@auroraview/agent-ui` barrel for convenience, or import
focused subpaths directly to keep consumer boundaries explicit:

| Entry point | Contents |
| --- | --- |
| `@auroraview/agent-ui` | Full component, hook, preset, and type barrel (includes `AgentVirtualList`; excludes standalone `AgentMarkdown`) |
| `@auroraview/agent-ui/theme` | `AgentThemeProvider`, `AgentAppearancePanel`, `useAgentUiConfig`, theme/palette/skin presets and types |
| `@auroraview/agent-ui/streaming-cards` | `AgentActivityDots`, `AgentStreamingCard`, `AgentReasoningCard`, `AgentPlanCard`, `AgentSubagentCard`, `AgentSubagentList`, `AgentCitationPill`, `AgentSourcesCard`, `AgentCheckpointBar`, `AgentTurnRecoveryCard` |
| `@auroraview/agent-ui/composer-pickers` | `AgentOptionPicker`, `AgentEffortPicker`, `AgentEffortSignalBars`, `AgentModeSelector`, `AgentContextMeter`, `AgentPromptQueue`, `AgentComposerChips`, `AgentPromptSuggestions` |
| `@auroraview/agent-ui/overlays` | `AgentDialog`, `AgentDrawer`, `AgentContextMenu` |
| `@auroraview/agent-ui/dcc-primitives` | `AgentNumberScrubber`, `AgentVectorInput`, `AgentSceneOutliner`, `AgentSlideOutlineCard`, `AgentDocumentPatchCard`, `AgentHostContextBar` |
| `@auroraview/agent-ui/composer-controls` | `AgentComposerFooter`, `AgentProjectPicker`, `AgentVoiceButton` |
| `@auroraview/agent-ui/adaptive` | `AgentAdaptiveComposerFooter`, `AgentIconButton`, `resolveAgentPaneLayout` |
| `@auroraview/agent-ui/live-workspace` | [Live Workspace](live-workspace.md) composition, surface views, launcher and receipt notice |
| `@auroraview/agent-ui/live-workspace-model` | React-free contracts, reducer, plugin validation and inspection |
| `@auroraview/agent-ui/a2ui`, `@auroraview/agent-ui/a2ui-model` | Bounded a2ui.v1 profile, standalone surface, parser and optional registry adapter |
| `@auroraview/agent-ui/surface-controls` | Shared toolbar, action pill, reference chip and icon button |
| `@auroraview/agent-ui/icons`, `@auroraview/agent-ui/icon-pack` | React icon bridge and [host icon resolver](live-viewport-and-icons.md#sharing-a-host-icon-pack) |
| `@auroraview/agent-ui/browser` | `AgentBrowserTabStrip`, `AgentBrowserToolbar`, `AgentBrowser`, frame, native slot and address resolvers |
| `@auroraview/agent-ui/file-preview` | `AgentFilePreview`, format detection, metadata, JSON and text edit helpers |
| `@auroraview/agent-ui/marketplace` | `AgentMarketplaceCatalog`, `AgentAuthGate`, `AgentPermissionMatrix`, `AgentMcpServerList`, `AgentMcpServerCard` and types |
| `@auroraview/agent-ui/data-widgets` | `AgentMetricGrid`, `AgentChartCard`, `AgentDataTable`, `AgentDataInspector`, `AgentPresencePeers` and types |
| `@auroraview/agent-ui/creative-media` | `AgentModelViewport`, `AgentTextureInspector`, `AgentImageEditor` and types |
| `@auroraview/agent-ui/media-preview` | `AgentMediaPreview`, `AgentGeneratedImageCard`, `isSafeMediaUrl`, `formatMediaTimestamp` and types (`./media-preview.css` for scoped styles) |
| `@auroraview/agent-ui/node-canvas` | `AgentNodeCanvas` and graph node/edge/port types |
| `@auroraview/agent-ui/agent-install-panel` | `AgentInstallPanel` and multi-tool setup state/action types |
| `@auroraview/agent-ui/performance` | `splitMarkdownBlocks`, `useThrottledStreamingValue`, `useConversationScroll` and types |
| `@auroraview/agent-ui/markdown` | Standalone `AgentMarkdown` code-view and streaming Markdown renderer |
| `@auroraview/agent-ui/transcript` | Unified streaming transcript renderer `AgentTranscript` (`./transcript-model` and `./transcript-fixture` are dependency-free; see [unified transcript guide](transcript.md)) |
| `@auroraview/agent-ui/ui-primitives` | Everyday cross-platform controls: `AgentButton`, `AgentBadge`, `AgentTagFilterBar`, `AgentSearchInput`, `AgentField`, `AgentInput`, `AgentTextarea`, `AgentSwitch`, `AgentCheckbox`, `AgentRadioGroup`, `AgentSlider` (WebView2 drag-safe), `AgentSelect`, `AgentProgressBar`, `AgentSkeleton`, `AgentEmptyState`, `AgentCard` |
| `@auroraview/agent-ui/navigation-feedback` | `AgentTabs`, `AgentAccordion`, `AgentBreadcrumbs`, `AgentTooltip`, `AgentPopover`, `AgentDropdownMenu`, `AgentToastProvider`, `useAgentToast`, `AgentAlertBanner`, `AgentAdaptiveSheet` (Desktop Dialog <-> Mobile Bottom Sheet) |
| `@auroraview/agent-ui/app-shell` | 4-form-factor `AgentAppShell`, `AgentNavRail`, `useViewportProfile`, `AgentProcessConsole`, `AgentDropZone`, `AgentKeyValueList`, `AgentShortcutList` |
| `@auroraview/agent-ui/testing` | AV-UI-STD v1.0 automated multi-device UI acceptance engine (`DEFAULT_DEVICE_PROFILES`, `computeContrastRatio`, `evaluateAcceptanceGates`, `renderAcceptanceReportHtml`); see [UI Consistency & Interaction Standard](ui-consistency-and-interaction-standard.md) |
| `@auroraview/agent-ui/styles.css` | Complete stylesheet (imports all modular CSS layers below; load once) |
| `@auroraview/agent-ui/ui-primitives.css` | Everyday form, button, badge, slider, select, card, and coarse-pointer styles |
| `@auroraview/agent-ui/navigation-feedback.css` | Tabs, accordion, breadcrumbs, tooltip, popover, menu, stacked toast, banner, and adaptive sheet styles |
| `@auroraview/agent-ui/app-shell.css` | Responsive AppShell, collapsible NavRail, mobile bottom bar/drawer, ProcessConsole, and DropZone styles |
| `@auroraview/agent-ui/themes.css` | Dark/light themes, 4 palettes, density, radius, font weight, role, and motion tokens |
| `@auroraview/agent-ui/skins.css` | 6 conversation skins, constellation decoration, bottom-dock split, and `AgentAppearancePanel` styles |
| `@auroraview/agent-ui/streaming-cards.css` | Streaming, reasoning, plan, subagent, source, checkpoint, and recovery card styles |
| `@auroraview/agent-ui/composer-overlays.css` | Composer pickers, context meter, prompt queue, chips, suggestions, dialog, drawer, and context menu styles |
| `@auroraview/agent-ui/workbench-primitives.css` | Session list, preview tabs, artifact surface, media gallery/lightbox/compare, and DCC/office primitive styles |
| `@auroraview/agent-ui/marketplace.css` | Marketplace catalog, auth gate, permission matrix, and MCP server card/list styles |
| `@auroraview/agent-ui/data-widgets.css` | Metric grid, SVG chart card, virtual data table, data inspector, and presence peers styles |
| `@auroraview/agent-ui/media-preview.css` | Media preview stage and generated-image card styles |
| `@auroraview/agent-ui/creative-media.css` | 3D model viewport, PBR texture inspector, and layered image editor styles |
| `@auroraview/agent-ui/node-canvas.css` | Smart node canvas, ports, edges, minimap, and graph toolbar styles |
| `@auroraview/agent-ui/agent-install-panel.css` | Multi-tool runtime, dependency, command, progress, and host-action styles |

`AgentMarkdown` is the additive standalone code-view MVP, imported from the
`@auroraview/agent-ui/markdown` subpath. Pass `streaming` to opt into
incremental block splitting (`splitMarkdownBlocks` +
`useThrottledStreamingValue`), keeping completed top-level Markdown blocks
memoized while only the active tail re-parses during long streams. `AgentThread`
keeps its own inline lazy Markdown renderer, public API, styles, and
source-registry install; the standalone component stays out of the root export
and the source registry so registry installs remain self-contained. Both load
the same `@lobehub/streamdown` chunk. The code frame has a language label, line
numbers, and a copy button that reports clipboard failure accurately. Untrusted
Markdown stays content: raw HTML is escaped, `javascript:`, `data:`, `file:`, and
`vbscript:` URLs never reach a callback, and no link renders as a
browser-navigable anchor. Links render as host-driven, keyboard-accessible
controls only when `onLink` is supplied and become inert text otherwise; media
never loads from Markdown and only produces an `onMedia` request when the host
supplies that callback. Approval is never derived from Markdown.

## Intended follow-up (not implemented here)

These candidates are documented, not built. They need a second concrete
consumer or approved payload contract before implementation.

- **AgentMediaSurface**: lazy audio/video preview with an approved source list,
  playback, error, and caption states, plus host slots (separate from the
  image-focused `AgentImageGallery`, `AgentLightbox`, and `AgentViewportCompare`
  already shared above). No capture, RTC, or relay in the shared package; the
  host resolves and authorizes every source.

Task/session state, transport retries, authentication, playback source,
approvals, and reconnection stay at the consumer boundary. The same package
tarball is intended for web, desktop, and DCC hosts; native acceptance for each
host is separate.
