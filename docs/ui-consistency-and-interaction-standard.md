# AV-UI-STD v1.0 — Multi-Platform UI Consistency, Interaction & Automated Acceptance Standard

In the AI-agent era, generating React and CSS is fast, but **visual consistency, cross-platform ergonomics, and interaction acceptance** are the primary engineering bottlenecks. AI-generated UIs frequently pass unit tests while failing in real viewports with horizontal overflow, unreadable dark/light contrast, hover-only hidden buttons on mobile touchscreens, broken keyboard focus traps, or dead range sliders in WebView2.

**AV-UI-STD v1.0** defines a deterministic, machine-verifiable **6-Gate Acceptance Contract (G1–G6)** shared across `@auroraview/agent-ui`, `auroraview-gallery`, desktop apps, mobile webviews, and embedded DCC host docks (Maya, Blender, Houdini, Unreal, 3ds Max, Nuke).

---

## 1. Industry Standards Alignment

| Standard / System | What AV-UI-STD Enforces |
| --- | --- |
| **W3C WCAG 2.2 AA** | SC 1.4.3 / 1.4.11 Contrast (`>=4.5:1` normal text, `>=3.0:1` large text & controls), SC 2.4.7 Focus Visible, SC 2.5.8 Target Size Minimum (`>=24×24px` hard floor), SC 2.3.3 Reduced Motion |
| **W3C WAI-ARIA APG 1.2** | Dialog & Sheet focus trap + focus restore + `Escape`, Tabs roving `tabIndex` + Arrow/Home/End, RadioGroup roving arrows, Menu & Combobox keyboard traversal + typeahead, Live regions (`aria-live`) |
| **Apple HIG & Material 3** | Coarse-pointer / mobile touch target expansion (`>=40–44px`), Bottom Sheet <-> Centered Dialog adaptation, Bottom Tab Bar <-> Persistent Navigation Rail adaptation, zero hover-only critical actions |
| **Microsoft Fluent 2 & WebView2** | Pointer-coordinate stepping (`onInput` + `onChange` + `onPointerDown`/`onPointerMove` via `getBoundingClientRect()`) for continuous range sliders/splitters, IME `CompositionBoundary`, native HWND overlay occlusion (`useOverlayOcclusion`), `overscroll-behavior` safety |
| **Core Web Vitals & Agentic QA** | Zero console/page errors, `CLS <= 0.10`, interaction latency budget, anti-dead-control DOM/ARIA state readback after every scripted input, deterministic multi-viewport × multi-theme visual review matrix |

---

## 2. Canonical Cross-Platform Device Matrix

Every audited surface MUST pass across four canonical form factors in both `dark` and `light` themes:

| Profile ID | Viewport | Pointer / Input | Target Role | Hard Min Target | Recommended Touch Target |
| --- | --- | --- | --- | --- | --- |
| `mobile-portrait` | `390×844` | Touch / Coarse (`hasTouch: true`) | Phone / Companion WebView | `24×24px` | `40–44px` |
| `tablet-split` | `768×1024` | Touch + Keyboard | Tablet / Split Screen | `24×24px` | `32–44px` |
| `desktop-standard` | `1280×800` | Mouse / Fine Pointer | Desktop App / Browser | `20×20px` | `24–36px` |
| `dcc-dock-narrow` | `380×760` | Mouse / Fine Pointer | Embedded DCC Side-Panel (Maya/Blender/Houdini) | `20×20px` | `24–32px` |

### Adaptive Surface Translation Rules

1. **Modal Dialog -> Mobile Bottom Sheet (`AgentAdaptiveSheet`)**: Desktop renders a centered bounded dialog; Mobile (`<640px`) anchors a thumb-reachable rounded bottom sheet with grab handle, safe-area inset padding, and vertical swipe-down-to-dismiss.
2. **Navigation Rail -> Mobile Bottom Bar + Drawer (`AgentAppShell`, `AgentNavRail`)**: Desktop renders a collapsible icon/expanded rail; Tablet collapses to an icon rail; Mobile switches to a sticky bottom tab bar (<=5 primary tabs) plus a slide-over full navigation drawer.
3. **Popover / Dropdown Menu -> Mobile Action Sheet (`AgentPopover`, `AgentDropdownMenu`)**: Floating desktop menus adapt to bottom-docked action sheets with a scrim on viewports `<640px`.
4. **Hover Actions -> Always-Reachable Controls (`AgentCard`)**: Never hide essential actions behind `opacity: 0; :hover { opacity: 1 }` on touch or keyboard focus. Actions must remain visible on coarse pointers and `:focus-within`.

