# Workbench HUD, Interaction, and Observability Components

These components extend `@auroraview/agent-ui` with host-independent primitives
for compact edge overlays, rich approval and intake flows, usage meters,
observability panels, branching timelines, and guided walkthroughs.

All components follow the same ownership contract: the package renders
validated state and emits user-intent callbacks; the host owns collection,
transport, authorization, persistence, and native window management.

## Formatting helpers

- `formatCompactNumber(value)` — compact engineering suffixes (`0`, `950`, `1.2K`, `3.4M`, `1.1B`)
- `formatTokens(tokens)` — compact token counts
- `formatDuration(ms)` — readable duration units (`420ms`, `12s`, `2m 15s`, `1h 04m`, `2d 3h`)
- `formatCurrency(amount, currency)` — deterministic USD/CNY/custom currency text
- `formatPercent(value, options)` — percentage readout (`fromRatio`, `digits`)

## Interaction cards

- `AgentApprovalCard` supports optional `allowSession` (`scope: "once" | "session"`) and compact inline `diff` (`{ removed, added }`) previews while remaining backward compatible.
- `AgentPlanApprovalCard` displays a plan with optional steps and emits `{ approvalId, decision: "approve", acceptEdits }` or `{ approvalId, decision: "revise", feedback }`. Revision inputs guard IME composition confirmation.
- `AgentQuestionCard` provides paginated single-select and multi-select questions with optional custom answers and per-request draft preservation across pagination or remounts.

Validation helpers `readAgentApproval`, `readAgentPlanApproval`, and
`readAgentQuestionRequest` validate bounded host payloads. Interactive
requests are never extracted from assistant Markdown.

## Usage meters and observability

- `AgentUsageRing` renders `concentric` or `segmented` SVG quota rings with optional `highlightId` dimming and reduced-motion support.
- `AgentUsageBars` renders stacked bars with an optional toggle between remaining percentage and burn rate.
- `AgentSparkline` renders compact `bars` or `line` SVG sparklines.
- `AgentStatPanel` frames analytics content with a non-flickering `pending` wash overlay instead of blank skeleton jumps.
- `AgentHeatmapCalendar` aligns dates to real UTC calendar weekdays (`weekStartsOn: "mon" | "sun"`), renders month headers and `Mon/Wed/Fri` axis cues, adapts visible week columns (`12..53`) via `ResizeObserver`, and displays an auto-flipped, horizontally clamped floating callout (`.av-agent-heatmap-popover`) on hover, focus, or click without clipping corner/edge selection rings.
- `AgentUsageBreakdown` pairs a stacked proportion bar with interactive legend rows.

## Granular subpath imports & consumer bundle budgets

Every HUD, observability, icon, live-viewport, and browser-extra primitive is exported as a tree-shakable subpath (`./format`, `./hud`, `./interaction-cards`, `./usage-meter`, `./observability`, `./moving-row`, `./session-timeline`, `./companion`, `./spotlight-guide`, `./icons`, `./icons-catalog`, `./live-viewport`, `./remote-display`, `./browser-extras`) with modular CSS (`./workbench-hud.css`, `./icons.css`, `./live-viewport.css`, `./browser-extras.css`).

`scripts/check-bundle-budget.mjs` (`vx just bundle-check`) bundles each subpath with Vite/Rollup in memory, enforces strict minified and gzipped size budgets, and fails if heavy optional modules (`papaparse`, `react-markdown`, `@lobehub/streamdown`, `@modelcontextprotocol/sdk`, `open-bot-avatar`) leak into lightweight subpaths.

## Edge HUD, motion, timeline, companion, and guide

- `AgentHudDock` provides a compact strip and expandable panel with pure CSS opacity breathing glow, optional edge cycling, and `onBoundsChange` reporting for host hit-region syncing.
- `AgentHudAlertBanner` renders non-blocking completion or attention alerts with an optional jump-back action.
- `AgentHudHeldQueue` folds concurrent pending requests into an expandable count row.
- `useLeavingList` / `LeavingListController` with `AgentMovingRow` and `AgentStruckText` coordinate `strike → wipe → close → gone` row exits and entry appearance animations, collapsing instantly under `prefers-reduced-motion`.
- `AgentSessionTimeline` renders a single-axis turn timeline with `compacted` badges and collapsible delegation branches (`maxVisibleBranches`).
- `AgentCompanionMark` draws a lightweight geometric SVG companion with stepped frame-pacing buckets (`24`/`12`/`6`/`0` fps) and zero animation when idle or inactive.
- `AgentSpotlightGuide` tracks `[data-guide="<anchor>"]` elements via `MutationObserver`, `ResizeObserver`, scroll, and resize listeners to present a non-blocking walkthrough ring and keyboard-accessible step card.

## Repository boundary & real-browser visual audit gates

`scripts/check-boundaries.mjs` runs as part of `vx just check` and verifies:

- Every new file in `src/` stays within 500 lines (pre-existing oversized modules are allowlisted in the script baseline).
- No `src/` module imports `@tauri-apps/` or Node built-in modules.
- Every new `src/*.ts(x)` file is registered in `registry.json` (pre-existing unregistered modules are allowlisted in the script baseline).

`scripts/ui-visual-audit.mjs` (`vx just ui-audit`) boots the real Studio Vite
composition (`?surface=hud`) in headless Chromium over CDP and enforces four
automated UI gates across `dark` and `light` themes on Desktop (`1280×720`) and
narrow DCC Dock (`390×760`) viewports:

1. **Tokens, Saturation & Contrast**: verifies required `--av-agent-*` tokens,
   keeps semantic/series palette saturation restrained, and computes
   alpha-composited WCAG 2.2 AA contrast on rendered text and controls.
2. **Real Pointer `:hover`, Keyboard `:focus-visible` & Selection Deltas**:
   moves the real Chromium pointer onto interactive controls to verify visible
   computed-style hover changes, tabs through controls to verify focus rings,
   and asserts selected-state visual highlights alongside DOM state readback.
3. **Geometry, Concentricity & Hygiene**: enforces zero horizontal overflow,
   zero nested interactive controls, accessible button names, and concentric
   card-to-control corner radii.
4. **Runtime Stability & Visual Matrix**: fails on any uncaught exception or
   console error and optionally exports multi-theme/multi-viewport PNG matrices
   via `--out <dir>`.
