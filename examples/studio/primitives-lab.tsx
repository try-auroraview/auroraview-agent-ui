import { StrictMode, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AgentAccordion,
  AgentAdaptiveSheet,
  AgentAlertBanner,
  AgentAppShell,
  AgentAppearancePanel,
  AgentBadge,
  AgentBreadcrumbs,
  AgentButton,
  AgentCard,
  AgentCheckbox,
  AgentCommandPalette,
  AgentDrawer,
  AgentDropdownMenu,
  AgentDropZone,
  AgentEmptyState,
  AgentInput,
  AgentKeyValueList,
  AgentMetricGrid,
  AgentOverlayProvider,
  AgentPopover,
  AgentProcessConsole,
  AgentProgressBar,
  AgentRadioGroup,
  AgentSearchInput,
  AgentSelect,
  AgentShortcutList,
  AgentSkeleton,
  AgentSlider,
  AgentSwitch,
  AgentTabs,
  AgentTagFilterBar,
  AgentTextarea,
  AgentThemeProvider,
  AgentToastProvider,
  AgentTooltip,
  useAgentToast,
  useViewportProfile,
  type AgentUiConfig,
} from "../../src/index.js";
import "../../src/styles.css";

interface DemoCardItem {
  id: string;
  title: string;
  subtitle: string;
  tags: string[];
  status: "ready" | "beta";
}

const DEMO_CARDS: readonly DemoCardItem[] = [
  {
    id: "adaptive-sheet",
    title: "Adaptive Dialog & Mobile Sheet",
    subtitle: "Centers as a modal on desktop and transforms into a swipe-down bottom sheet on mobile viewports.",
    tags: ["overlay", "mobile", "a11y"],
    status: "ready",
  },
  {
    id: "webview2-slider",
    title: "WebView2 Range Slider",
    subtitle: "Dual onInput + pointer-coordinate stepping for glitch-free continuous drags in Chromium and WebView2.",
    tags: ["forms", "webview2", "a11y"],
    status: "ready",
  },
  {
    id: "responsive-shell",
    title: "4-Form-Factor App Shell",
    subtitle: "Collapsible rail on desktop, icon rail on tablet, bottom tabs + drawer on mobile, compact header in DCC docks.",
    tags: ["layout", "mobile", "dcc"],
    status: "ready",
  },
  {
    id: "process-console",
    title: "Live Process & Log Console",
    subtitle: "Stream filtering, full-text search, auto-scroll lock, and live PID termination pills.",
    tags: ["devtools", "dcc"],
    status: "beta",
  },
];

function getInitialTheme(): "dark" | "light" {
  if (typeof window === "undefined") return "dark";
  const param = new URLSearchParams(window.location.search).get("theme");
  return param === "light" ? "light" : "dark";
}

