# Adaptive workbench integration

Use scoped imports from `@auroraview/agent-ui`. Each entry has a matching CSS import, for example `import "@auroraview/agent-ui/browser.css"`. Local builds use `vx just pack` in the package root. Install the resulting `auroraview-agent-ui-0.7.0.tgz` by path in a scratch consumer. The repository version also exists upstream, so pin the local archive by digest. When the Windows recipe shell cannot find nested executables, run the same two steps directly.

```sh
vx node node_modules/typescript/bin/tsc -p tsconfig.json
vx npm pack --ignore-scripts
```

## Browser and teaching

```tsx
import { AgentBrowserTabStrip, AgentBrowserToolbar, createAgentBrowserSearchResolver } from "@auroraview/agent-ui/browser"
import "@auroraview/agent-ui/browser.css"
import { AgentTeachingCoachOverlay } from "@auroraview/agent-ui/teaching-coach"
import "@auroraview/agent-ui/teaching-coach.css"

// In a bounded flex column, above the flexible workspace row
<AgentTeachingCoachOverlay {...coachProps} placement="inline" dimBackdrop={false} />

// Mixed file, session and browser tabs in the preview column
<AgentBrowserTabStrip tabs={rightTabs} activeTabId={activeTab.id}
  onSelect={selectRightTab} onNew={openNewLauncherTab}
  onClose={rightTabs.length > 1 ? closeRightTab : undefined}
  onTabContextMenu={(id, event) => showMenu(id, event)}
  actions={paneActions} labels={labels} />

// In the active browser only
<AgentBrowserToolbar tab={{ id: tab.id, title: tab.title, url: pageUrl,
  status: pageLoading ? "loading" : "ready", canGoBack, canGoForward }}
  onNavigate={({url}) => navigateTo(url)}
  resolveAddress={createAgentBrowserSearchResolver("https://www.bing.com/search?q={query}")}
  formatAddress={url => formatOmniboxUrl(url, false, showFullUrl)}
  onBack={handleBack} onForward={handleForward} onReload={handleReload}
  toolbarStart={pickerButton} toolbarEnd={profileAndDownloads}
  onOpenExternal={() => openExternalUrl(pageUrl)} labels={labels} />
```

Strip items require `id` and `title`. Optional fields include `url`, `status`, `icon`, `badge`, `closable`, `panelId` and `tabId` (DOM ids). Supply the panel relationship from the host when composing individual parts. Labels are partial `AgentBrowserLabels` including `tabs`, `closeTab`, `newTab`, `allTabs`, `address`, `placeholder`, `back`, `forward`, `reload`, `stop`, `navigate`, `openExternal`, `invalidAddress` and `more`. Use `activation="manual"` for slow host switches. A host with one native child should render one active surface. Keep the actual content element under the toolbar flexible with zero minimum height, measure it after reflow, and suspend the child while popovers, context menus or drawers obscure it.

## Layout and composer

```tsx
import { resolveAgentPaneLayout, AgentAdaptiveComposerFooter, AgentIconButton } from "@auroraview/agent-ui/adaptive"
import "@auroraview/agent-ui/adaptive.css"

const layout = resolveAgentPaneLayout({
  width, railWidth, sidebarWidth, rightWidth, profileWidth, centerMin: 360,
  sidebarMin: 198, rightMin: 300, splitterWidth: 7
})
// Widths are CSS pixels. Omit closed panes or pass zero.
// Outputs: sidebarWidth, rightWidth, centerWidth, profileWidth, sidebarOverlay,
// rightOverlay, profileOverlay, maxRightWidth. Overlay widths do not consume center space.

<AgentAdaptiveComposerFooter controls={pickers} secondary={extraActions} moreLabel={t("more")}>
  <AgentIconButton label={t("liveCall.startHint")} onClick={start}><Phone /></AgentIconButton>
  {sendOrStop}
</AgentAdaptiveComposerFooter>
```

Pass always-available actions such as Voice, send and stop as children. Optional `onOverflowChange(open)` reports changes to the secondary disclosure. Use `data-agent-label` on optional button labels with an accessible name on the button. `AgentIconButton` accepts native button props, including ref, title and aria-pressed. Supply a localized label and either `icon` or an icon child. Use the existing `AgentVoiceButton` from `/composer-controls` for microphone capture states.

Pass the actual workbench content width from a [ResizeObserver](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver), including any fixed rails counted in `railWidth`. The solver reserves the chat minimum, prioritizes a requested preview, then fits the sidebar and inspector. A single column below 720 CSS px uses drawers. Below 1024 CSS px the preview and inspector are overlays. At larger widths, an open sidebar can shrink to its minimum. Persist requested widths independently of these derived values. The host chooses which drawer is visible, restores focus on close and suspends native children when necessary. The footer measures the controls in its own row. Give independent secondary actions independent child elements so they can wrap when expanded.