---

## 3. The Six Automated Acceptance Gates (G1–G6)

### Gate G1 — Design Token & Computed Contrast Consistency
- Root surface declares `[data-agent-theme="dark" | "light"]` and resolves core semantic tokens (`--av-agent-canvas`, `--av-agent-card-bg`, `--av-agent-text`, `--av-agent-muted`, `--av-agent-accent`, `--av-agent-border`).
- Real rendered foreground/background pairs are alpha-composited over opaque ancestor backgrounds and checked against WCAG 2.2 AA (`>=4.5:1` body text, `>=3.0:1` large text `>=18pt` or `>=14pt` bold).

### Gate G2 — WAI-ARIA APG & `axe-core` Conformance
- Live `axe-core` audit runs in real Chromium with `wcag2a`, `wcag2aa`, `wcag22aa` tags. **Zero `critical` or `serious` violations allowed.**
- Structural DOM hygiene: zero unlabeled buttons/inputs, zero nested interactive controls (`<button>` inside `<button>`/`<a>`), valid `<main>` landmark, valid ARIA attributes (`aria-expanded`, `aria-selected`, `aria-checked`, `aria-modal`, `aria-valuenow`).

### Gate G3 — Multi-Viewport Responsive Layout & Touch Geometry
- **Zero horizontal overflow**: `document.documentElement.scrollWidth <= window.innerWidth + 1` across every profile.
- **Zero off-screen / clipped interactive controls**: visible controls within the active viewport must not bleed past viewport edges.
- **Zero unintended sibling overlap** between clickable controls in the same stacking plane.
- **Touch Target Enforcement**: WCAG 2.5.8 `24×24px` hard floor; coarse-pointer mobile controls expand automatically to `>=40–44px` via CSS `@media (pointer: coarse), (max-width: 639px)`.

### Gate G4 — Cross-Platform Input Parity & Anti-Dead-Control Readback
- Every audited workflow tests **Mouse**, **Keyboard**, **Touch**, and **Continuous Pointer Drag** (WebView2 slider stepping).
- **Mandatory Readback Rule**: Fire-and-forget clicks are prohibited. Every interaction asserts observable DOM/ARIA/value mutation (e.g., `aria-pressed` flipped, search filtered count changed, `aria-valuenow` updated after dense `pointermove` steps, dialog opened with focus inside and closed cleanly on `Escape`).

### Gate G5 — Multi-Surface Visual Baseline Matrix
- Deterministic screenshots captured across `(surface × device profile × theme)` with reduced motion / deterministic state, embedded into a self-contained HTML Acceptance Report (`ui-acceptance-report.html`) for visual review and regression diffing.

### Gate G6 — Runtime Stability & Render Hygiene
- Zero `console.error` messages and zero uncaught `pageerror` exceptions.
- Cumulative Layout Shift (`CLS`) `<= 0.10`.
- DOM node budget monitoring (`<= 4500` nodes for standard screens; virtualized lists via `AgentVirtualList` for large collections).

---

## 4. Running the Automated Acceptance Suite

Use the reusable audit engine from `@auroraview/agent-ui/testing` or run the built-in multi-device CLI runner:

```sh
# Audit @auroraview/agent-ui Cross-Platform Primitives Showcase
vx npm run audit:ui -- --target studio-primitives --out ./artifacts/audit-primitives

# Audit AuroraView Gallery (or any live URL)
vx npm run audit:ui -- --target gallery --url http://127.0.0.1:5173 --out ./artifacts/audit-gallery
```

Outputs generated per run:
- `ui-acceptance-receipt.json` — machine-readable AV-UI-STD v1.0 JSON receipt for CI gates and AI agents.
- `ui-acceptance-report.html` — self-contained visual HTML dashboard with gate scores, per-viewport metrics, interaction readback logs, and embedded screenshots.
- `shots/*.png` — full viewport × theme PNG review frames.

For visual walkthrough showcases, pair the verified build with StageCut (`stagecut render`) inside a Studio Backdrop (`edit.backdrop`) with smooth `edit.camera` framing and adaptive captions.