function PrimitivesLabContent({
  config,
  onConfigPatch,
}: {
  config: Partial<AgentUiConfig>;
  onConfigPatch: (patch: Partial<AgentUiConfig>) => void;
}) {
  const { toast } = useAgentToast();
  const profile = useViewportProfile();

  const [activeNav, setActiveNav] = useState<"catalog" | "controls" | "console" | "appearance">("catalog");
  const [search, setSearch] = useState("");
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState("controls");
  const [devMode, setDevMode] = useState(true);
  const [telemetryEnabled, setTelemetryEnabled] = useState(true);
  const [runMode, setRunMode] = useState<"external" | "console">("external");
  const [scalePct, setScalePct] = useState(50);
  const [hostTarget, setHostTarget] = useState("webview2");
  const [note, setNote] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [consoleDrawerOpen, setConsoleDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(true);
  const [lastAction, setLastAction] = useState("Idle");
  const [logs, setLogs] = useState([
    { id: 1, timestamp: Date.now() - 4000, stream: "info" as const, source: "host", message: "AuroraView Agent UI Lab initialized" },
    { id: 2, timestamp: Date.now() - 2500, stream: "stdout" as const, source: "4210", message: "WebView2 surface attached (scale=1.0)" },
    { id: 3, timestamp: Date.now() - 1000, stream: "stderr" as const, source: "4210", message: "Notice: coarse-pointer target floor active on touch" },
  ]);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return DEMO_CARDS.filter((card) => {
      const matchesQ =
        !q ||
        card.title.toLowerCase().includes(q) ||
        card.subtitle.toLowerCase().includes(q);
      const matchesTags =
        selectedTags.size === 0 ||
        Array.from(selectedTags).every((t) => card.tags.includes(t));
      return matchesQ && matchesTags;
    });
  }, [search, selectedTags]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) next.delete(tag);
      else next.add(tag);
      return next;
    });
  };

  const navItems = [
    {
      id: "catalog",
      label: "Catalog",
      icon: "⊞",
      active: activeNav === "catalog",
      mobileTab: true,
      onClick: () => setActiveNav("catalog"),
    },
    {
      id: "controls",
      label: "Controls",
      icon: "⚙",
      active: activeNav === "controls",
      mobileTab: true,
      onClick: () => setActiveNav("controls"),
    },
    {
      id: "console",
      label: "Console",
      icon: ">_",
      badge: logs.length,
      active: activeNav === "console",
      mobileTab: true,
      onClick: () => setActiveNav("console"),
    },
    {
      id: "appearance",
      label: "Themes",
      icon: "◐",
      section: "utility" as const,
      active: activeNav === "appearance",
      mobileTab: true,
      onClick: () => setActiveNav("appearance"),
    },
  ];

  return (
    <>
      <AgentAppShell
        brand={<span style={{ fontWeight: 800, fontSize: "0.95rem" }}>AV</span>}
        title="Agent UI Primitives Lab"
        subtitle={`${profile.formFactor} · ${profile.width}×${profile.height} · ${config.theme ?? "dark"}`}
        navItems={navItems}
        topBarEnd={
          <>
            <AgentButton
              variant="outline"
              size="sm"
              data-testid="toggle-theme-btn"
              onClick={() =>
                onConfigPatch({ theme: config.theme === "light" ? "dark" : "light" })
              }
            >
              {config.theme === "light" ? "Dark" : "Light"}
            </AgentButton>
            <AgentButton
              variant="secondary"
              size="sm"
              data-testid="open-sheet-btn"
              onClick={() => setSheetOpen(true)}
            >
              Open Sheet
            </AgentButton>
            <AgentDropdownMenu
              label="Quick actions"
              trigger={
                <AgentButton variant="primary" size="sm" data-testid="open-menu-btn">
                  Actions
                </AgentButton>
              }
              items={[
                {
                  id: "toast",
                  label: "Trigger Toast",
                  shortcut: "T",
                  onSelect: () => {
                    setLastAction("Toast triggered");
                    toast({ title: "Action verified", description: "Cross-platform toast delivered.", tone: "success" });
                  },
                },
                {
                  id: "console",
                  label: "Open Bottom Drawer",
                  shortcut: "C",
                  onSelect: () => {
                    setLastAction("Drawer opened");
                    setConsoleDrawerOpen(true);
                  },
                },
                {
                  id: "palette",
                  label: "Command Palette",
                  shortcut: "⌘K",
                  separatorBefore: true,
                  onSelect: () => setPaletteOpen(true),
                },
              ]}
            />
          </>
        }
        banner={
          bannerVisible ? (
            <AgentAlertBanner
              tone="info"
              title="AV-UI-STD v1.0 Active"
              description={`Live viewport profile: ${profile.formFactor}. Last action: ${lastAction}.`}
              onDismiss={() => setBannerVisible(false)}
            />
          ) : null
        }
      >
        <div style={{ maxWidth: "68rem", margin: "0 auto", display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <AgentBreadcrumbs
            items={[
              { id: "root", label: "AuroraView", onClick: () => setActiveNav("catalog") },
              { id: "lab", label: "Primitives Lab" },
              { id: "section", label: activeNav },
            ]}
          />

          <AgentMetricGrid
            items={[
              { id: "cards", label: "Matching Primitives", value: String(filteredCards.length), delta: "of 4", deltaTone: "neutral" },
              { id: "scale", label: "Viewport Zoom", value: `${scalePct}%`, delta: hostTarget, deltaTone: "neutral" },
              { id: "dev", label: "Dev Mode", value: devMode ? "Enabled" : "Off", delta: runMode, deltaTone: devMode ? "positive" : "neutral" },
            ]}
          />

          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            <AgentSearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search primitives (e.g. slider, sheet, shell)..."
              shortcutHint="/"
            />
            <AgentTagFilterBar
              label="Category"
              options={[
                { id: "overlay", label: "Overlay", count: 1 },
                { id: "mobile", label: "Mobile", count: 2 },
                { id: "forms", label: "Forms", count: 1 },
                { id: "webview2", label: "WebView2", count: 1 },
                { id: "dcc", label: "DCC", count: 2 },
                { id: "a11y", label: "A11y", count: 2 },
              ]}
              selected={selectedTags}
              onToggle={toggleTag}
              onClear={() => setSelectedTags(new Set())}
            />
          </div>

          {filteredCards.length === 0 ? (
            <AgentEmptyState
              title="No matching primitives"
              description="Clear search or tag filters to restore all cross-platform primitives."
              action={
                <AgentButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setSelectedTags(new Set());
                  }}
                >
                  Reset filters
                </AgentButton>
              }
            />
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 17.5rem), 1fr))", gap: "0.85rem" }}>
              {filteredCards.map((card) => (
                <AgentCard
                  key={card.id}
                  title={card.title}
                  subtitle={card.subtitle}
                  badge={<AgentBadge tone={card.status === "ready" ? "success" : "info"} dot>{card.status}</AgentBadge>}
                  actions={
                    <AgentTooltip content="Inspect component">
                      <AgentButton
                        variant="subtle"
                        size="sm"
                        onClick={() => {
                          setLastAction(`Inspected ${card.id}`);
                          setSheetOpen(true);
                        }}
                      >
                        Inspect
                      </AgentButton>
                    </AgentTooltip>
                  }
                  footer={
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                      {card.tags.map((t) => (
                        <AgentBadge key={t} tone="neutral" variant="outline">
                          {t}
                        </AgentBadge>
                      ))}
                    </div>
                  }
                />
              ))}
            </div>
          )}

          <AgentTabs
            value={tab}
            onChange={setTab}
            variant="segmented"
            items={[
              {
                id: "controls",
                label: "Interactive Controls",
                content: (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 17rem), 1fr))", gap: "1rem", paddingTop: "0.5rem" }}>
                    <AgentCard title="Toggles & Choices">
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                        <AgentSwitch
                          checked={devMode}
                          onChange={setDevMode}
                          label="Developer mode"
                          description="Enable live inspection and hot reload hooks."
                        />
                        <AgentCheckbox
                          checked={telemetryEnabled}
                          onChange={setTelemetryEnabled}
                          label="Collect layout shift telemetry"
                          description="Monitor CLS and interaction latency."
                        />
                        <AgentRadioGroup
                          label="Execution mode"
                          value={runMode}
                          layout="inline"
                          onChange={setRunMode}
                          options={[
                            { value: "external", label: "External Window" },
                            { value: "console", label: "Console Dock" },
                          ]}
                        />
                      </div>
                    </AgentCard>

                    <AgentCard title="Range, Select & Inputs">
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                        <AgentSlider
                          label="Canvas Zoom"
                          min={0}
                          max={100}
                          step={5}
                          unit="%"
                          value={scalePct}
                          onChange={setScalePct}
                        />
                        <AgentSelect
                          label="Target Host Runtime"
                          value={hostTarget}
                          onChange={setHostTarget}
                          options={[
                            { value: "webview2", label: "Windows WebView2", description: "Native Edge Chromium host" },
                            { value: "wkwebview", label: "macOS WKWebView", description: "Apple WebKit host" },
                            { value: "mobile-web", label: "Mobile Browser", description: "Coarse pointer touch surface" },
                          ]}
                        />
                        <AgentInput
                          label="Workspace Tag"
                          placeholder="e.g. gallery-v2"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          description="Synced to audit receipt metadata."
                        />
                        <AgentProgressBar value={scalePct} label="Completion" showValue tone="info" />
                      </div>
                    </AgentCard>
                  </div>
                ),
              },
              {
                id: "console",
                label: "Process Console",
                badge: logs.length,
                content: (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem", paddingTop: "0.5rem" }}>
                    <AgentProcessConsole
                      entries={logs}
                      processes={[{ pid: 4210, label: "gallery_host.py", running: true }]}
                      onClear={() => setLogs([])}
                      onKillProcess={(pid) => toast({ title: `Signaled PID ${pid}`, tone: "warn" })}
                    />
                    <AgentDropZone
                      title="Drop extension package or folder"
                      description="Supports .crx, .xpi, or unpacked folders in WebView2 and standard browsers."
                      onFiles={(files) =>
                        toast({ title: `Queued ${files.length} file(s)`, tone: "info" })
                      }
                    />
                  </div>
                ),
              },
              {
                id: "specs",
                label: "Specs & Disclosure",
                content: (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem", paddingTop: "0.5rem" }}>
                    <AgentAccordion
                      defaultOpenIds={["g3"]}
                      items={[
                        {
                          id: "g3",
                          title: "Gate G3 — Multi-Viewport Geometry & Touch Targets",
                          subtitle: "WCAG 2.2 SC 2.5.8 + Apple HIG / Material 3",
                          content: "Zero horizontal overflow and >=40-44px coarse touch targets across mobile, tablet, desktop, and DCC dock viewports.",
                        },
                        {
                          id: "g4",
                          title: "Gate G4 — Cross-Platform Input Parity",
                          subtitle: "Keyboard, Touch, Mouse & WebView2 Pointer Stepping",
                          content: "Every control asserts real DOM/ARIA readback after scripted clicks, keyboard arrows, Escape, and continuous drags.",
                        },
                      ]}
                    />
                    <AgentKeyValueList
                      items={[
                        { label: "Standard", value: "AV-UI-STD v1.0", mono: true },
                        { label: "Active Theme", value: `${config.theme ?? "dark"} / ${config.palette ?? "neutral"}`, mono: true },
                        { label: "Form Factor", value: profile.formFactor, mono: true },
                      ]}
                    />
                    <AgentShortcutList
                      items={[
                        { keys: ["⌘", "K"], description: "Open command palette" },
                        { keys: ["Esc"], description: "Close active modal, sheet, or menu" },
                      ]}
                    />
                    <AgentTextarea label="Reviewer notes" placeholder="Optional visual sign-off notes..." />
                    <AgentSkeleton variant="text" lines={2} />
                  </div>
                ),
              },
              {
                id: "appearance",
                label: "Appearance",
                content: (
                  <div style={{ paddingTop: "0.5rem" }}>
                    <AgentAppearancePanel value={config} onChange={onConfigPatch} />
                  </div>
                ),
              },
            ]}
          />

          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.65rem", alignItems: "center" }}>
            <AgentPopover
              title="Surface Diagnostics"
              trigger={<AgentButton variant="outline" size="sm">Open Popover</AgentButton>}
            >
              <p style={{ margin: 0, fontSize: "0.8rem" }}>
                On mobile viewports this popover automatically anchors as a thumb-friendly bottom sheet.
              </p>
            </AgentPopover>
            <AgentButton
              variant="secondary"
              size="sm"
              data-testid="fire-toast-btn"
              onClick={() => toast({ title: "Audit signal sent", description: "Live aria-live toast verified.", tone: "success" })}
            >
              Show Toast
            </AgentButton>
            <AgentButton
              variant="ghost"
              size="sm"
              onClick={() => setConsoleDrawerOpen(true)}
            >
              Bottom Drawer
            </AgentButton>
          </div>
        </div>
      </AgentAppShell>

      <AgentAdaptiveSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Cross-Platform Adaptive Sheet"
        description="Renders as a centered dialog on desktop and a swipe-to-dismiss bottom sheet on mobile."
        footer={
          <>
            <AgentButton variant="ghost" size="sm" onClick={() => setSheetOpen(false)}>
              Cancel
            </AgentButton>
            <AgentButton
              variant="primary"
              size="sm"
              onClick={() => {
                setSheetOpen(false);
                toast({ title: "Sheet confirmed", tone: "success" });
              }}
            >
              Confirm
            </AgentButton>
          </>
        }
      >
        <p style={{ margin: "0 0 0.75rem" }}>
          Focus is trapped inside this sheet while open, Escape dismisses it cleanly, and native WebView2 HWND surfaces receive an occlusion signal.
        </p>
        <AgentInput label="Quick rename" placeholder="Enter component label" />
      </AgentAdaptiveSheet>

      <AgentDrawer
        open={consoleDrawerOpen}
        onClose={() => setConsoleDrawerOpen(false)}
        side="bottom"
        height="20rem"
        title="Docked Process Console"
        description="Shared bottom drawer across desktop and embedded panels."
      >
        <AgentProcessConsole
          entries={logs}
          processes={[{ pid: 4210, label: "gallery_host.py", running: true }]}
          onClear={() => setLogs([])}
        />
      </AgentDrawer>

      <AgentCommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={[
          {
            id: "toggle-theme",
            label: "Toggle Dark / Light Theme",
            section: "Appearance",
            shortcut: "T",
            onSelect: () => onConfigPatch({ theme: config.theme === "light" ? "dark" : "light" }),
          },
          {
            id: "open-sheet",
            label: "Open Adaptive Sheet",
            section: "Overlays",
            onSelect: () => setSheetOpen(true),
          },
          {
            id: "open-console",
            label: "Open Process Console Drawer",
            section: "Tools",
            onSelect: () => setConsoleDrawerOpen(true),
          },
        ]}
      />
    </>
  );
}

function PrimitivesLabApp() {
  const [config, setConfig] = useState<Partial<AgentUiConfig>>(() => ({
    theme: getInitialTheme(),
    palette: "cool",
    density: "comfortable",
    radius: "medium",
  }));

  return (
    <AgentOverlayProvider>
      <AgentThemeProvider config={config}>
        <AgentToastProvider>
          <PrimitivesLabContent
            config={config}
            onConfigPatch={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
          />
        </AgentToastProvider>
      </AgentThemeProvider>
    </AgentOverlayProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PrimitivesLabApp />
  </StrictMode>,
);
