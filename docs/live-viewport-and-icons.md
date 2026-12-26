# Live DCC Viewport Wall & Unified Icon System

## Live DCC Viewport Wall (`@auroraview/agent-ui/live-viewport`)

`AgentLiveViewportWall` unifies local, remote, and isolated virtual DCC live
rendering into a host-independent React surface with zero Tauri or Node
dependencies. Hosts supply channel descriptors (`frameUrl` or a custom
`renderChannelMedia` callback for WebRTC/MJPEG/WebGL feeds) and receive
callback intents for captures, region snips, and parent-process jumps.

### Supported multi-screen split presets

`resolveMonitorGridLayout` computes deterministic, zero-hole CSS Grid tracks in
both landscape and portrait orientations:

| Preset | Layout (Landscape) | Layout (Portrait) | Role |
| --- | --- | --- | --- |
| `auto` | Adapts to online count (`1..24`) | Adapts to online count | Automatic wall sizing |
| `1` | `1×1` single focus | `1×1` | Wheel zoom, drag pan, and normalized region snip |
| `2` | `2×1` side-by-side | `1×2` | Dual viewport compare |
| `4` | `2×2` quad | `2×2` | Standard four-DCC monitor |
| `5` | `1+4` (`1.8fr 1fr 1fr`, Hero spans 2 rows) | `1+4` Hero top + `2×2` | Asymmetric primary DCC + 4 monitors |
| `6` | `3×2` | `2×3` | Six-screen studio wall |
| `7` | `1+6` (`4×2`, Hero spans cols 1–2 row 1) | `1+6` Hero top + `2×3` | Asymmetric primary DCC + 6 monitors |
| `8` | `4×2` | `2×4` | Eight-screen render & DCC wall |
| `16` | `4×4` | `4×4` | Sixteen-channel farm wall |
| `24` | `6×4` | `4×6` | High-density 24-screen control wall |

### Isolated remote display control (`@auroraview/agent-ui/remote-display`)

`AgentRemoteDisplayControl` monitors an isolated virtual/remote DCC display
(live status, recording badge, progress bar, runtime/PID metadata, and active
owner `agent | user | shared`) and exposes idempotent control handover commands
(`pause`, `take`, `resume`, `front`, `side`, `perspective`).

## Unified Icon System (`@auroraview/agent-ui/icons` & `@auroraview/icons`)

The icon system shares a single MIT-licensed vector inventory across two layers:

1. **Standalone `@auroraview/icons` (`packages/icons/`)**: zero-dependency
   package publishing per-icon tree-shakable React ESM components (`~470 B`
   gzipped per icon), on-demand lazy loaders (`@auroraview/icons/dynamic`), a
   zero-React 49-app DCC normalizer (`@auroraview/icons/catalog`), raw `.svg`
   files, a combined `sprite.svg`, and a SHA-256 `manifest.json` for non-React
   hosts such as DCC Buddy Paint, Rust, Qt, Python, and documentation sites.
2. **React bridge (`@auroraview/agent-ui/icons`)**:
   - `AgentBrandMark` — Studio-owned product marks & lockups (`dcc-buddy-mark`,
     `dcc-mcp-mark`, `cuemesh-mark`, `body-paint-mark`, `auroraview-mark`,
     `dcc-buddy-lockup-dark`, `dcc-buddy-lockup-light`, `dcc-buddy-app-icon`).
   - `AgentToolIcon` — 36 precision `1.5px` stroke icons across creative paint,
     live viewport, browser, and agent HUD workflows.
   - `AgentDccIcon` — resolves any versioned name or alias across 49 DCC hosts
     (e.g., `"maya-2025"`, `"SideFX Houdini"`, `"BodyPaint"`, `"Flow Production
     Tracking"`), renders an original MIT workflow vector or crisp monogram
     badge, and accepts an optional `customLogoResolver` hook so private or
     desktop hosts can supply authorized local vendor marks without bundling
     GPL or proprietary trademarks into MIT npm packages.
