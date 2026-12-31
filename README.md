# AuroraView Agent UI

Customizable React 19 agent workbench components for desktop, web, and embedded
DCC hosts (Maya, Blender, Houdini, Unreal, After Effects, and more). Includes
the full workbench suite: Codex, Antigravity, Claude Desktop, and DCC Buddy
inspired skins, streaming/plan/subagent cards, composer pickers and prompt
queues, occlusion-aware overlays, built-in browser and MCP App panels, Smart
Canvas node graphs, DCC 3D/PBR/image editors, Magpie data widgets,
marketplace/auth/MCP management, and performance virtualization. Your
application owns transport, session state, permissions, and native browser
engines.

[![AuroraView Agent UI Full Workbench Showcase — 60fps 3-column resize, built-in browser dcc-mcp search, Smart Canvas, 3D/PBR/Image editor, Magpie widgets, marketplace & themes](docs/showcase/agent-ui-homepage-showcase-cover.png)](docs/showcase/agent-ui-homepage-showcase.mp4)

**[▶ Watch Full HD Workbench Showcase (54s · 30 fps MP4)](docs/showcase/agent-ui-homepage-showcase.mp4)** · [Complete Component Inventory](docs/component-inventory.md) · [Try Local Studio](#try-the-local-example)

> Highlights shown in the showcase above: **live 60fps 3-column splitter resizing**, **built-in browser real-time `dcc-mcp` search & quoting**, **Smart Canvas node graphs**, **interactive 3D USD Viewport + MaterialX PBR Inspector + Image Editor**, **Magpie sparkline/Bar/Line/Donut charts & virtualized 200+ row tables**, **Skill Marketplace / OAuth Privacy Blur / MCP Hub**, **Warm Light Claude & Dark Studio skins**, and **responsive 390px DCC Dock mode**.

![Studio workspace with conversation history and a tool view](docs/images/desktop-workspace.png)

*Local Studio overview showing the three-pane workspace layout alongside native browser preview contracts.*

## Install

In a React 19 project with Node.js 22.12 or newer, install
[@auroraview/agent-ui](https://www.npmjs.com/package/@auroraview/agent-ui)
and commit the lockfile.

```sh
npm install --save-exact @auroraview/agent-ui
```

Agent UI includes its workspace icons. For individual React glyphs, SVG files
or a catalog without the workbench, install the optional
[standalone icons](https://www.npmjs.com/package/@auroraview/icons).

For offline use, download the matching archive and SHA-256 checksum from
[GitHub Releases](https://github.com/try-auroraview/auroraview-agent-ui/releases).
To build the archive from a pinned checkout, run `vx just install pack`.

Import the stylesheet once in your application.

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

Supply `messages`, `enabled`, and `onSend` through `AgentThreadProps`. Add
`pending` and `onCancel` for streaming. Use `preset="dcc"` inside a dock (and
`dockPosition="bottom"` for shallow timeline docks). Both presets adapt to the
container width and keep the conversation mounted during panel switching.

Type-checked public-API examples:

- [Quickstart wrapper](examples/integration/quickstart.tsx) — minimal `AgentWorkspace` + `AgentThread` setup
- [Appearance wrapper](examples/integration/appearance.tsx) — `AgentThemeProvider` with theme, palette, skin, density, radius, and native WebView occlusion callback
- [Complete host adapter](examples/integration/host-workspace.tsx) — scoped send/cancel, active-run approvals, committed attachments, and native-browser slots
- [Streaming workbench](examples/integration/streaming-workbench.tsx) — full desktop/DCC workbench with `AgentSessionList`, composer pickers (`AgentOptionPicker`, `AgentEffortPicker`, `AgentContextMeter`), `AgentPromptQueue`, `AgentComposerChips`, streaming/reasoning/plan/sources cards, and `AgentPreviewTabs` (`AgentArtifactSurface` + `AgentSceneOutliner`)
- [Media preview & generated-image cards](examples/studio/media-preview.html) — deterministic browser demo of `AgentMediaPreview` and `AgentGeneratedImageCard` with zoom, source switching, retry, real timestamps, conditional source FPS, and generation transitions

CI checks every integration example against the public package exports.

## What's included

- **Theme & customization (`@auroraview/agent-ui/theme`)**: `AgentThemeProvider`,
  `AgentAppearancePanel`, `useAgentUiConfig`, dark/light themes, 4 palettes
  (`neutral`, `warm`, `cool`, `high-contrast`), 6 skins (`minimal`, `studio`,
  `claude`, `graphite`, `compact-td`, `editorial`), 3 densities, 3 radii, font
  weights, and bottom-dock split layout.
- **Streaming & reasoning cards (`@auroraview/agent-ui/streaming-cards`)**:
  `AgentStreamingCard`, `AgentReasoningCard`, `AgentPlanCard`,
  `AgentSubagentCard`, `AgentSubagentList`, `AgentSourcesCard`,
  `AgentCitationPill`, `AgentCheckpointBar`, `AgentTurnRecoveryCard`,
  `AgentActivityDots`, plus `AgentActivityTrace` and tool/command/diff cards.
- **Composer pickers & controls (`@auroraview/agent-ui/composer-pickers`,
  `@auroraview/agent-ui/composer-controls`)**: `@` targets, `$` skills, `/`
  slash commands, `AgentOptionPicker`, `AgentEffortPicker`, `AgentModeSelector`,
  `AgentContextMeter`, `AgentPromptQueue`, `AgentComposerChips`,
  `AgentPromptSuggestions`, `AgentComposerFooter`, `AgentProjectPicker`, and
  `AgentVoiceButton`.
- **Overlays with native WebView occlusion (`@auroraview/agent-ui/overlays`)**:
  `AgentOverlayProvider`, `useOverlayOcclusion`, `AgentDialog`, `AgentDrawer`,
  and `AgentContextMenu` notify hosts whenever HTML overlays open so native
  HWND/WebView2 surfaces never paint over popovers or modals.
- **Workbench, media, browser & MCP Apps (`@auroraview/agent-ui/dcc-primitives`)**:
  `AgentWorkspace`, `AgentSessionList`, `AgentPreviewTabs`,
  `AgentArtifactSurface`, `AgentImageGallery`, `AgentLightbox`,
  `AgentViewportCompare`, `AgentNumberScrubber`, `AgentVectorInput`,
  `AgentSceneOutliner`, `AgentSlideOutlineCard`, `AgentDocumentPatchCard`,
  `AgentHostContextBar`, `AgentApprovalCard`, `AgentChoiceCard`,
  `AgentParameterForm`, `AgentChangedFilesCard`, `AgentResourceCard`,
  `AgentBrowser`, and `AgentMcpApp`.
- **Marketplace, auth & MCP hub (`@auroraview/agent-ui/marketplace`)**:
  `AgentMarketplaceCatalog`, `AgentAuthGate`, `AgentPermissionMatrix`,
  `AgentMcpServerList`, and `AgentMcpServerCard` for skill/plugin discovery,
  2-stage runtime & external OAuth gating, Allow/Ask/Deny capability matrices,
  and MCP server management.
- **Multi-tool setup (`@auroraview/agent-ui/agent-install-panel`)**:
  `AgentInstallPanel` renders host-owned native/VX runtime discovery, dependency
  states, installation progress and failure, login-required and conflict states,
  command availability, and typed setup intents. See the [setup panel contract](docs/agent-install-panel.md).
- **Data visualization & Magpie widgets (`@auroraview/agent-ui/data-widgets`)**:
  `AgentMetricGrid`, `AgentChartCard` (SVG bar/line/donut), `AgentDataTable`
  (searchable, sortable, windowed virtual table), `AgentDataInspector`, and
  `AgentPresencePeers`.
- **Media preview & generated-image cards (`@auroraview/agent-ui/media-preview`, `./media-preview.css`)**: `AgentMediaPreview` (host-neutral image/video zoom & reset, load/error/retry, playback, real timestamps, explicit source FPS only) and `AgentGeneratedImageCard` (typed generating/ready/failed status, known or indeterminate progress, prompt/provider label, localized actions) built on the existing streaming, progress, and gallery primitives.
- **Creative DCC 3D, PBR & image editing (`@auroraview/agent-ui/creative-media`)**:
  `AgentModelViewport` (orbit, shading modes, animation transport),
  `AgentTextureInspector` (PBR slots, RGBA channel isolation, UV tiling, EV),
  and `AgentImageEditor` (layered markup & inpaint-mask canvas).
- **Smart canvas & node graph (`@auroraview/agent-ui/node-canvas`)**:
  `AgentNodeCanvas` with pan/zoom, snap-to-grid, minimap, typed ports, and
  animated workflow edges.
- **Performance & virtualization (`@auroraview/agent-ui/performance`)**:
  `AgentVirtualList`, `splitMarkdownBlocks`, `useThrottledStreamingValue`, and
  `useConversationScroll` for windowed lists, bottom-pinned/prepend-safe scroll,
  and throttled streaming.
- **Standalone Markdown (`@auroraview/agent-ui/markdown`)**: additive
  `AgentMarkdown` with opt-in `streaming` incremental block splitting, a
  reusable code frame with line numbers and copy status, and controlled
  link/media callbacks; `AgentThread` keeps its own inline Markdown renderer.

Effects such as submitting approval, opening a file, compacting context,
mutating a DCC scene, or navigating a native page always remain in host
callbacks.

## Integrate by contract

Start with the [host integration contracts](docs/contracts.md).

| Task | Guide |
| --- | --- |
| Stream, cancel, reconnect, route targets, approvals and MCP Apps | [Conversation integration](docs/integration.md) |
| Connect native browser tabs or permitted embedded pages | [Browser integration](docs/browser.md) |
| Fit mixed tabs, teaching, composer actions and inert file previews into a split pane | [Adaptive workbench](docs/adaptive-workbench.md) |
| Promote an editable review beside an existing chat, or embed a single surface | [Live Workspace](docs/live-workspace.md) |
| Share desktop actions, references and an optional offline icon pack | [Surface controls and icons](docs/live-viewport-and-icons.md#sharing-a-host-icon-pack) |
| Configure themes, palettes, skins, density, occlusion, and composer slots | [Appearance](docs/skins.md) |
| Use HUD dock, plan/question cards, usage meters, observability, and timeline | [Workbench HUD](docs/workbench-hud.md) |
| Live DCC 1–24 screen monitor wall, remote display handover, and unified MIT icons | [Live viewport & icons](docs/live-viewport-and-icons.md) |
| Evaluate further components for sharing | [Desktop reuse review](docs/desktop-reuse.md) |
| Complete component inventory, subpaths, and boundaries | [Component inventory](docs/component-inventory.md) |

## Try the local example

```sh
vx just install demo
```

Open [Studio](http://127.0.0.1:4178/examples/studio/) or its
[compact layout](http://127.0.0.1:4178/examples/studio/?dock).

In the [Live Workspace review](http://127.0.0.1:4178/examples/studio/?live-workspace),
open the workbench, edit an exposure
cell, send `主光 0.6` in the same thread, then save and inspect the in-memory
snapshot. The header lets you try a 380 px dock and both themes.

- Switch dark/light themes, palettes, and skins without losing the composer draft.
- Explore streaming, reasoning, plan, subagent, sources, and approval cards alongside composer pickers.
- Use Browser for local page navigation, history, tabs, and page quoting.
- Open the Material handoff attachment or artifact/outliner tabs in the preview pane.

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

## Modal preview guard & frame contracts

`AgentMediaPreview` can reserve a host surface while a modal preview is mounted via
`MediaPreviewGuard` / `AgentMediaPreviewGuard` (or the `guard` prop). `AgentMediaPreviewGuard`
reserves overlay occlusion without trapping page Tab navigation; native modal implementations
own Escape/focus restoration. The guard releases on unmount. Sources are keyed by their stable `id`, not array position or URL,
so reordering a live gallery or refreshing a signed URL of the same artifact preserves the active
preview. `onRetry` returns `true` when the host handles the reload; otherwise the exact source is
reloaded without mutating opaque or signed URIs.

Frame readouts use `source.fps` only when it declares a constant rate; unknown or variable-rate
sources show timestamps only. `onSeek` lets a host report `false` when seeking is unavailable,
which renders an explicit notice instead of a fabricated frame number. `onFrameChange` emits
`{ time, frame?, fps? }` reports for host badges and screenshot naming; `mediaFrameAt`,
`mediaFrameNumber` and `resolveSourceFrameRate` are exported for host adapters that need the same
1-based frame math.
