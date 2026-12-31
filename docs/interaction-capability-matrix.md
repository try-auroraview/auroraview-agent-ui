# Interaction Capability Coverage Matrix

This document tracks the current `@auroraview/agent-ui` (`0.8.0`) exports
against the five capability groups defined in `#52`. It serves as the
in-repository baseline so follow-up slices (`#53`, `#54`, `#55`, and ongoing
`#29` / `#38` / `#49` work) extend existing primitives instead of creating
duplicate registries, runtimes, or palettes.

Status values:

- `implemented`: ready to reuse directly with existing contracts and tests.
- `reusable existing`: existing primitive covers the core need and can be composed by consumers.
- `partial`: real entry point exists, with concrete gaps tracked below.
- `absent`: not yet provided as a shared primitive in this package.
- `app-specific`: intentionally owned by the host application, provider plugin, or runtime adapter.

## 1. Interaction Foundation

| Capability | Status | Entry Point | First Consumer / Scope | Gap & Acceptance |
| --- | --- | --- | --- | --- |
| Motion tokens & reduced motion | `partial` | `src/themes.css` (`--av-agent-dur-press: 100ms`, `--av-agent-dur-enter: 180ms`, `--av-agent-dur-panel: 240ms`, `--av-agent-ease`, `--av-agent-ease-out`) | All surfaces (`#53`) | Local overrides remain in `navigation-feedback.css` (`130ms`/`160ms`), `ui-primitives.css` (`140ms`/`160ms`, `width 200ms`), `composer-overlays.css` (`130ms`/`140ms`, `width 180ms`), `streaming-cards.css` (`1.35s`/`2.4s`, `width 180ms`), and `workbench-hud.css`. Converge local drift, suspend looping CSS animations when hidden, and add 60/120 Hz p50/p95 A/B frame timing fixtures under `#53`. |
| Hidden-window suspension (timers) | `reusable existing` | `src/input-boundary.ts` (`useActivityClock`) | Streaming / activity cards | Timer clocks respect `document.hidden`; pair with CSS `animation-play-state` suspension for looping animations in `#53`. |
| Sliding tabs / selection indicator | `partial` | `src/navigation-feedback.tsx` (`AgentTabs`), `src/preview-tabs.tsx` (`AgentPreviewTabs`) | Desktop & embedded panels (`#53`) | Existing tabs provide roving `tabIndex` and keyboard navigation; add compositor-only sliding indicator with no width/height thrash and settle time `<= 240ms` in `#53`. |
| Morphing status pill / activity indicators | `reusable existing` | `src/presence.tsx` (`AgentPresenceStatus`), `src/streaming-cards.tsx` (`AgentActivityIndicator`, `AgentActivityDots`) | Desktop & voice/status surfaces (`#38`, `#53`) | Reuse existing event-driven indicators; do not animate every transcript token or imply unverified input state. |
| Menu / tooltip / popover / sheet transitions | `partial` | `src/navigation-feedback.tsx` (`AgentTooltip`, `AgentPopover`, `AgentDropdownMenu`, `AgentAdaptiveSheet`), `src/overlays.tsx` (`AgentDialog`, `AgentDrawer`, `AgentContextMenu`) | All surfaces (`#53`) | Align enter/exit timings (`140-180ms` enter, `90-120ms` exit, tooltip delay `250-350ms`) using transform/opacity only while keeping keyboard activation immediate. |
| Subtle enter/exit & leaving rows | `reusable existing` | `src/moving-row.tsx` (`AgentMovingRow`, `useLeavingList`, `LeavingListController`) | Task/queue lists | Reuse existing controller; validate reversal, focus retention, and reduced-motion behavior. |
| Virtual lists & scrolling | `implemented` | `src/virtual-list.tsx` (`AgentVirtualList`), `src/performance.ts` (`useConversationScroll`, `splitMarkdownBlocks`) | Large transcripts & pickers | Reuse existing fixed-height windowing and scroll hooks; verify keyboard/focus stability during prepend and resize. |
| IME & shortcut isolation | `implemented` | `src/input-boundary.ts` (`CompositionBoundary`, `editsText`) | All text inputs & DCC panels | Reuse across `AgentSearchInput` and wire into `AgentCommandPalette` in `#54`. |
| Semantic design tokens & Artwork lock | `partial` | `packages/icons/artwork.lock.json` (`dcc-mcp/artwork@0.2.0-rc.1`), `src/themes.css`, `src/theme-config.tsx` | All surfaces (`dcc-mcp/artwork#8`, `#55`) | `src/themes.css` is still manually maintained instead of generated from a single pinned source with unresolved-alias checks. Preserve neutral matte and approved host overrides; no global recolor. |
| Contrast & focus-ring audit | `partial` | `src/ui-audit.ts`, `scripts/ui-acceptance-audit.mjs`, `scripts/ui-visual-audit.mjs` | All surfaces (`#55`) | Audit the `78` `color: var(--av-agent-subtle...)` text sites and `25` `--av-agent-focus-ring` sites with alpha-composited effective foreground/background across dark/light themes (`>=4.5:1` normal text, `>=3.0:1` non-text/large text). Only adjust sites that fail measured checks. |
| Optical icon consistency | `partial` | `src/icon-pack.ts`, `src/host-icon.tsx`, `src/icon-vector.tsx`, `scripts/check-host-icon-pack.mjs` | Desktop & embedded panels (`#55`) | Validate 16/20/24 px glyph geometry separately from hit targets at 1x/1.5x/2x DPI. |
| Bounded drag-and-reorder preview | `absent` | None (only slider/splitter stepping in `src/ui-primitives.tsx` and `src/dcc-primitives.tsx`) | Future slice under `#52` | Add only when a real consumer requires list/surface reordering, preserving item identity, keyboard reorder, and reduced motion. |