## Memory and text files

```tsx
import { AgentFilePreview } from "@auroraview/agent-ui/file-preview"
import "@auroraview/agent-ui/file-preview.css"

<AgentFilePreview fileName={tab.editorPath ?? tab.title} content={draft}
  note={headerNote} mode={mode} onModeChange={setMode} onChange={setDraft}
  editorRef={editorRef} onCopy={copyOriginal} labels={labels} />
```

`content` is the exact string. The optional `onCopy(source)` can return void or a promise. `onChange(source)` enables editing. `AgentFilePreviewMode` is `"preview" | "raw" | "edit" | "split"`. Omit `mode` for local view selection. Use `showToolbar={false}` for host controls. A separate optional `note` never enters the draft. Supported label keys are `preview`, `edit`, `split`, `raw`, `copy`, `copied`, `copyFailed`, `metadata`, `comment`, `empty` and `invalidJson`. The host owns save, dirty tracking, hash conflict handling, path access and localization.

Additional labels are `invalidTable`, `truncated` and `largeFile`. Optional `format` overrides filename detection. Markdown includes GFM tables and task lists. The preview displays front matter literally, marks HTML comments as notes, and leaves fenced code intact. It renders links and images as text. No code, diagrams, HTML, formulas or remote resources run. The host should pass authorized text only. Use separate media surfaces for images, PDFs and binary files.

JSON and JSONL preserve numeric tokens and duplicate keys. [Papa Parse](https://www.papaparse.com/docs) handles quoted CSV and TSV. The first row is a header. Display is capped at 200 data rows and 50 columns. Rich formats above 524288 UTF-16 code units fall back to source. Raw view, the clipboard callback and the controlled editor always receive the full file. Inserted lines use the first line ending, and line endings in the unchanged prefix and suffix survive textarea normalization. Keep drafts and revision hashes keyed by file in the host.

## Desktop boundary and references

The DCC Buddy 0.1.13 integration reviewed at `778e97c6` uses a mixed right tab strip, one Tauri child webview and a separate host history event. The [WebView2Browser sample](https://learn.microsoft.com/en-us/microsoft-edge/webview2/samples/webview2browser) illustrates separating controls, navigation requests and engine readback. Use the URL from the confirmed history event for `tab.url`. Keep the requested navigation separate from repositioning via [Tauri webview bounds](https://docs.rs/tauri/latest/tauri/webview/struct.Webview.html#method.set_bounds). The shared slot reports visible CSS pixels, clipped to scrollports and viewport. Convert host units once. Keep profile, download, picker, routing, browser shortcuts and navigation permission in the host. The shell cannot change the engine's codec, authentication or framing support.

The [ARIA tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) informs arrow, Home, End, activation and Delete handling. The [Material UI scrollable tabs](https://mui.com/material-ui/react-tabs/#scrollable-tabs) informed the single scrolling track. A native select exposes all titles on overflow. New tab and host actions stay outside the track. History follows the [ARIA toolbar keyboard model](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/). The address field keeps editing keys and IME composition. Bind host shortcuts to `addressRef` when allowed. Escape cancels a draft and restores the canonical URL. The default resolver accepts addresses only. Search requires an explicit resolver.

Use `placement="inline"` with both teaching surfaces. A normal-flow row with a scrollable height cap keeps tabs and content below the expanded guide. Existing fixed placements remain available for standalone HUDs. A non-dimming spotlight passes pointer input through to its target. Keep overlays that obscure the native child in the host occlusion policy.

## Artwork provenance

[Studio 0.2.0-rc.1](https://github.com/dcc-mcp/artwork/tree/29a830a3b32e3745afbcadd706adbb9e85d6ba18) supplies the DCC Buddy semantic theme, 4 px spacing grid, keyboard focus, 44 px touch targets and reading guidance. Supply the live host palette first. The scoped styles inherit `--dcc-*` and fall back to `--av-agent-*`. The source files at this revision have these SHA-256 digests.

```text
8eccf122f4645cc92f6100d7028b0c6386e68a5e1eead85608a1ebe7831e2480  README.md
61b17ee077983f508677704f4c7c2b9d21bb7b165eb5ef31b9f7512eafbc52d6  studio/system.json
af7547950ba44119ef2a4a95c30fc68d6cd6df18fae7edb6c9f5711c252827cf  studio/ui/README.md
e7608365c29d3410247bbb59c4cf671ce18bda3542c6b9a8ecee434884bc0649  studio/ui/tokens.css
8a04db19a3d92adbe4cfe5d6483110d2ba9fab3a2e081490bf52005d25ca5081  studio/brand/README.md
cfb2a0f71c6cbd18cb094f5b9593558ab769ec2861c964dbf5190dbb33c1a061  studio/ui/reading/contract.json
```
