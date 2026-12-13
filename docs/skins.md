# Configure conversation appearance

Choose color, shape, density, and corner geometry independently. Wrap your
workspace in `AgentThemeProvider` to apply scoped `data-agent-*` attributes
without touching `:root`, and pass `skin`, `density`, and `decoration` to
`AgentThread`. This complete wrapper is type-checked against the public API:

<!-- example: examples/integration/appearance.tsx -->
```tsx
import {
  AgentThemeProvider,
  AgentThread,
  type AgentThreadProps,
  type AgentUiConfig,
} from "@auroraview/agent-ui";
import "@auroraview/agent-ui/styles.css";

export interface SkinnedChatProps extends AgentThreadProps {
  appearance?: Partial<AgentUiConfig>;
  onOcclusionChange?: (occluded: boolean, count: number) => void;
}

const defaultAppearance: Partial<AgentUiConfig> = {
  theme: "dark",
  palette: "warm",
  skin: "claude",
  density: "comfortable",
  radius: "medium",
};

export function SkinnedChat({ appearance, onOcclusionChange, ...thread }: SkinnedChatProps) {
  const config = { ...defaultAppearance, ...appearance };
  return (
    <AgentThemeProvider
      config={config}
      onOcclusionChange={onOcclusionChange}
      style={{ display: "flex", height: "100%", minHeight: 0 }}
    >
      <AgentThread
        {...thread}
        skin={thread.skin ?? config.skin}
        density={thread.density ?? config.density}
        decoration={thread.decoration ?? config.decoration}
      />
    </AgentThemeProvider>
  );
}
```

## Theme provider and live appearance panel

`AgentThemeProvider` (also exported from `@auroraview/agent-ui/theme`) accepts
a partial `AgentUiConfig` via `config`, merges it with any enclosing
`AgentThemeProvider` context (`useAgentUiConfig()`), and stamps `data-agent-theme`,
`data-agent-palette`, `data-agent-skin`, `data-agent-density`, `data-agent-radius`,
`data-agent-weight`, `data-agent-decoration`, `data-agent-activity-mode`, and
optional `data-dcc-dock` onto its root element (`as="div" | "section" | "main"`).

Use `AgentAppearancePanel` when your application wants a ready-made, controlled
appearance editor:

- Pass `value` (`Partial<AgentUiConfig>`) and `onChange(patch)` to receive
  incremental updates.
- Pass optional `onReset`, `showActivityMode`, `showDecoration`, and `labels`.
- Palette swatches and skin cards come from `AGENT_PALETTE_PRESETS` and
  `AGENT_SKIN_PRESETS`.

Changing appearance props in place preserves the composer draft. Changing the
React session `key` on `AgentThread` intentionally resets it. Store appearance
preferences in the host's own settings system; this package does not persist
them.

## Native WebView occlusion tracking

Desktop and DCC hosts often composite native child windows (such as WebView2 or
an embedded browser surface) above normal HTML stacking contexts. Pass
`onOcclusionChange(occluded, activeCount)` to `AgentThemeProvider`, or mount
`AgentOverlayProvider` directly around your workspace.

Every built-in overlay calls `useOverlayOcclusion(open)` while open:

- Composer popovers: `AgentOptionPicker`, `AgentEffortPicker`, `AgentModeSelector`, `AgentContextMeter`
- Modal and floating overlays: `AgentDialog`, `AgentDrawer`, `AgentContextMenu`, `AgentLightbox`

When `activeCount` transitions between `0` and `>0`, `onOcclusionChange` fires
so the host can pass `suspended={occluded}` to `AgentBrowserNativeSurface` or
temporarily hide native child surfaces until the overlay closes.

## Themes and palettes

Combine `theme` (`dark` default, or `light`) with one of four palettes:

| Palette | Character | Dark / Light accent |
| --- | --- | --- |
| `neutral` (default) | Balanced matte workbench surfaces adapted from DCC-MCP Desktop | `#f0f0f2` / `#161615` |
| `warm` | Claude Desktop parchment and charcoal tones with terracotta accent | `#d97757` / `#c96442` |
| `cool` | Codex / Antigravity precision slate surfaces with steel blue focus | `#60a5fa` / `#2563eb` |
| `high-contrast` | Pure dark/light surfaces with strong borders and crisp focus rings | `#ffffff` / `#000000` |

## Choose a skin

| Skin | Character |
| --- | --- |
| `minimal` (default) | Codex-style clean stream with calm margins and one quiet input frame |
| `studio` | Antigravity & DCC Buddy double-framed matte composer shell, context row, round send button, asymmetric user bubble |
| `claude` | Warm spacious reading column (`48rem` max width) with elevated composer card and tactile send button |
| `graphite` | Technical DCC dock with tighter padding and smaller corners |
| `compact-td` | Ultra-dense Maya Channel Box / Houdini Parameter Pane dock with full-width rows, `0.2rem` corners, and tabular monospace metadata |
| `editorial` | Long-form report layout (`46rem` max width) with subtle inline-start turn rules and uppercase speaker metadata |