## 2. Conversation Productivity

| Capability | Status | Entry Point | First Consumer / Scope | Gap & Acceptance |
| --- | --- | --- | --- | --- |
| Typed search & quick switcher | `partial` | `src/thread-hub.tsx` (`AgentCommandPalette`, `filterAndRankCommandItems`, `scoreCommandMatch`, `splitCommandHighlightSegments`, `dedupeCommandItems`), `src/composer-slash.tsx` (`AgentSlashCommandPalette`), `src/ui-primitives.tsx` (`AgentSearchInput`) | Desktop & Personal Agent (`#54`) | First slice upgrades `AgentCommandPalette` with fuzzy scoring & `<mark>` highlighting, `CompositionBoundary` IME handling, category tabs/prefix shortcuts, scope filtering, stable ID dedupe, debounced async stale-revision drop, explicit `loading`/`denied`/`missing-provider`/`empty`/`error` states, `#53` motion tokens with `paused`/reduced-motion support, and `AgentVirtualList` windowing (verified on a 1,000-row dual-category fixture). Real dual-consumer acceptance remains gated on a published npm release containing both `#60` and `#54`. |
| Session / project / bot grouping & navigation | `reusable existing` | `src/session-list.tsx` (`AgentSessionList`), `src/session-tree.tsx`, `src/session-timeline.tsx`, `src/bot-workspace.tsx` | Desktop & Personal Agent | Reuse existing grouping, pinned sections, and compact rail mode. |
| Inline attachment & reference chip edits | `reusable existing` | `src/composer-pickers.tsx` (`AgentComposerChips`), `src/attachment.tsx` (`AgentAttachmentCard`, `AgentAttachmentList`) | Thread composer (`#29`) | Reuse safe preview URL validation and overflow toggle; extend only if inline edit actions are needed by a consumer. |
| Code / diff / table / media / file previews | `reusable existing` | `src/agent-markdown.tsx`, `src/activity.tsx` (`AgentDiffPreview`), `src/file-preview.tsx`, `src/media-preview.tsx`, `src/media-gallery.tsx` | Desktop & DCC panels (`#29`) | Reuse existing standalone subpath exports (`./markdown`, `./file-preview`, `./media-preview`). |
| Streamed structured questions & approvals | `reusable existing` | `src/interaction-cards.tsx` (`AgentQuestionCard`, `AgentPlanApprovalCard`), `src/approval.tsx` (`AgentApprovalCard`), `src/streaming-cards.tsx` | All surfaces (`#29`, `#38`) | Host owns authorization, in-flight latch, and idempotency; keep focus and Stop controls free of overshoot. |
| Unified streaming transcript | `reusable existing` | `src/transcript.tsx` (`AgentTranscript`), `src/transcript-model.ts` | Desktop & embedded panels (`#29`) | Extend in small slices without duplicating the transcript model or introducing a second store. |

## 3. Agent Workspace

