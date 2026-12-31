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

## Unified Icon System

`src/icons-data.ts` owns public vector definitions. `src/icons-catalog.ts` owns
DCC names, aliases and matching. Both packages compile those sources and the
same host icon frame. Update artwork with the offline procedure in the
[icon package guide](../packages/icons/README.md).

- `@auroraview/icons` supplies static React imports, per-icon ESM, a dynamic
  loader, a React-free catalog, SVG files, a sprite and a SHA-256 manifest.
- `@auroraview/agent-ui/icons` supplies `AgentBrandMark`, `AgentToolIcon`,
  `AgentDccIcon`, `AgentIconProvider` and `AgentHostIcon`.
- For identity-sensitive work use `exactDccKey`. The fuzzy `normalizeDccKey`
  is intended for display search. A visual match never selects a process,
  command, account or connection.

## Sharing a host icon pack

The public SDK carries Studio vectors and original workflow marks. DCC Buddy
Desktop maintains its local product catalog, provider selections and authorized
third-party marks. Its offline `pack:icons` command produces a private
`@dcc-mcp/host-icons` asset package with schema `auroraview.host-icons/v1`.
Each entry belongs to one of `dcc`, `agent`, `provider`, `ui` or `brand`.
Same-name entries in different groups remain independent. UI glyphs and
monochrome marks use the surrounding text color.

The Live Workspace controls use the provider for pin, dock, split, fit, more,
save, chat and document symbols. The bundled vectors handle missing host keys.
Other toolbars can request a Lucide export by its original name or the
corresponding slug through `AgentHostIcon`.

Install the pack in the authorized host or serve its verified directory as
local application assets. The base URL and the decision to load an asset stay
with the host. One resolver may be shared by any number of workspaces.

```tsx
import {
  AgentDccIcon, AgentHostIcon, AgentIconProvider,
} from "@auroraview/agent-ui/icons";
import { createAgentHostIconResolver, type AgentHostIconPack } from "@auroraview/agent-ui/icon-pack";

export function ReviewMarks({ pack, base }: { pack: AgentHostIconPack; base: URL }) {
  const resolve = createAgentHostIconResolver(pack, asset => new URL(asset.file, base).href);
  return <AgentIconProvider resolve={resolve}>
    <AgentDccIcon app="maya-2026" size={24} />
    <AgentHostIcon kind="agent" name="claude-code" />
    <AgentHostIcon kind="provider" name="openai" />
    <AgentHostIcon kind="ui" name="FileText" decorative />
  </AgentIconProvider>;
}
```

For the standalone library, import the resolver from `@auroraview/icons/host`
and the provider and components from `@auroraview/icons/dynamic`. Use the
provider from the same package as its children. Pass the same resolver to both
providers when mixing package entry points.

An explicit `customLogoResolver` takes priority for a DCC tile. Missing host
images fall back to the workflow vector or monogram. An unknown icon key
never becomes a URL. Validate the manifest and digests at handoff with
`node scripts/check-host-icon-pack.mjs <pack-directory>` after building both
packages. The check reads local bytes, exercises both resolvers and checks all
aliases. The resolver itself does no file or network I/O.

For a private Studio smoke test, place the unpacked assets in `host-icons/`
beside the built Studio `index.html` outside the checkout, then open
`?live-workspace&host-icons`. The regular example needs no private assets.