Additional presentation options on `AgentThemeProvider` / `AgentThread`:

| Option | Values and default |
| --- | --- |
| `decoration` | `none` (default), `constellation` (static particle texture and top edge; no input handling or animation) |
| `activityPresentation` / `activityMode` | `cards` (default), `trace`, `minimal`, `hidden` |

## Density, corner radius, and font weight

| Scale | Values and default | Tokens updated |
| --- | --- | --- |
| `density` | `compact`, `comfortable` (default), `spacious` | `--av-agent-gap`, `--av-agent-pad`, `--av-agent-msg-gap`, `--av-agent-font-size`, `--av-agent-line-height` |
| `radius` | `sharp`, `medium` (default), `soft` | `--av-agent-radius-sm`, `--av-agent-radius-md`, `--av-agent-radius-lg` |
| `weight` | `440`, `450` (default), `500` | `--av-agent-body-weight` |

## Bottom-dock split layout

Pass `dockPosition` on `AgentWorkspace` (or `config.dock` on `AgentThemeProvider`)
with `"left" | "right" | "bottom" | "floating"` to expose `data-dcc-dock`.

When `data-dcc-dock="bottom"` is set inside a container at least `560px` wide
(evaluated via CSS container query), `.av-agent-thread` switches to a horizontal
split tailored for shallow timeline docks (After Effects, DaVinci Resolve,
Premiere): the scrollable message viewport occupies the left `60%` and the
composer docks to the right (`clamp(16rem, 36%, 24rem)`). Narrower containers
stay stacked vertically.

## Supply host controls

| Slot | Placement | Typical components |
| --- | --- | --- |
| `composerTop` | Directly above the composer shell | `AgentPromptQueue`, `AgentComposerChips` |
| `composerContext` | Environment/project strip inside the composer shell above the input | `AgentProjectPicker`, `AgentHostContextBar` |
| `controls` | Model, effort, mode, and usage controls beside the `@` / `$` / `/` triggers | `AgentOptionPicker`, `AgentEffortPicker`, `AgentModeSelector`, `AgentContextMeter` |
| `composerActions` | Permission, voice, or secondary controls beside Send/Stop | `AgentVoiceButton` |

Each slot accepts a React node. The host owns control state and effects:
selecting a model, changing reasoning effort, compacting context, resolving a
project, granting permission, or recording audio. Rendering a slot does not
implement those operations. See the
[host adapter](../examples/integration/host-workspace.tsx) and
[streaming workbench](../examples/integration/streaming-workbench.tsx) for
type-checked slot wiring.

## Override tokens

`@auroraview/agent-ui/styles.css` already imports `themes.css`, `skins.css`,
`streaming-cards.css`, `composer-overlays.css`, and `workbench-primitives.css`;
load it once. Import the individual CSS subpaths only when the application
supplies its own base layer. The package fetches no fonts — its typography
prefers locally installed Inter and JetBrains Mono, then platform fonts.

For per-instance token overrides in React, pass a map to `AgentThemeProvider`'s
`config.tokens` (keys are validated against `/^--[a-zA-Z0-9_-]+$/`):

```tsx
<AgentThemeProvider
  config={{
    theme: "dark",
    palette: "neutral",
    tokens: {
      "--av-agent-accent": "#16b9e6",
      "--av-agent-accent-text": "#091318",
    },
  }}
>
  {children}
</AgentThemeProvider>
```

Common override token groups:

- **Color & semantic status**: `--av-agent-accent`, `--av-agent-accent-text`,
  `--av-agent-link`, `--av-agent-text`, `--av-agent-muted`, `--av-agent-subtle`,
  `--av-agent-running`, `--av-agent-success`, `--av-agent-warning`,
  `--av-agent-info`, `--av-agent-error`
- **Surfaces & elevation**: `--av-agent-canvas`, `--av-agent-chrome`,
  `--av-agent-sidebar`, `--av-agent-pane`, `--av-agent-card-bg`,
  `--av-agent-surface-elevated`, `--av-agent-overlay-bg`,
  `--av-agent-overlay-shadow`, `--av-agent-input-bg`, `--av-agent-composer-bg`,
  `--av-agent-user-bg`, `--av-agent-code-bg`
- **Specialist role accents** (`AgentSubagentCard`): `--av-agent-role-lead`,
  `--av-agent-role-model`, `--av-agent-role-rig`, `--av-agent-role-skin`,
  `--av-agent-role-anim`, `--av-agent-role-param`, `--av-agent-role-lookdev`,
  `--av-agent-role-code`
- **Motion**: `--av-agent-ease-out`, `--av-agent-dur-press`,
  `--av-agent-dur-enter`, `--av-agent-dur-panel` (automatically zeroed under
  `prefers-reduced-motion: reduce`)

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

The Studio appearance panel, theme switch, and example model/effort pickers are
local presentation state, not a production model or authorization backend.