| Capability | Status | Entry Point | First Consumer / Scope | Gap & Acceptance |
| --- | --- | --- | --- | --- |
| Adaptive dock, resizable & floating surfaces | `reusable existing` | `src/live-workspace.tsx` (`AgentLiveWorkspace`, `AgentLiveSurface`, `AgentLiveSurfaceLauncher`), `src/workspace.tsx` (`AgentWorkspace`) | Desktop & DCC panels (`#49`) | Reuse existing reducer, plugin validation, and receipt notices; keep arbitrary generated code out of trusted surfaces. |
| Persistent layout state & history | `partial` | `src/live-workspace-model.ts` | Desktop (`#49`) | Package emits layout transitions and snapshots; host owns durable storage and cross-session restore. |
| Browser / editor / data tabs | `reusable existing` | `src/browser.tsx`, `src/browser-tabs.tsx`, `src/preview-tabs.tsx`, `src/data-widgets.tsx` | Desktop & Personal Agent | Reuse existing browser tab strip, allowlisted iframe fallback, and virtualized `AgentDataTable`. |
| Visual workflow canvas & minimap | `reusable existing` | `src/node-canvas.tsx` (`AgentNodeCanvas`) | Desktop & DCC workflows | Reuse pan/zoom, snap-to-grid, minimap, ports, and active edges; host owns execution graph. |
| Responsive mobile shell & voice pill | `reusable existing` | `src/app-shell.tsx` (`AgentAppShell`, `AgentNavRail`, `useViewportProfile`), `src/composer-controls.tsx` (`AgentVoiceButton`, `AgentVoiceModalityPill`) | Companion & Desktop (`#53`) | Reuse existing 4-form-factor shell and modality pill; tune voice/status transitions under `#53`. |

## 4. Product Surfaces

| Capability | Status | Entry Point | First Consumer / Scope | Gap & Acceptance |
| --- | --- | --- | --- | --- |
| Account / model / provider pickers | `reusable existing` | `src/composer-pickers.tsx` (`AgentOptionPicker`, `AgentEffortPicker`, `AgentModeSelector`), `src/engine-picker.tsx`, `src/identity-selector.tsx` | Desktop & Personal Agent | Reuse controlled option/effort/mode/identity selectors; host owns accounts and routing. |
| Diagnostics & usage observability | `reusable existing` | `src/observability.tsx` (`AgentHeatmapCalendar`, `AgentStatPanel`, `AgentUsageBreakdown`), `src/usage-meter.tsx`, `src/error-report.ts` | Desktop | Reuse existing telemetry views; add searchable settings/diagnostic filters only where needed. |
| Searchable settings / appearance | `partial` | `src/theme-config.tsx` (`AgentAppearancePanel`), `src/marketplace.tsx` (`AgentPermissionMatrix`) | Desktop | Appearance and permission controls exist; a generic searchable settings shell belongs in a future slice once a second consumer confirms the schema. |
| Connectors / skills / plugin / marketplace | `reusable existing` | `src/marketplace.tsx` (`AgentMarketplaceCatalog`, `AgentAuthGate`, `AgentMcpServerList`), `src/agent-install-panel.tsx` | Desktop & Personal Agent | Reuse scope/category filters, auth gate, and runtime readiness views. |
| Notifications, reminders & follow-up inbox | `reusable existing` | `src/proactive-nudge.tsx`, `src/reminder.tsx`, `src/quiet-run-result.tsx`, `src/quota-pause.tsx`, `src/feed.tsx` | Personal Agent & Desktop | Reuse existing typed cards; host owns notification delivery and scheduling. |
| Task / agent team dashboards | `reusable existing` | `src/subagents.tsx` (`AgentSubagentCard`, `AgentSubagentList`), `src/work-tracker.tsx`, `src/deliverables.tsx`, `src/identity-team-activity.tsx` | Desktop & Personal Agent | Reuse existing specialist trace and work-tracker components. |
| Import/export & local/remote state | `app-specific` | `src/host-contract.ts` (`AgentMemoryBridge`), `src/data-widgets.tsx` (CSV/JSON export intents) | Host applications | UI emits controlled export/refresh intents; hosts own persistence, credentials, sync, and permissions. |

## 5. Optional Surface Extensions

| Capability | Status | Owner / Boundary | Notes |
| --- | --- | --- | --- |
| Mail / calendar / CRM / remote desktop / game / content views | `app-specific` | Registered providers or product plugins | Only extract a neutral shared component when a real consumer demonstrates reuse. Remote display slot exists in `src/remote-display.tsx`. |
| Billing / referrals / promotional views | `app-specific` | Product-specific surfaces | Not required defaults for `@auroraview/agent-ui`. |

## Delivery Order

1. Keep this matrix aligned with exported entry points as slices merge.
2. `#53`: Converge local motion duration drift to shared `100ms`/`180ms`/`240ms` tokens, suspend looping CSS animations when hidden, and add 60/120 Hz p50/p95 frame-timing A/B fixtures.
3. `#55` (following `dcc-mcp/artwork#8`): Audit the `78` subtle-text and `25` focus-ring use sites with composited alpha contrast checks and optical 16/20/24 px icon geometry checks; modify only measured failures.
4. `#54`: Upgrade `AgentCommandPalette` with fuzzy matching/highlighting, `CompositionBoundary`, async stale-revision protection, explicit permission/empty states, and 1,000-row latency benchmark.
5. Continue `#29` transcript, `#38` event indicators, and `#49` live workspace improvements in separate small reviewed slices.
