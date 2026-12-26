# Embed a browser in the workspace

`AgentBrowser` supplies tab and navigation controls. Your host supplies the
browser engine and authoritative tab state. Read the
[host contracts](contracts.md#browser-and-native-lifecycle) before choosing a
surface.

For a host that shares its tab strip with documents and tools, use the
[separate tab strip and toolbar](adaptive-workbench.md#browser-and-teaching).
The full browser uses the same components. Place the inline teaching row above
the workspace to keep controls and the native child in separate layout boxes.
The [adaptive workbench adapter](../examples/integration/adaptive-workbench.tsx)
shows this composition with an inline coach, Voice action and safe file previews.

## Connect a native engine

Use `NativeBrowserPanel` from the
[complete host adapter](../examples/integration/host-workspace.tsx). Its props
extend the exported `AgentBrowserProps` and provide a typed surface callback.
The example imports only public package exports and is checked in CI.

| Host input/handler | Behavior |
| --- | --- |
| `tabs` | Stable IDs, current URLs/titles, loading/error status, and engine history flags |
| `activeTabId` / `onSelect` | Controlled selection; an unavailable active ID visually falls back to the first remaining tab |
| `onNavigate` | Receives `{ tabId, url }`; update the engine identified by that ID |
| `onBack` / `onForward` / `onReload` / `onStop` | Optional actions; unsupported controls are disabled |
| `onNew` / `onClose` | Optional tab creation and close requests; the host allocates IDs and owns disposal |
| `onQuote` / `onOpenExternal` | Optional callbacks receiving a tab ID; resolve page context or external navigation in the host |
| `renderSurface` | Receives `{ tab, active }`; render the host engine's surface for each tab |

Inactive React panels remain mounted, but inactive native children must be
hidden. `AgentBrowserNativeSurface` reports
`{ tabId, url, visible, bounds: { x, y, width, height } }`. Bounds are viewport-relative
CSS pixels, not device pixels. The host maps them into its native child-window
coordinates. Resize, scroll, document visibility, activation, and suspension
cause updates; teardown requests hiding the old tab, not engine destruction.

Serialize native operations and reject events from disposed generations. For
a single-child engine, multiplex the active tab and ignore inactive updates
that target other tabs. Set `suspended` for host modals/overlays. Native profile
storage, cookies, permissions, downloads, URL/title/load events, and engine
creation/disposal remain host responsibilities.

This package ships no Tauri or AuroraView engine adapter. Reuse the native engine
already owned by your host; the [Desktop review](desktop-reuse.md) identifies the
existing integration points without making them package APIs.

## Resolve addresses

The default resolver accepts HTTP(S), hostnames, loopback addresses and
`about:blank`. It rejects unsupported schemes, embedded credentials, and control
characters. `resolveAddress` may translate search text into an HTTP(S) URL, which
is then validated again. No search provider is selected by the package.

The host enforces navigation policy on every actual navigation, including
redirects and page-initiated requests. A callback or a loading indicator is not
evidence of successful page loading.

## Use a frame for embeddable pages

`AgentBrowserFrame` accepts `url`, `title`, and an explicit `allowedOrigins`
list. Optional `onLoad`, `iframeRef`, and `blockedLabel` customize integration.
The [local browser example](../examples/studio/browser-demo.tsx) demonstrates it.

The requested initial URL must belong to that list. The frame uses
`sandbox="allow-scripts allow-forms"` and `referrerPolicy="no-referrer"`.
It has no same-origin, popup, or top-level navigation privileges. It rejects
`about:blank`; use an empty browser state or a native surface for that case.

The allowlist is not a navigation firewall. It cannot validate all future page
navigations or read cross-origin state. A frame load event does not prove the
external page is available. CSP and framing restrictions remain in force.
Use a native host WebView for full external browsing.

## Built-in browser toolbar extras & live DCC viewport pairing

Import `@auroraview/agent-ui/browser-extras` (and optionally `@auroraview/agent-ui/browser-extras.css`) to populate `AgentBrowserToolbar`'s `toolbarStart` and `toolbarEnd` slots without coupling to host internals:

- `AgentBrowserPickerToggle` — element annotation / Ask-on-Element toggle placed in `toolbarStart`.
- `AgentBrowserViewportToggle` — pairs the built-in browser with a split `AgentLiveViewportWall` so operators can watch remote or local DCC rendering side-by-side with web tools.
- `AgentBrowserAuthPopover` — persistent profile path, sign-in badge, shared CDP port status, and host actions (`onLaunchSharedBrowser`, `onClearSession`).
- `AgentBrowserDownloadsPopover` — download count indicator and controlled file-action list (`onOpenFile`, `onRevealFile`).

See [Live DCC Viewport Wall & Unified Icons](live-viewport-and-icons.md) for multi-screen monitor wall presets and remote display control.

## Verify

Component tests cover address validation, tab identity, keyboard selection,
retained surfaces, native visibility/teardown, and frame policy. The Studio loads
real local HTML pages with a small fixture history store. Native acceptance must
also test your actual engine, coordinate mapping, page events, and teardown in
the intended desktop/DCC host.
