import { StrictMode, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AGENT_DEFAULT_UI_CONFIG,
  AGENT_SKIN_PRESETS,
  AgentAppearancePanel,
  AgentApprovalCard,
  AgentArtifactSurface,
  AgentAttachmentList,
  AgentAuthGate,
  AgentAvatar,
  AgentChangedFilesCard,
  AgentChartCard,
  AgentCheckpointBar,
  AgentChoiceCard,
  AgentCitationPill,
  AgentComposerChips,
  AgentContextMenu,
  AgentContextMeter,
  AgentDataInspector,
  AgentDataTable,
  AgentDialog,
  AgentDocumentPatchCard,
  AgentDrawer,
  AgentEffortPicker,
  AgentHostContextBar,
  AgentImageEditor,
  AgentImageGallery,
  AgentLightbox,
  AgentMarketplaceCatalog,
  AgentMcpApp,
  AgentMcpServerList,
  AgentMetricGrid,
  AgentModeSelector,
  AgentModelViewport,
  AgentNodeCanvas,
  AgentNumberScrubber,
  AgentOptionPicker,
  AgentParameterForm,
  AgentPermissionMatrix,
  AgentPlanCard,
  AgentPresencePeers,
  AgentPresenceStatus,
  AgentPreviewTabs,
  AgentProjectPicker,
  AgentPromptQueue,
  AgentPromptSuggestions,
  AgentReasoningCard,
  AgentSceneOutliner,
  AgentSessionList,
  AgentSourcesCard,
  AgentStreamingCard,
  AgentSubagentList,
  AgentTextureInspector,
  AgentThemeProvider,
  AgentThread,
  AgentTurnRecoveryCard,
  AgentVectorInput,
  AgentViewportCompare,
  AgentVirtualList,
  AgentVoiceButton,
  AgentWorkspace,
  resolveAgentPresencePhase,
  type AgentAccountProfile,
  type AgentApproval,
  type AgentApprovalDecision,
  type AgentArtifactReviewStatus,
  type AgentAuthPhase,
  type AgentBrowserTab,
  type AgentCanvasEdge,
  type AgentCanvasNode,
  type AgentChangedFile,
  type AgentChartDatum,
  type AgentChatSkin,
  type AgentChoiceOption,
  type AgentComposerChip,
  type AgentComposerDraft,
  type AgentContextMenuItem,
  type AgentContextUsage,
  type AgentDataCollection,
  type AgentDocumentPatchStatus,
  type AgentEffortLevel,
  type AgentExecutionModeOption,
  type AgentGalleryImage,
  type AgentHostContextItem,
  type AgentImageExportPayload,
  type AgentImageStroke,
  type AgentMarketplaceItem,
  type AgentMcpAppProps,
  type AgentMcpServerItem,
  type AgentMessage,
  type AgentMessageFeedback,
  type AgentMetricItem,
  type AgentModelSnapshot,
  type AgentOptionItem,
  type AgentParameterField,
  type AgentParameterValue,
  type AgentPendingTurn,
  type AgentPermissionEntry,
  type AgentPlanStep,
  type AgentPresencePeer,
  type AgentPreviewTab,
  type AgentPromptSuggestion,
  type AgentQueuedPrompt,
  type AgentReasoningStep,
  type AgentSceneNode,
  type AgentSessionItem,
  type AgentSessionStatus,
  type AgentSlashCommand,
  type AgentSourceItem,
  type AgentStreamingStatus,
  type AgentSubagentItem,
  type AgentTableColumn,
  type AgentTarget,
  type AgentTextureMap,
  type AgentUiConfig,
  type AgentVoiceState,
  type AgentWorkspacePanel,
} from "../../src/index.js";
import "../../src/styles.css";
import "./studio.css";
import timingView from "./timing-view.html?raw";
import { StudioBrowser } from "./browser-demo.js";
import { StudioHudShowcase } from "./hud-showcase.js";
import { StudioViewportIconsShowcase } from "./viewport-icons-showcase.js";

/* -------------------------------------------------------------------------- */
/* Procedural inline SVG helpers (zero external network fetches)              */
/* -------------------------------------------------------------------------- */

function svgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

const VIEWPORT_BEFORE_URI = svgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <defs>
    <linearGradient id="bgB" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#191b20"/>
      <stop offset="68%" stop-color="#121318"/>
      <stop offset="100%" stop-color="#0d0e12"/>
    </linearGradient>
    <radialGradient id="sphereB" cx="46%" cy="32%" r="60%">
      <stop offset="0%" stop-color="#eceef2"/>
      <stop offset="30%" stop-color="#9ca3af"/>
      <stop offset="72%" stop-color="#4b515c"/>
      <stop offset="100%" stop-color="#22252b"/>
    </radialGradient>
    <linearGradient id="pedB" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#24272f"/>
      <stop offset="50%" stop-color="#3c404b"/>
      <stop offset="100%" stop-color="#1d1f26"/>
    </linearGradient>
  </defs>
  <rect width="960" height="540" fill="url(#bgB)"/>
  <g stroke="#ffffff" stroke-opacity="0.06" stroke-width="1">
    <line x1="0" y1="392" x2="960" y2="392"/>
    <line x1="0" y1="428" x2="960" y2="428"/>
    <line x1="0" y1="474" x2="960" y2="474"/>
    <line x1="180" y1="392" x2="70" y2="540"/>
    <line x1="330" y1="392" x2="265" y2="540"/>
    <line x1="480" y1="392" x2="480" y2="540"/>
    <line x1="630" y1="392" x2="695" y2="540"/>
    <line x1="780" y1="392" x2="890" y2="540"/>
  </g>
  <ellipse cx="498" cy="416" rx="186" ry="30" fill="#000000" fill-opacity="0.62"/>
  <rect x="332" y="366" width="296" height="44" rx="10" fill="url(#pedB)" stroke="#ffffff" stroke-opacity="0.1"/>
  <ellipse cx="480" cy="368" rx="146" ry="16" fill="#464b57"/>
  <circle cx="480" cy="242" r="118" fill="url(#sphereB)"/>
  <ellipse cx="464" cy="186" rx="46" ry="26" fill="#ffffff" fill-opacity="0.45"/>
  <rect x="24" y="20" width="218" height="28" rx="6" fill="#090a0d" fill-opacity="0.72" stroke="#ffffff" stroke-opacity="0.12"/>
  <text x="36" y="39" fill="#d4d4dc" font-family="ui-monospace,Consolas,monospace" font-size="12">S02/SH140 · BASELINE v06</text>
  <rect x="738" y="20" width="198" height="28" rx="6" fill="#2a1618" fill-opacity="0.88" stroke="#fca5a5" stroke-opacity="0.45"/>
  <text x="752" y="39" fill="#fca5a5" font-family="ui-monospace,Consolas,monospace" font-size="12">48.4 s/f · OVER 45s</text>
  <text x="26" y="518" fill="#8d929e" font-family="ui-monospace,Consolas,monospace" font-size="11">ARNOLD · FLAT FILL · KEY 0.00 EV · SAMPLES 6</text>
</svg>
`);

const VIEWPORT_AFTER_URI = svgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <defs>
    <radialGradient id="studioGlow" cx="28%" cy="22%" r="72%">
      <stop offset="0%" stop-color="#35281c"/>
      <stop offset="48%" stop-color="#171920"/>
      <stop offset="100%" stop-color="#0b0d12"/>
    </radialGradient>
    <radialGradient id="rimHalo" cx="76%" cy="32%" r="42%">
      <stop offset="0%" stop-color="#60a5fa" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#60a5fa" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="sphereA" cx="34%" cy="28%" r="68%">
      <stop offset="0%" stop-color="#fff4e0"/>
      <stop offset="22%" stop-color="#d89b56"/>
      <stop offset="56%" stop-color="#4e596e"/>
      <stop offset="86%" stop-color="#1e2736"/>
      <stop offset="100%" stop-color="#60a5fa"/>
    </radialGradient>
    <linearGradient id="pedA" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#40352a"/>
      <stop offset="48%" stop-color="#292e3a"/>
      <stop offset="100%" stop-color="#1e2d42"/>
    </linearGradient>
    <linearGradient id="floorBounce" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.16"/>
      <stop offset="55%" stop-color="#1f2430" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="#60a5fa" stop-opacity="0.18"/>
    </linearGradient>
  </defs>
  <rect width="960" height="540" fill="url(#studioGlow)"/>
  <rect width="960" height="540" fill="url(#rimHalo)"/>
  <rect x="0" y="392" width="960" height="148" fill="url(#floorBounce)"/>
  <g stroke="#ffffff" stroke-opacity="0.055" stroke-width="1">
    <line x1="0" y1="392" x2="960" y2="392"/>
    <line x1="0" y1="428" x2="960" y2="428"/>
    <line x1="0" y1="474" x2="960" y2="474"/>
    <line x1="180" y1="392" x2="70" y2="540"/>
    <line x1="330" y1="392" x2="265" y2="540"/>
    <line x1="480" y1="392" x2="480" y2="540"/>
    <line x1="630" y1="392" x2="695" y2="540"/>
    <line x1="780" y1="392" x2="890" y2="540"/>
  </g>
  <ellipse cx="516" cy="416" rx="198" ry="30" fill="#040507" fill-opacity="0.68"/>
  <rect x="332" y="366" width="296" height="44" rx="10" fill="url(#pedA)" stroke="#93c5fd" stroke-opacity="0.18"/>
  <ellipse cx="480" cy="368" rx="146" ry="16" fill="#2d3340"/>
  <circle cx="480" cy="242" r="118" fill="url(#sphereA)"/>
  <path d="M565 157 A118 118 0 0 1 566 326" fill="none" stroke="#93c5fd" stroke-width="4" stroke-opacity="0.72"/>
  <ellipse cx="430" cy="194" rx="34" ry="19" transform="rotate(-24 430 194)" fill="#fff8eb" fill-opacity="0.62"/>
  <rect x="24" y="20" width="222" height="28" rx="6" fill="#090a0d" fill-opacity="0.72" stroke="#ffffff" stroke-opacity="0.12"/>
  <text x="36" y="39" fill="#f3f0e8" font-family="ui-monospace,Consolas,monospace" font-size="12">S02/SH140 · AREA RIG v07</text>
  <rect x="752" y="20" width="184" height="28" rx="6" fill="#0f261e" fill-opacity="0.88" stroke="#34d399" stroke-opacity="0.45"/>
  <text x="766" y="39" fill="#34d399" font-family="ui-monospace,Consolas,monospace" font-size="12">38.0 s/f · WITHIN 45s</text>
  <text x="26" y="518" fill="#a8b3c7" font-family="ui-monospace,Consolas,monospace" font-size="11">ACEScg · KEY +0.35 EV · RIM 6100K · SAMPLES 3</text>
</svg>
`);

const PASS_SPECULAR_URI = svgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <defs>
    <radialGradient id="specLobe" cx="35%" cy="28%" r="48%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="22%" stop-color="#fde68a" stop-opacity="0.78"/>
      <stop offset="52%" stop-color="#38bdf8" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#050608" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="960" height="540" fill="#07080b"/>
  <circle cx="480" cy="242" r="118" fill="#0d0f14" stroke="#1e293b" stroke-width="1.5"/>
  <circle cx="480" cy="242" r="118" fill="url(#specLobe)"/>
  <path d="M568 159 A118 118 0 0 1 572 320" fill="none" stroke="#bae6fd" stroke-width="5" stroke-opacity="0.9"/>
  <ellipse cx="428" cy="192" rx="28" ry="14" transform="rotate(-24 428 192)" fill="#ffffff" fill-opacity="0.95"/>
  <line x1="336" y1="368" x2="624" y2="368" stroke="#93c5fd" stroke-width="2" stroke-opacity="0.45"/>
  <text x="24" y="38" fill="#cbd5e1" font-family="ui-monospace,Consolas,monospace" font-size="12">AOV · SPECULAR_DIRECT · 1920×1080</text>
</svg>
`);

const PASS_CRYPTO_URI = svgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <rect width="960" height="540" fill="#1e2433"/>
  <rect x="0" y="392" width="960" height="148" fill="#2d4a44"/>
  <rect x="332" y="366" width="296" height="44" rx="10" fill="#7c5cbf"/>
  <ellipse cx="480" cy="368" rx="146" ry="16" fill="#9072d4"/>
  <circle cx="480" cy="242" r="118" fill="#e07a5f"/>
  <rect x="24" y="20" width="246" height="28" rx="6" fill="#0b0d12" fill-opacity="0.78"/>
  <text x="36" y="39" fill="#f0f0f2" font-family="ui-monospace,Consolas,monospace" font-size="12">AOV · CRYPTO_OBJECT · 32-BIT</text>
  <g font-family="ui-monospace,Consolas,monospace" font-size="11">
    <rect x="24" y="492" width="12" height="12" rx="2" fill="#e07a5f"/><text x="42" y="502" fill="#e2e8f0">hero_mech_geo</text>
    <rect x="164" y="492" width="12" height="12" rx="2" fill="#7c5cbf"/><text x="182" y="502" fill="#e2e8f0">pedestal_base</text>
    <rect x="296" y="492" width="12" height="12" rx="2" fill="#2d4a44"/><text x="314" y="502" fill="#e2e8f0">ground_catcher</text>
  </g>
</svg>
`);

const VIEWPORT_PASSES: readonly AgentGalleryImage[] = [
  {
    id: "pass-beauty",
    src: VIEWPORT_AFTER_URI,
    alt: "Shot 140 Beauty ACEScg lookdev render",
    caption: "Beauty · ACEScg",
    meta: "1920×1080 · EXR 16-bit",
    badge: "38.0 s",
    width: 1920,
    height: 1080,
  },
  {
    id: "pass-specular",
    src: PASS_SPECULAR_URI,
    alt: "Shot 140 Specular Direct AOV pass",
    caption: "Specular Direct",
    meta: "specular_direct · 3 spp",
    badge: "AOV",
    width: 1920,
    height: 1080,
  },
  {
    id: "pass-crypto",
    src: PASS_CRYPTO_URI,
    alt: "Shot 140 Cryptomatte Object ID pass",
    caption: "Cryptomatte ID",
    meta: "crypto_object · 32-bit",
    badge: "Crypto",
    width: 1920,
    height: 1080,
  },
];

function buildRenderBudgetArtifactHtml(opts: {
  theme: "dark" | "light";
  version: string;
  exposure: number;
  keyIntensity: number;
}): string {
  const dark = opts.theme === "dark";
  const isV2 = opts.version === "v2";
  const frames = isV2
    ? [
        { frame: 112, sec: 34.0, rays: "18.2M", note: "Clear key/fill" },
        { frame: 128, sec: 42.0, rays: "22.9M", note: "Hero peak specular" },
        { frame: 144, sec: 38.0, rays: "20.4M", note: "Rim catchlight" },
      ]
    : [
        { frame: 112, sec: 41.2, rays: "24.1M", note: "Broad dome fill" },
        { frame: 128, sec: 48.4, rays: "31.8M", note: "Over 45s ceiling" },
        { frame: 144, sec: 44.6, rays: "27.5M", note: "Near ceiling" },
      ];
  const avg = (frames.reduce((sum, f) => sum + f.sec, 0) / frames.length).toFixed(1);
  const peak = Math.max(...frames.map((f) => f.sec)).toFixed(1);
  const withinBudget = frames.every((f) => f.sec <= 45);
  const expText = `${opts.exposure >= 0 ? "+" : ""}${opts.exposure.toFixed(2)} EV`;

  const bg = dark ? "#141519" : "#fafaf8";
  const card = dark ? "#1c1d22" : "#ffffff";
  const border = dark ? "rgba(255,255,255,0.09)" : "rgba(20,20,19,0.1)";
  const text = dark ? "#f0f0f2" : "#141413";
  const muted = dark ? "#a1a1aa" : "#57564f";
  const accent = withinBudget ? (dark ? "#34d399" : "#15803d") : (dark ? "#fca5a5" : "#b91c1c");
  const barColor = dark ? "#7cb4ff" : "#2563eb";
  const overColor = dark ? "#f87171" : "#dc2626";
  const grid = dark ? "rgba(255,255,255,0.07)" : "rgba(20,20,19,0.08)";

  const budgetY = Math.round(132 - (45 / 55) * 112);
  const barsSvg = frames
    .map((item, idx) => {
      const x = 58 + idx * 116;
      const maxH = 112;
      const h = Math.round((Math.min(item.sec, 55) / 55) * maxH);
      const y = 132 - h;
      const fill = item.sec > 45 ? overColor : barColor;
      const nearCeiling = Math.abs(y - 7 - budgetY) < 12;
      const labelY = nearCeiling ? y + 16 : y - 7;
      const labelFill = nearCeiling ? "#ffffff" : text;
      return `
        <g>
          <rect x="${x}" y="${y}" width="62" height="${h}" rx="6" fill="${fill}" opacity="0.9"/>
          <text x="${x + 31}" y="${labelY}" text-anchor="middle" fill="${labelFill}" font-size="11" font-weight="600">${item.sec.toFixed(1)}s</text>
          <text x="${x + 31}" y="150" text-anchor="middle" fill="${muted}" font-size="11">F${item.frame}</text>
        </g>`;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 16px;
    background: ${bg}; color: ${text};
    font: 13px/1.5 "Inter", "Segoe UI", system-ui, sans-serif;
    font-variant-numeric: tabular-nums;
  }
  .top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 14px; }
  .title { font-size: 14px; font-weight: 650; margin: 0; letter-spacing: -0.015em; }
  .sub { font-size: 11.5px; color: ${muted}; margin: 2px 0 0; }
  .pill {
    font-size: 11px; font-weight: 600; padding: 3px 9px; border-radius: 999px;
    border: 1px solid ${border}; color: ${accent}; background: ${card};
  }
  .kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 14px; }
  .kpi { padding: 10px 11px; border-radius: 9px; background: ${card}; border: 1px solid ${border}; }
  .kpi-label { font-size: 10.5px; color: ${muted}; text-transform: uppercase; letter-spacing: 0.04em; }
  .kpi-val { font-size: 18px; font-weight: 650; margin-top: 3px; letter-spacing: -0.02em; }
  .panel { padding: 12px; border-radius: 10px; background: ${card}; border: 1px solid ${border}; margin-bottom: 12px; }
  .panel-head { display: flex; justify-content: space-between; font-size: 11.5px; color: ${muted}; margin-bottom: 8px; }
  svg { width: 100%; height: auto; display: block; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { text-align: left; font-size: 10.5px; color: ${muted}; font-weight: 600; padding: 6px 4px; border-bottom: 1px solid ${border}; }
  td { padding: 7px 4px; border-bottom: 1px solid ${border}; }
  tr:last-child td { border-bottom: 0; }
  .mono { font-family: "JetBrains Mono", Consolas, monospace; font-size: 11.5px; }
</style>
</head>
<body>
  <header class="top">
    <div>
      <h1 class="title">Shot 140 · Render Budget (${isV2 ? "v2 Area Rig" : "v1 Baseline"})</h1>
      <p class="sub">keyLight_01 ${expText} · ${opts.keyIntensity.toFixed(0)} cd · Ceiling 45.0s</p>
    </div>
    <span class="pill">${withinBudget ? "PASS · 3/3 frames" : "OVER · Frame 128"}</span>
  </header>

  <section class="kpis">
    <div class="kpi"><div class="kpi-label">Average</div><div class="kpi-val">${avg}s</div></div>
    <div class="kpi"><div class="kpi-label">Peak Frame</div><div class="kpi-val">${peak}s</div></div>
    <div class="kpi"><div class="kpi-label">Area Samples</div><div class="kpi-val">${isV2 ? "3 spp" : "6 spp"}</div></div>
  </section>

  <section class="panel">
    <div class="panel-head"><span>Per-Frame Render Duration</span><span>Dashed line: 45s budget</span></div>
    <svg viewBox="0 0 420 162" role="img" aria-label="Render budget bar chart">
      <line x1="34" y1="20" x2="404" y2="20" stroke="${grid}"/>
      <line x1="34" y1="76" x2="404" y2="76" stroke="${grid}"/>
      <line x1="34" y1="132" x2="404" y2="132" stroke="${border}"/>
      <line x1="34" y1="${budgetY}" x2="404" y2="${budgetY}" stroke="${accent}" stroke-width="1.5" stroke-dasharray="5 4"/>
      <text x="404" y="${budgetY - 5}" text-anchor="end" fill="${accent}" font-size="10" font-weight="600">45s ceiling</text>
      <text x="26" y="135" text-anchor="end" fill="${muted}" font-size="10">0</text>
      <text x="26" y="79" text-anchor="end" fill="${muted}" font-size="10">28</text>
      <text x="26" y="24" text-anchor="end" fill="${muted}" font-size="10">55s</text>
      ${barsSvg}
    </svg>
  </section>

  <section class="panel">
    <table>
      <thead><tr><th>Frame</th><th>Duration</th><th>Shadow Rays</th><th>Note</th></tr></thead>
      <tbody>
        ${frames.map((f) => `<tr><td class="mono">F${f.frame}</td><td class="mono">${f.sec.toFixed(1)} s</td><td class="mono">${f.rays}</td><td>${f.note}</td></tr>`).join("")}
      </tbody>
    </table>
  </section>
</body>
</html>`;
}

/* -------------------------------------------------------------------------- */
/* Studio fixtures & static metadata                                          */
/* -------------------------------------------------------------------------- */

interface StudioSession {
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
  pinned?: boolean;
  group: string;
  updatedAt: Date;
}

const DEFAULT_STUDIO_CONFIG: AgentUiConfig = {
  ...AGENT_DEFAULT_UI_CONFIG,
  theme: "dark",
  palette: "neutral",
  skin: "studio",
  density: "comfortable",
  radius: "medium",
  weight: "450",
  decoration: "none",
  activityMode: "trace",
};

const now = Date.now();
const INITIAL_SESSIONS: StudioSession[] = [
  {
    id: "streaming",
    title: "Shot 140 · Lighting & Plan",
    subtitle: "Lookdev v07 · 45s frame budget",
    badge: "Maya",
    pinned: true,
    group: "Today",
    updatedAt: new Date(now - 2 * 60_000),
  },
  {
    id: "welcome",
    title: "New conversation",
    subtitle: "Starter prompts & DCC telemetry",
    group: "Today",
    updatedAt: new Date(now - 9 * 60_000),
  },
  {
    id: "handoff",
    title: "Material handoff & Params",
    subtitle: "Sliders, patches & recovery",
    badge: "Lookdev",
    group: "Today",
    updatedAt: new Date(now - 24 * 60_000),
  },
  {
    id: "approval",
    title: "Multi-option Scene Approval",
    subtitle: "Maya batch · Live preview sync",
    badge: "Action",
    group: "Today",
    updatedAt: new Date(now - 41 * 60_000),
  },
];

const INITIAL_MESSAGES: Record<string, AgentMessage[]> = {
  streaming: [
    {
      id: "streaming-user",
      role: "user",
      content: "Audit shot 140 lighting against our 45-second frame budget and propose a non-destructive lookdev rig plan.",
      createdAt: new Date(now - 4 * 60_000),
    },
    {
      id: "streaming-review",
      role: "assistant",
      content:
        "**All three hero frames pass the 45-second render budget** (38.0 s average, peaking at 42.0 s on frame 128). I trimmed `keyLight_01` shadow-ray cost, synthesized an area key/rim rig, and recorded a checkpoint before applying scene edits.",
      createdAt: new Date(now - 3 * 60_000),
      activities: [
        {
          id: "read-timings",
          kind: "tool",
          status: "completed",
          name: "dcc.maya.read_render_timings",
          input: '{"scene":"shot_140.ma","frames":[112,128,144]}',
          output: "Frame 112: 34.0 s\nFrame 128: 42.0 s\nFrame 144: 38.0 s",
        },
        {
          id: "check-budget",
          kind: "command",
          status: "completed",
          command: "check-frame-budget --scene shot_140.ma --limit 45",
          cwd: "shots/sq02/sh140",
          output: "3 of 3 frames within 45.0 s budget (avg 38.0 s, peak 42.0 s)",
          exitCode: 0,
        },
        {
          id: "rig-diff",
          kind: "diff",
          status: "completed",
          path: "shots/sq02/sh140/lighting_rig_v07.usda",
          patch: [
            "@@ -14,6 +14,7 @@ def RectLight \"keyLight_01\" {",
            "-    float inputs:exposure = 0.0",
            "-    int arnold:samples = 6",
            "+    float inputs:exposure = 0.35",
            "+    int arnold:samples = 3",
            "+    float inputs:colorTemperature = 5400",
            " }",
            "@@ -31,3 +32,3 @@ def RectLight \"rimLight_02\" {",
            "-    float inputs:colorTemperature = 5600",
            "+    float inputs:colorTemperature = 6100",
            " }",
          ].join("\n"),
        },
      ],
    },
  ],
  welcome: [],
  handoff: [
    {
      id: "handoff-user",
      role: "user",
      content: "Prepare the shot 140 material handoff package and let me tune key exposure, roughness, and denoise before exporting.",
      createdAt: new Date(now - 26 * 60_000),
    },
    {
      id: "handoff-reply",
      role: "assistant",
      content:
        "I assembled the camera handoff notes and MaterialX manifest below. Tune the lookdev sliders (synced live with the **DCC Scene** tab), pick a delivery profile, inspect the changed files, or review the USD shader patch.",
      createdAt: new Date(now - 25 * 60_000),
    },
  ],
  approval: [
    {
      id: "approval-user",
      role: "user",
      content: "Review the proposed camera changes before applying them to shot_140.ma.",
      createdAt: new Date(now - 42 * 60_000),
    },
    {
      id: "approval-reply",
      role: "assistant",
      content:
        "The Maya bridge requested confirmation before applying `cam_v07` to `shot_140.ma`. Choose an approval scope below and watch the read-only receipt synchronize live in the **Brief** preview tab.",
      createdAt: new Date(now - 41 * 60_000),
    },
  ],
};

const REASONING_STEPS: readonly AgentReasoningStep[] = [
  {
    id: "r-search",
    kind: "search",
    label: "Locate active lighting rig overrides",
    detail: "Found 4 light nodes in lighting_rig_v07.usda",
    status: "completed",
    durationMs: 420,
    filePath: "shots/sq02/sh140/lighting_rig_v07.usda",
  },
  {
    id: "r-read",
    kind: "read",
    label: "Inspect Arnold frame telemetry & AOV budget",
    detail: "Specular indirect accounts for 41% of frame 128 cost",
    status: "completed",
    durationMs: 860,
    filePath: "shots/sq02/sh140/render_budget.html",
  },
  {
    id: "r-cmd",
    kind: "command",
    label: "Validate keyLight_01 shadow-ray ceiling",
    detail: "check-frame-budget --limit 45 → 0 warnings",
    status: "completed",
    durationMs: 1120,
    filePath: "maya://shot_140/keyLight_01",
  },
];

const INITIAL_PLAN_STEPS: readonly AgentPlanStep[] = [
  {
    id: "p1",
    title: "Profile hero frame timings & shadow rays",
    detail: "Measured F112 (34s), F128 (42s), F144 (38s) against 45s budget",
    status: "done",
    badge: "38.0 s avg",
  },
  {
    id: "p2",
    title: "Capture non-destructive scene checkpoint",
    detail: "Saved lighting_rig_v07.usda, hero_coat.mtlx, and camera lock",
    status: "done",
    badge: "3 files",
  },
  {
    id: "p3",
    title: "Synthesize balanced area key & cool rim rig",
    detail: "Tune keyLight_01 (+0.35 EV, 3 spp) and rimLight_02 (6100K)",
    status: "in_progress",
    badge: "keyLight_01",
  },
  {
    id: "p4",
    title: "Verify ACEScg lookdev A/B viewport compare",
    detail: "Inspect specular highlights and cryptomatte IDs before publish",
    status: "pending",
    badge: "Viewport",
  },
];

const STREAM_CHUNKS: readonly string[] = [
  "Inspecting keyLight_01 area spread (42° -> 34°) to tighten core shadow falloff…\n",
  "Balancing key/fill luminance ratio at 2.6:1 with ACEScg 1.3 view transform…\n",
  "Lowering rect light samples from 6 -> 3 spp while keeping OptiX denoise variance < 0.008…\n",
  "Shifting rimLight_02 to 6100K (+18% grazing separation on hero_mech_geo bevels).\n",
  "Result: Peak frame 128 dropped from 48.4 s -> 42.0 s (-13.2%), cleanly within the 45 s ceiling.",
];

const STREAM_FULL_TEXT = STREAM_CHUNKS.join("");

const INITIAL_SUBAGENTS: readonly AgentSubagentItem[] = [
  {
    id: "sub-lookdev",
    name: "Lookdev Specialist",
    role: "Lighting & Shaders",
    roleTone: "lookdev",
    status: "completed",
    elapsedMs: 1840,
    summary: "Balanced key/fill ratio to 2.6:1 and trimmed specular bounce depth.",
  },
  {
    id: "sub-rig",
    name: "Rigging Auditor",
    role: "Skeleton & Deformers",
    roleTone: "rig",
    status: "completed",
    elapsedMs: 920,
    summary: "Verified hero_rig_grp joints remain locked across frames 101–156.",
  },
  {
    id: "sub-validate",
    name: "Scene Validator",
    role: "USD / Render Gate",
    roleTone: "code",
    status: "running",
    currentAction: "Verifying AOV cryptomatte manifest across frames 101–156…",
    elapsedMs: 1150,
  },
];

const STUDIO_SOURCES: readonly AgentSourceItem[] = [
  {
    id: "src-budget",
    index: 1,
    title: "Shot 140 Render Budget Report",
    host: "artifact://render-budget",
    badge: "Artifact",
    snippet: "All 3 hero frames average 38.0 s against the 45 s per-frame ceiling.",
  },
  {
    id: "src-camera",
    index: 2,
    title: "Camera Handoff Notes · v07",
    host: "studio.local/camera-handoff",
    badge: "Browser",
    snippet: "Focal length 50mm lock on frames 101–156 with ACEScg view transform.",
  },
  {
    id: "src-viewport",
    index: 3,
    title: "Lookdev Viewport A/B Capture",
    host: "viewport://shot-140",
    badge: "Viewport",
    snippet: "Area Rig v07 removes harsh fill hotspot while reducing shadow rays 22%.",
  },
];

const HANDOFF_PARAM_FIELDS: readonly AgentParameterField[] = [
  {
    id: "exposure",
    label: "Key exposure",
    kind: "range",
    description: "Synced live with DCC Scene scrubber & Artifact report",
    min: -2,
    max: 4,
    step: 0.05,
    unit: " EV",
  },
  {
    id: "roughness",
    label: "Clearcoat roughness",
    kind: "range",
    description: "Target specular lobe width for neutral HDRI review",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
  },
  {
    id: "samples",
    label: "Camera AA samples",
    kind: "number",
    description: "Bounded for 45s frame budget",
    min: 16,
    max: 512,
    step: 16,
    unit: "spp",
  },
  {
    id: "denoise",
    label: "OptiX AOV denoise",
    kind: "boolean",
    description: "Apply temporal denoiser on beauty + specular passes",
  },
];

const HANDOFF_CHOICES: readonly AgentChoiceOption[] = [
  {
    id: "exr-16",
    label: "ACEScg EXR 16-bit Multi-Channel",
    description: "Beauty, Specular Direct, and Cryptomatte IDs bundled in one EXR",
    badge: "Recommended",
  },
  {
    id: "mtlx-usd",
    label: "USD + MaterialX Handoff Package",
    description: "Portable shader graph and UDIM manifest for Maya / Blender / Houdini",
    badge: "Cross-DCC",
  },
  {
    id: "mp4-review",
    label: "Turntable H.264 Review Slate",
    description: "Quick 24 fps lookdev preview with burned-in telemetry",
    badge: "Fast",
  },
];

const HANDOFF_CHANGED_FILES: readonly AgentChangedFile[] = [
  {
    id: "cf-rig",
    path: "shots/sq02/sh140/lighting_rig_v07.usda",
    additions: 14,
    deletions: 6,
    status: "modified",
    patch: [
      "@@ -14,4 +14,5 @@ def RectLight \"keyLight_01\" {",
      "-    float inputs:exposure = 0.0",
      "+    float inputs:exposure = 0.35",
      "+    float inputs:spread = 0.58",
      " }",
    ].join("\n"),
  },
  {
    id: "cf-mtlx",
    path: "shots/sq02/sh140/materials/hero_coat.mtlx",
    additions: 8,
    deletions: 3,
    status: "modified",
  },
  {
    id: "cf-manifest",
    path: "shots/sq02/sh140/texture_manifest.json",
    additions: 22,
    deletions: 0,
    status: "added",
  },
];

const MODEL_OPTIONS: readonly AgentOptionItem[] = [
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon",
    group: "Cloud Frontier",
    badge: "Fast",
    description: "Multimodal lookdev synthesis & rapid scene reasoning",
    keywords: ["gemini", "google", "multimodal", "fast"],
  },
  {
    id: "claude-sonnet",
    label: "Claude Sonnet",
    group: "Cloud Frontier",
    badge: "Editorial",
    description: "Deep shader refactoring and long-form technical reviews",
    keywords: ["claude", "anthropic", "editorial"],
  },
  {
    id: "gpt-5-codex",
    label: "GPT-5 Codex",
    group: "Cloud Frontier",
    badge: "Code",
    description: "Autonomous USD diffs, Python DCC tools, and test rigs",
    keywords: ["gpt", "codex", "openai", "code"],
  },
  {
    id: "dcc-local-router",
    label: "DCC Local Router",
    group: "Studio Local",
    badge: "Offline",
    description: "Zero-latency local bridge for Maya, Blender & Houdini",
    keywords: ["local", "offline", "dcc", "maya", "blender"],
  },
];

const EXECUTION_MODES: readonly AgentExecutionModeOption[] = [
  { id: "ask", label: "Ask", description: "Read-only inspection and guidance", tone: "neutral" },
  { id: "plan", label: "Plan", description: "Propose structured checklists before mutating", tone: "info" },
  { id: "auto", label: "Auto", description: "Execute safe non-destructive DCC tools", tone: "warning" },
];

const DCC_TARGETS: readonly AgentTarget[] = [
  { id: "maya:keyLight_01", label: "keyLight_01", badge: "Maya", detail: "RectLight · lighting_rig_v07", keywords: ["light", "maya", "key"] },
  { id: "blender:shot-140", label: "Shot 140", badge: "Blender", detail: "Lookdev scene · 101–156", keywords: ["lighting", "blender", "shot"] },
  { id: "maya:camera", label: "hero_cam_01", badge: "Maya", detail: "50mm layout camera · v07", keywords: ["camera", "layout", "maya"] },
  { id: "usd:lookdev-v07", label: "lighting_rig_v07.usda", badge: "USD", detail: "Sublayer override", keywords: ["usd", "rig", "layer"] },
];

const STUDIO_SKILLS: readonly AgentTarget[] = [
  { id: "dcc-lookdev", label: "dcc-lookdev", badge: "Maya", detail: "Three-point lighting & ACEScg budget", keywords: ["lighting", "lookdev", "arnold"] },
  { id: "dcc-rigging", label: "dcc-rigging", badge: "Rig", detail: "Skeleton orientation & skinning audit", keywords: ["rig", "skeleton", "joints"] },
  { id: "code-review", label: "code-review", badge: "USD", detail: "Shader diff & pipeline lint", keywords: ["review", "diff", "usd"] },
];

const SLASH_COMMANDS: readonly AgentSlashCommand[] = [
  { id: "plan", name: "/plan", description: "Switch to Plan mode and draft a shot checklist", badge: "Mode", keywords: ["checklist", "plan"] },
  { id: "compact", name: "/compact", description: "Compact context window (118k → 34k tokens)", badge: "Context", keywords: ["tokens", "memory"] },
  { id: "customize", name: "/customize", description: "Open Appearance & Layout drawer", badge: "Theme", keywords: ["skin", "theme", "drawer"] },
  { id: "dock", name: "/dock", description: "Toggle Desktop wide vs 390px DCC Dock layout", badge: "Layout", keywords: ["compact", "dcc", "width"] },
  { id: "stream", name: "/stream", description: "Replay the live lookdev streaming card", badge: "Demo", keywords: ["replay", "tokens"] },
  { id: "queue", name: "/queue", description: "Enqueue a follow-up prompt into Prompt Queue", badge: "Queue", keywords: ["steer", "followup"] },
];

const WELCOME_SUGGESTIONS: readonly AgentPromptSuggestion[] = [
  {
    id: "sug-budget",
    category: "Lookdev · Maya",
    label: "Audit 45s render budget",
    description: "Inspect frame timings, shadow rays, and AOV cost for shot 140.",
    prompt: "Audit shot 140 frame timings against the 45-second render budget and flag any bottleneck lights.",
  },
  {
    id: "sug-rig",
    category: "Rigging · QA",
    label: "Check hero rig orientation",
    description: "Verify joint axes, locked transforms, and skinning weights on hero_rig_grp.",
    prompt: "Run a non-destructive skeleton orientation check on hero_rig_grp before animation handoff.",
  },
  {
    id: "sug-usd",
    category: "Pipeline · USD",
    label: "Diff lighting_rig_v07.usda",
    description: "Summarize exposure, sample count, and color temperature overrides.",
    prompt: "Generate a clean USD diff comparing lighting_rig_v06.usda and lighting_rig_v07.usda.",
  },
  {
    id: "sug-handoff",
    category: "Handoff · ACEScg",
    label: "Package MaterialX handoff",
    description: "Collect UDIM manifests, shader versions, and neutral turntable renders.",
    prompt: "Prepare the MaterialX and EXR handoff checklist for shot 140.",
  },
];

const FOLLOWUP_SUGGESTIONS: readonly AgentPromptSuggestion[] = [
  {
    id: "fu-exr",
    label: "Export AOV contact sheet",
    prompt: "Export an ACEScg AOV contact sheet for frames 112, 128, and 144.",
  },
  {
    id: "fu-rim",
    label: "Cool rim light +300K",
    prompt: "Shift rimLight_02 color temperature by +300K and re-check silhouette separation.",
  },
  {
    id: "fu-checkpoint",
    label: "Save publish checkpoint",
    prompt: "Record a named USD checkpoint before publishing lighting_rig_v07.",
  },
];

const INITIAL_SCENE_TREE: readonly AgentSceneNode[] = [
  {
    id: "node-root",
    name: "shot_140_root",
    kind: "group",
    visible: true,
    children: [
      {
        id: "node-cams",
        name: "cameras",
        kind: "group",
        visible: true,
        children: [
          { id: "node-hero-cam", name: "hero_cam_01", kind: "camera", visible: true },
          { id: "node-wide-cam", name: "review_cam_wide", kind: "camera", visible: false },
        ],
      },
      {
        id: "node-lights",
        name: "lighting_rig_v07",
        kind: "group",
        visible: true,
        children: [
          { id: "node-key", name: "keyLight_01", kind: "areaLight", visible: true },
          { id: "node-fill", name: "fillLight_01", kind: "areaLight", visible: true },
          { id: "node-rim", name: "rimLight_02", kind: "areaLight", visible: true },
          { id: "node-hdri", name: "studio_hdri_dome", kind: "domeLight", visible: true },
        ],
      },
      {
        id: "node-assets",
        name: "assets",
        kind: "group",
        visible: true,
        children: [
          { id: "node-mech", name: "hero_mech_geo", kind: "mesh", visible: true },
          { id: "node-rig", name: "hero_rig_grp", kind: "rig", visible: true, locked: true },
          { id: "node-ground", name: "ground_catcher", kind: "mesh", visible: true },
        ],
      },
    ],
  },
];

const INITIAL_CONTEXT_USAGE: AgentContextUsage = {
  usedTokens: 118_400,
  maxTokens: 200_000,
  inputTokens: 96_200,
  outputTokens: 22_200,
  cachedTokens: 64_800,
  reasoningTokens: 6_400,
  sessionTotalTokens: 162_000,
  estimatedCostUsd: 0.14,
  rateLimitPercent: 28,
  rateLimitLabel: "5h workspace window",
};

const COMPACTED_CONTEXT_USAGE: AgentContextUsage = {
  usedTokens: 34_200,
  maxTokens: 200_000,
  inputTokens: 26_100,
  outputTokens: 8_100,
  cachedTokens: 19_400,
  reasoningTokens: 1_200,
  sessionTotalTokens: 162_000,
  estimatedCostUsd: 0.04,
  rateLimitPercent: 28,
  rateLimitLabel: "5h workspace window",
};

function createInitialApproval(): AgentApproval {
  return {
    id: "maya-camera-layout-001",
    title: "Apply camera layout changes to shot_140.ma?",
    description:
      "Updates hero_cam_01 focal length (35mm → 50mm), locks keyframes 101–156, and saves non-destructive version v07.",
    status: "pending",
    commandPreview: "maya-batch --scene shot_140.ma --apply-camera cam_v07",
    expiresAt: new Date(Date.now() + 180_000).toISOString(),
    options: [
      {
        id: "allow_once",
        label: "Allow once",
        tone: "primary",
        description: "Run this Maya batch command once for shot_140.ma",
      },
      {
        id: "allow_session",
        label: "Allow for session",
        tone: "default",
        description: "Auto-approve non-destructive camera updates in this session",
      },
      {
        id: "reject",
        label: "Reject",
        tone: "danger",
        description: "Cancel without modifying shot_140.ma",
      },
    ],
  };
}

function updateSceneNodeVisibility(
  nodes: readonly AgentSceneNode[],
  nodeId: string,
  visible: boolean,
): AgentSceneNode[] {
  return nodes.map((node) => {
    if (node.id === nodeId) {
      return { ...node, visible };
    }
    if (node.children?.length) {
      return { ...node, children: updateSceneNodeVisibility(node.children, nodeId, visible) };
    }
    return node;
  });
}

function findSceneNode(nodes: readonly AgentSceneNode[], nodeId: string): AgentSceneNode | undefined {
  for (const node of nodes) {
    if (node.id === nodeId) return node;
    if (node.children?.length) {
      const found = findSceneNode(node.children, nodeId);
      if (found) return found;
    }
  }
  return undefined;
}

const formatClock = (date: Date) =>
  date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/* -------------------------------------------------------------------------- */
/* Flagship Surface Switcher & Multi-Surface Fixtures                         */
/* -------------------------------------------------------------------------- */

type StudioSurfaceId = "workbench" | "canvas" | "media" | "data" | "marketplace" | "hud" | "viewport";

const STUDIO_SURFACES: readonly { id: StudioSurfaceId; label: string; shortLabel: string }[] = [
  { id: "workbench", label: "Workbench", shortLabel: "Workbench" },
  { id: "canvas", label: "Smart Canvas", shortLabel: "Canvas" },
  { id: "media", label: "DCC Media", shortLabel: "Media" },
  { id: "data", label: "Data & Magpie", shortLabel: "Data" },
  { id: "marketplace", label: "Marketplace & Auth", shortLabel: "Market" },
  { id: "hud", label: "HUD & Timeline", shortLabel: "HUD" },
  { id: "viewport", label: "Viewport & Icons", shortLabel: "Viewport" },
];

/* Surface 2: Smart Canvas */
const INITIAL_CANVAS_NODES: readonly AgentCanvasNode[] = [
  {
    id: "maya-shot-140",
    title: "Maya Shot 140",
    subtitle: "shot_140.ma · 24 fps",
    kind: "dcc",
    x: 40,
    y: 56,
    status: "completed",
    badge: "USD",
    outputs: [
      { id: "scene", label: "scene", dataType: "scene" },
      { id: "camera", label: "camera", dataType: "scene" },
    ],
  },
  {
    id: "pbr-texture-set",
    title: "PBR Texture Set",
    subtitle: "hero_coat UDIM 1001–1004",
    kind: "media",
    x: 40,
    y: 236,
    status: "completed",
    badge: "2K EXR",
    outputs: [{ id: "texture", label: "texture", dataType: "texture" }],
  },
  {
    id: "lookdev-rig-agent",
    title: "Lookdev Rig Agent",
    subtitle: "Area key + 6100K rim",
    kind: "agent",
    x: 332,
    y: 124,
    status: "completed",
    badge: "Gemini 4",
    inputs: [
      { id: "scene", label: "scene", dataType: "scene" },
      { id: "texture", label: "texture", dataType: "texture" },
    ],
    outputs: [{ id: "lightRig", label: "lightRig", dataType: "scene" }],
  },
  {
    id: "render-gate",
    title: "Render Gate",
    subtitle: "Arnold 7.3 · F112–F144",
    kind: "tool",
    x: 628,
    y: 124,
    status: "completed",
    badge: "45s max",
    inputs: [{ id: "lightRig", label: "lightRig", dataType: "scene" }],
    outputs: [{ id: "metrics", label: "metrics", dataType: "json" }],
  },
  {
    id: "magpie-telemetry",
    title: "Magpie Telemetry",
    subtitle: "shot_timings · ACEScg",
    kind: "data",
    x: 924,
    y: 124,
    status: "completed",
    badge: "Live DB",
    inputs: [{ id: "metrics", label: "metrics", dataType: "json" }],
  },
];

const INITIAL_CANVAS_EDGES: readonly AgentCanvasEdge[] = [
  {
    id: "e-maya-lookdev",
    fromNodeId: "maya-shot-140",
    fromPortId: "scene",
    toNodeId: "lookdev-rig-agent",
    toPortId: "scene",
    label: "USD scene",
    active: true,
  },
  {
    id: "e-pbr-lookdev",
    fromNodeId: "pbr-texture-set",
    fromPortId: "texture",
    toNodeId: "lookdev-rig-agent",
    toPortId: "texture",
    label: "MaterialX",
    active: true,
  },
  {
    id: "e-lookdev-gate",
    fromNodeId: "lookdev-rig-agent",
    fromPortId: "lightRig",
    toNodeId: "render-gate",
    toPortId: "lightRig",
    label: "lighting_rig_v07",
    active: true,
  },
  {
    id: "e-gate-magpie",
    fromNodeId: "render-gate",
    fromPortId: "metrics",
    toNodeId: "magpie-telemetry",
    toPortId: "metrics",
    label: "38.0s avg",
    active: true,
  },
];

const EXTRA_CANVAS_TEMPLATES: readonly {
  title: string;
  subtitle: string;
  kind: AgentCanvasNode["kind"];
  badge: string;
}[] = [
  { title: "OptiX Denoiser", subtitle: "Temporal AOV pass", kind: "tool", badge: "GPU" },
  { title: "USD Diff Guard", subtitle: "Non-destructive check", kind: "agent", badge: "Policy" },
  { title: "EXR Contact Sheet", subtitle: "16-bit ACEScg export", kind: "media", badge: "EXR" },
];

/* Surface 3: DCC Media procedural SVG textures & frame render */
const PBR_BASE_COLOR_URI = svgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bcGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#3a4559"/>
      <stop offset="52%" stop-color="#252d3c"/>
      <stop offset="100%" stop-color="#191f2a"/>
    </linearGradient>
    <pattern id="bcWeave" width="32" height="32" patternUnits="userSpaceOnUse">
      <rect width="32" height="32" fill="none" stroke="#8fb3e8" stroke-opacity="0.14" stroke-width="1"/>
      <path d="M0 16h32M16 0v32" stroke="#d89b56" stroke-opacity="0.12" stroke-width="1"/>
      <circle cx="16" cy="16" r="2.5" fill="#93c5fd" fill-opacity="0.22"/>
    </pattern>
  </defs>
  <rect width="512" height="512" fill="url(#bcGrad)"/>
  <rect width="512" height="512" fill="url(#bcWeave)"/>
  <rect x="44" y="44" width="424" height="424" rx="28" fill="none" stroke="#d89b56" stroke-opacity="0.45" stroke-width="6"/>
  <rect x="116" y="116" width="280" height="280" rx="18" fill="#d89b56" fill-opacity="0.14" stroke="#f59e0b" stroke-opacity="0.35" stroke-width="2"/>
  <circle cx="256" cy="256" r="78" fill="#60a5fa" fill-opacity="0.18" stroke="#93c5fd" stroke-opacity="0.55" stroke-width="3"/>
</svg>
`);

const PBR_NORMAL_URI = svgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="nmBevel" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#9e9eff"/>
      <stop offset="50%" stop-color="#8080ff"/>
      <stop offset="100%" stop-color="#6262eb"/>
    </linearGradient>
    <pattern id="nmGrid" width="64" height="64" patternUnits="userSpaceOnUse">
      <rect width="64" height="64" fill="#8080ff"/>
      <path d="M2 2h60v60H2z" fill="none" stroke="#a6a6ff" stroke-width="2"/>
      <path d="M2 62h60V2" fill="none" stroke="#5c5ce6" stroke-width="2"/>
      <circle cx="32" cy="32" r="10" fill="url(#nmBevel)" stroke="#b380ff" stroke-width="2"/>
    </pattern>
  </defs>
  <rect width="512" height="512" fill="url(#nmGrid)"/>
  <circle cx="256" cy="256" r="110" fill="none" stroke="#ff80c0" stroke-width="6" stroke-opacity="0.65"/>
  <circle cx="256" cy="256" r="98" fill="none" stroke="#40c0ff" stroke-width="4" stroke-opacity="0.7"/>
</svg>
`);

const PBR_ROUGHNESS_URI = svgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <radialGradient id="rgCore" cx="50%" cy="50%" r="55%">
      <stop offset="0%" stop-color="#383838"/>
      <stop offset="55%" stop-color="#686868"/>
      <stop offset="100%" stop-color="#a8a8a8"/>
    </radialGradient>
    <pattern id="rgMicro" width="24" height="24" patternUnits="userSpaceOnUse">
      <rect width="12" height="12" fill="#ffffff" fill-opacity="0.06"/>
      <rect x="12" y="12" width="12" height="12" fill="#000000" fill-opacity="0.1"/>
    </pattern>
  </defs>
  <rect width="512" height="512" fill="url(#rgCore)"/>
  <rect width="512" height="512" fill="url(#rgMicro)"/>
  <rect x="64" y="64" width="384" height="384" rx="22" fill="none" stroke="#e4e4e7" stroke-opacity="0.4" stroke-width="8"/>
  <circle cx="256" cy="256" r="88" fill="#222222" stroke="#9ca3af" stroke-width="4"/>
</svg>
`);

const PBR_METALLIC_URI = svgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#141416"/>
  <rect x="36" y="36" width="440" height="440" rx="24" fill="#d4d4d8"/>
  <rect x="92" y="92" width="328" height="328" rx="16" fill="#27272a"/>
  <circle cx="256" cy="256" r="96" fill="#f4f4f5"/>
  <circle cx="256" cy="256" r="46" fill="#18181b"/>
  <path d="M36 256h56M420 256h56M256 36v56M256 420v56" stroke="#ffffff" stroke-width="10"/>
</svg>
`);

const MEDIA_TEXTURE_MAPS: readonly AgentTextureMap[] = [
  {
    id: "tex-basecolor",
    slot: "baseColor",
    label: "hero_coat_albedo.exr",
    src: PBR_BASE_COLOR_URI,
    width: 2048,
    height: 2048,
    colorSpace: "ACEScg",
    bitDepth: "16-bit half",
    texelDensity: "21.4 px/cm",
  },
  {
    id: "tex-normal",
    slot: "normal",
    label: "hero_coat_nrm_tangent.exr",
    src: PBR_NORMAL_URI,
    width: 2048,
    height: 2048,
    colorSpace: "Raw",
    bitDepth: "32-bit float",
    texelDensity: "21.4 px/cm",
  },
  {
    id: "tex-roughness",
    slot: "roughness",
    label: "hero_coat_rough.exr",
    src: PBR_ROUGHNESS_URI,
    width: 2048,
    height: 2048,
    colorSpace: "Raw",
    bitDepth: "16-bit half",
    texelDensity: "21.4 px/cm",
  },
  {
    id: "tex-metallic",
    slot: "metallic",
    label: "hero_coat_metal.exr",
    src: PBR_METALLIC_URI,
    width: 2048,
    height: 2048,
    colorSpace: "Raw",
    bitDepth: "8-bit mask",
    texelDensity: "21.4 px/cm",
  },
];

const MEDIA_RENDER_FRAME_URI = svgDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <defs>
    <radialGradient id="edBg" cx="32%" cy="28%" r="76%">
      <stop offset="0%" stop-color="#35281c"/>
      <stop offset="50%" stop-color="#171a22"/>
      <stop offset="100%" stop-color="#0b0d12"/>
    </radialGradient>
    <radialGradient id="edPod" cx="36%" cy="30%" r="65%">
      <stop offset="0%" stop-color="#fff3dd"/>
      <stop offset="28%" stop-color="#d89b56"/>
      <stop offset="65%" stop-color="#404c62"/>
      <stop offset="100%" stop-color="#1b2638"/>
    </radialGradient>
  </defs>
  <rect width="960" height="540" fill="url(#edBg)"/>
  <g stroke="#ffffff" stroke-opacity="0.06" stroke-width="1">
    <line x1="0" y1="400" x2="960" y2="400"/>
    <line x1="0" y1="448" x2="960" y2="448"/>
    <line x1="220" y1="400" x2="110" y2="540"/>
    <line x1="480" y1="400" x2="480" y2="540"/>
    <line x1="740" y1="400" x2="850" y2="540"/>
  </g>
  <ellipse cx="496" cy="422" rx="188" ry="26" fill="#030406" fill-opacity="0.66"/>
  <rect x="336" y="368" width="288" height="44" rx="10" fill="#252b37" stroke="#93c5fd" stroke-opacity="0.22"/>
  <circle cx="480" cy="242" r="118" fill="url(#edPod)"/>
  <path d="M565 157 A118 118 0 0 1 566 326" fill="none" stroke="#93c5fd" stroke-width="4" stroke-opacity="0.78"/>
  <rect x="24" y="20" width="276" height="28" rx="6" fill="#090a0d" fill-opacity="0.76" stroke="#ffffff" stroke-opacity="0.14"/>
  <text x="36" y="39" fill="#f3f0e8" font-family="ui-monospace,Consolas,monospace" font-size="12">shot_140_frame_128_beauty.svg</text>
  <text x="724" y="518" fill="#94a3b8" font-family="ui-monospace,Consolas,monospace" font-size="11">42.0s · ACEScg · 1920×1080</text>
</svg>
`);

const INITIAL_IMAGE_STROKES: readonly AgentImageStroke[] = [
  {
    id: "stroke-init-arrow",
    tool: "arrow",
    color: "#f59e0b",
    size: 4,
    points: [
      { x: 452, y: 86 },
      { x: 386, y: 122 },
    ],
  },
];

/* Surface 4: Data & Magpie */
const MAGPIE_PEERS: readonly AgentPresencePeer[] = [
  { id: "peer-you", name: "Alex Chen", color: "#3b82f6", status: "Editing lighting_rig_v07", isMe: true },
  { id: "peer-lookdev", name: "Lookdev Agent", color: "#f97316", status: "Streaming AOV budget" },
  { id: "peer-maya", name: "Maya Bridge", color: "#16b9e6", status: "Connected · 24 fps" },
  { id: "peer-gate", name: "Render Gate", color: "#10b981", status: "Watching 45s ceiling" },
];

const MAGPIE_METRICS: readonly AgentMetricItem[] = [
  {
    id: "avg-frame",
    label: "Avg Frame Time",
    value: "38.0s",
    delta: "-13.2%",
    deltaTone: "positive",
    subtitle: "45s per-frame ceiling",
    sparkline: [46.2, 44.8, 42.1, 41.0, 39.5, 38.6, 38.0],
  },
  {
    id: "cache-hit",
    label: "Cache Hit Rate",
    value: "94.2%",
    delta: "+4.8%",
    deltaTone: "positive",
    subtitle: "USD & MaterialX UDIM cache",
    sparkline: [84, 87, 89, 91, 92.5, 93.4, 94.2],
  },
  {
    id: "active-subagents",
    label: "Active Subagents",
    value: 3,
    delta: "Live",
    deltaTone: "neutral",
    subtitle: "Lookdev · Rig · Validator",
    sparkline: [1, 2, 2, 3, 3, 2, 3],
  },
  {
    id: "token-budget",
    label: "Token Budget",
    value: "34k / 200k",
    delta: "17%",
    deltaTone: "positive",
    subtitle: "Compacted · $0.04 est.",
    sparkline: [118, 124, 130, 142, 118, 36, 34],
  },
];

const RENDER_PASS_LATENCY: readonly AgentChartDatum[] = [
  { id: "f104", label: "F104", value: 33.4, meta: "Clear key/fill" },
  { id: "f112", label: "F112", value: 34.0, meta: "Hero entry" },
  { id: "f120", label: "F120", value: 39.2, meta: "Specular ramp" },
  { id: "f128", label: "F128", value: 42.0, meta: "Peak reflection" },
  { id: "f136", label: "F136", value: 38.5, meta: "Rim separation" },
  { id: "f144", label: "F144", value: 38.0, meta: "Settled tail" },
];

interface TelemetryRow {
  id: string;
  frame: number;
  pass: string;
  durationSec: number;
  shadowRaysM: number;
  status: "pass" | "near" | "warn";
}

const TELEMETRY_PASSES = ["beauty", "specular_direct", "coat_indirect", "crypto_object"] as const;

const SHOT_TELEMETRY_ROWS: readonly TelemetryRow[] = Array.from({ length: 200 }, (_, i) => {
  const frame = 101 + (i % 56);
  const pass = TELEMETRY_PASSES[i % TELEMETRY_PASSES.length];
  const base = 31.2 + ((i * 7) % 145) / 10;
  const durationSec = Number(base.toFixed(1));
  const shadowRaysM = Number((14.4 + ((i * 11) % 160) / 10).toFixed(1));
  const status: TelemetryRow["status"] =
    durationSec > 44.5 ? "warn" : durationSec > 41.0 ? "near" : "pass";
  return {
    id: `row-${i + 1}`,
    frame,
    pass,
    durationSec,
    shadowRaysM,
    status,
  };
});

interface TraceEventItem {
  id: string;
  seq: number;
  timestamp: string;
  agent: string;
  action: string;
  durationMs: number;
}

const TRACE_AGENTS = ["Lookdev Rig", "Maya Bridge", "USD Validator", "Magpie Sync"] as const;
const TRACE_ACTIONS = [
  "Evaluated keyLight_01 area spread",
  "Synced MaterialX UDIM tile 1004",
  "Verified Cryptomatte AOV manifest",
  "Committed checkpoint snapshot",
] as const;

const VIRTUAL_TRACE_EVENTS: readonly TraceEventItem[] = Array.from({ length: 2000 }, (_, i) => {
  const sec = i % 60;
  const min = Math.floor(i / 60) % 60;
  const hh = 10 + Math.floor(i / 3600);
  return {
    id: `evt-${i + 1}`,
    seq: i + 1,
    timestamp: `${String(hh).padStart(2, "0")}:${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`,
    agent: TRACE_AGENTS[i % TRACE_AGENTS.length],
    action: TRACE_ACTIONS[(i * 3) % TRACE_ACTIONS.length],
    durationMs: 12 + ((i * 17) % 140),
  };
});

function buildMagpieCollections(stamp: string): readonly AgentDataCollection[] {
  return [
    {
      name: "shot_timings",
      count: 3,
      documents: [
        {
          id: "sh140_v07_summary",
          updatedAt: stamp,
          data: {
            scene: "shots/sq02/sh140/shot_140.ma",
            budgetSec: 45.0,
            avgSec: 38.0,
            peakFrame: 128,
            peakSec: 42.0,
            withinBudget: true,
          },
        },
        {
          id: "sh140_aov_breakdown",
          updatedAt: stamp,
          data: {
            beautyMs: 18400,
            specularDirectMs: 11200,
            cryptoObjectMs: 2100,
            optixDenoiseMs: 1850,
          },
        },
      ],
    },
    {
      name: "agent_checkpoints",
      count: 2,
      documents: [
        {
          id: "cp_light_rig_v07",
          updatedAt: stamp,
          data: {
            label: "Before light rig tweak",
            files: ["lighting_rig_v07.usda", "hero_coat.mtlx", "camera_lock.json"],
            keyExposureEv: 0.35,
            rimTempK: 6100,
          },
        },
        {
          id: "cp_udim_cache_1004",
          updatedAt: stamp,
          data: {
            tile: 1004,
            resolution: "2048x2048",
            cacheHit: true,
            recoveryMs: 4200,
          },
        },
      ],
    },
  ];
}

/* Surface 5: Marketplace & Auth */
const INITIAL_MARKETPLACE_ITEMS: readonly AgentMarketplaceItem[] = [
  {
    id: "maya-usd-lookdev",
    name: "Maya USD Lookdev",
    summary: "Non-destructive lighting rig composer, Arnold budget guard, and USD layer diff.",
    description:
      "Connects AuroraView directly to Maya 2025.3 via Streamable HTTP MCP. Supports live Channel Box scrubbing, area light spread tuning, and reversible checkpoints.",
    kind: "plugin",
    category: "Lookdev",
    version: "2.4.1",
    publisher: "AuroraView DCC",
    downloads: 18400,
    monogram: "MY",
    state: "installed",
    runtimeStatus: "live",
    bundledSkills: ["dcc-lookdev", "usd-diff"],
    mcpServers: ["maya-usd-mcp"],
    tryPrompts: [
      "Audit shot 140 frame timings against the 45-second render budget.",
      "Compare lighting_rig_v06.usda and lighting_rig_v07.usda overrides.",
    ],
    tags: ["Maya", "USD", "Arnold", "ACEScg"],
    verified: true,
  },
  {
    id: "blender-geometry-copilot",
    name: "Blender Geometry Copilot",
    summary: "Topology audit, bevel normal inspection, and UDIM texel density verification.",
    description:
      "Inspects Blender mesh modifiers, sharp edges, and UV islands before lookdev handoff.",
    kind: "agent",
    category: "Modeling",
    version: "1.9.0",
    publisher: "Studio Pipeline",
    downloads: 9620,
    monogram: "BL",
    state: "available",
    bundledSkills: ["dcc-model-quality"],
    tryPrompts: [
      "Inspect hero_mech_geo bevel normals and UDIM seam density.",
    ],
    tags: ["Blender", "Topology", "UV"],
    verified: true,
  },
  {
    id: "stagecut-video-producer",
    name: "StageCut Video Producer",
    summary: "Record 30fps studio-framed demos with timed spotlights and keycap overlays.",
    description:
      "Renders declarative StageCut screenplays into shareable MP4 showcases and VP9 PR evidence.",
    kind: "skill",
    category: "Video",
    version: "3.1.0",
    publisher: "StageCut",
    downloads: 12100,
    monogram: "SC",
    state: "update_available",
    runtimeStatus: "idle",
    bundledSkills: ["stagecut", "dcc-demo-video"],
    mcpServers: ["stagecut-local"],
    tryPrompts: [
      "Record a 30fps StageCut showcase of the Shot 140 viewport A/B compare.",
    ],
    tags: ["MP4", "WebM", "Showcase"],
    verified: true,
  },
  {
    id: "figma-design-connect",
    name: "Figma Design Connect",
    summary: "Inspect component specs, extract CSS tokens, and sync visual QA diffs.",
    kind: "mcp",
    category: "Design",
    version: "1.3.4",
    publisher: "Figma Partners",
    downloads: 24500,
    monogram: "FG",
    state: "available",
    mcpServers: ["figma-connect"],
    tryPrompts: [
      "Extract spacing and surface tokens from the Studio Design System frame.",
    ],
    tags: ["Tokens", "Design", "QA"],
    verified: true,
  },
  {
    id: "renderfarm-telemetry",
    name: "RenderFarm Telemetry",
    summary: "Query frame queues, inspect Arnold per-frame logs, and resubmit failed tiles.",
    kind: "mcp",
    category: "Pipeline",
    version: "2.0.8",
    publisher: "RenderFarm CLI",
    downloads: 6410,
    monogram: "RF",
    state: "installed",
    runtimeStatus: "live",
    bundledSkills: ["rft-maya"],
    tryPrompts: [
      "Check RenderFarm queue status for sq02/sh140 frames 101-156.",
    ],
    tags: ["RenderFarm", "Logs", "Queue"],
  },
  {
    id: "magpie-live-sync",
    name: "Magpie Live Sync",
    summary: "Stream structured shot telemetry and checkpoint snapshots into Magpie DB.",
    kind: "plugin",
    category: "Data",
    version: "1.1.2",
    publisher: "Magpie Artifacts",
    downloads: 4180,
    monogram: "MG",
    state: "disabled",
    bundledSkills: ["magpie-db"],
    tryPrompts: [
      "Inspect the shot_timings collection in Magpie DB.",
    ],
    tags: ["Magpie", "DB", "JSON"],
  },
];

const AUTH_ACCOUNTS: readonly AgentAccountProfile[] = [
  {
    id: "acc-lead",
    label: "Studio Lead",
    email: "alex.chen@auroraview.studio",
    badge: "Admin",
  },
  {
    id: "acc-bot",
    label: "Render Bot",
    email: "ci-runner@auroraview.studio",
    badge: "Service",
  },
];

const INITIAL_PERMISSIONS: readonly AgentPermissionEntry[] = [
  {
    id: "perm-scene-write",
    capability: "dcc.scene.write",
    label: "Modify DCC Scene Graph",
    description: "Create checkpoints and apply lighting/camera overrides in Maya.",
    scope: "shot_140.ma",
    level: "prompt",
  },
  {
    id: "perm-browser-quote",
    capability: "browser.dom.quote",
    label: "Quote Browser Tabs",
    description: "Capture selected document snippets into the agent composer.",
    scope: "studio.local",
    level: "granted",
  },
  {
    id: "perm-files-read",
    capability: "files.project.read",
    label: "Read Project Workspace",
    description: "Read USD layers, MaterialX graphs, and EXR metadata.",
    scope: "shots/sq02/*",
    level: "granted",
    locked: true,
  },
  {
    id: "perm-renderfarm",
    capability: "mcp.renderfarm.submit",
    label: "Submit RenderFarm Jobs",
    description: "Dispatch batch frames to cloud render nodes.",
    scope: "arnold-7.3",
    level: "denied",
  },
];

const INITIAL_MCP_SERVERS: readonly AgentMcpServerItem[] = [
  {
    id: "maya-usd-mcp",
    name: "maya-usd-mcp",
    transport: "http",
    endpoint: "http://127.0.0.1:8787/mcp",
    status: "connected",
    enabled: true,
    boundAgents: ["Lookdev Specialist", "Scene Validator"],
    tools: [
      { name: "dcc.maya.read_render_timings", description: "Read per-frame Arnold render duration & ray counts" },
      { name: "dcc.maya.apply_light_rig", description: "Apply non-destructive USD rect/rim light overrides" },
      { name: "dcc.maya.capture_viewport", description: "Grab ACEScg AOV snapshot from active camera" },
    ],
  },
  {
    id: "github-pr-mcp",
    name: "github-pr-mcp",
    transport: "sse",
    endpoint: "https://api.github.com/mcp",
    status: "needs_login",
    enabled: true,
    boundAgents: ["Code Reviewer"],
    tools: [
      { name: "gh.pr.comment_evidence", description: "Post StageCut demo link & telemetry summary" },
    ],
  },
  {
    id: "stagecut-local",
    name: "stagecut-local",
    transport: "stdio",
    endpoint: "stagecut mcp --stdio",
    status: "connected",
    enabled: true,
    boundAgents: ["StageCut Producer"],
    tools: [
      { name: "stagecut.render_screenplay", description: "Render 30fps studio-framed MP4/WebM demo" },
      { name: "stagecut.capture_frame", description: "Extract review PNG frame for visual check" },
    ],
  },
];

/* MCP App fixture */
const resourceUri = "ui://studio/render-timings";
const sandboxUrl = new URL("./sandbox.html", window.location.href);
const mcpToolResult: AgentMcpAppProps["toolResult"] = {
  content: [],
  structuredContent: {
    frames: [
      { frame: 112, seconds: 34 },
      { frame: 128, seconds: 42 },
      { frame: 144, seconds: 38 },
    ],
  },
};
const readTimings: AgentMcpAppProps["readResource"] = async ({ uri }) => ({
  contents: [{ uri, mimeType: "text/html;profile=mcp-app", text: timingView }],
});
const timingDetails: NonNullable<AgentMcpAppProps["callTool"]> = async ({ name }) => {
  if (name !== "timing_details") {
    return { isError: true, content: [{ type: "text", text: "Unknown tool" }] };
  }
  return { content: [{ type: "text", text: "3 samples · 38.0 s average · 45.0 s budget" }] };
};

/* -------------------------------------------------------------------------- */
/* Small crisp inline icons                                                   */
/* -------------------------------------------------------------------------- */

function SlidersIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />
      <circle cx="5.5" cy="4" r="1.5" fill="currentColor" />
      <circle cx="10.5" cy="8" r="1.5" fill="currentColor" />
      <circle cx="7" cy="12" r="1.5" fill="currentColor" />
    </svg>
  );
}

function SunMoonIcon({ theme }: { theme: "dark" | "light" }) {
  return theme === "dark" ? (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1" />
    </svg>
  ) : (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13 9.7A5.5 5.5 0 0 1 6.3 3a5.5 5.5 0 1 0 6.7 6.7Z" />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Studio Workbench                                                      */
/* -------------------------------------------------------------------------- */

function Studio() {
  /* Theme, appearance drawer, layout dock & overlay occlusion */
  const [uiConfig, setUiConfig] = useState<AgentUiConfig>(DEFAULT_STUDIO_CONFIG);
  const [dock, setDock] = useState<boolean>(() => new URLSearchParams(location.search).has("dock"));
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [occluded, setOccluded] = useState(false);

  /* Workspace & preview navigation */
  const [panel, setPanel] = useState<AgentWorkspacePanel>("conversation");
  const [previewTab, setPreviewTab] = useState<string>("artifact");
  const [browserRequest, setBrowserRequest] = useState<{ id: string; url: string }>();

  /* Sessions, threads & context menu / rename dialog */
  const [sessions, setSessions] = useState<StudioSession[]>(INITIAL_SESSIONS);
  const [sessionId, selectSession] = useState<string>("streaming");
  const [threads, setThreads] = useState<Record<string, AgentMessage[]>>(INITIAL_MESSAGES);
  const [pending, setPending] = useState<AgentPendingTurn>();
  const [feedbackByMessageId, setFeedbackByMessageId] = useState<Record<string, AgentMessageFeedback | undefined>>({});
  const [contextMenu, setContextMenu] = useState<{ open: boolean; x: number; y: number; sessionId: string }>({
    open: false,
    x: 0,
    y: 0,
    sessionId: "streaming",
  });
  const [renameTargetId, setRenameTargetId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  /* Composer state */
  const [projectName, setProjectName] = useState<string | undefined>("sq02 / sh140");
  const [execMode, setExecMode] = useState<string>("plan");
  const [modelId, setModelId] = useState<string>("gemini-4-neon");
  const [effort, setEffort] = useState<AgentEffortLevel>("high");
  const [voiceState, setVoiceState] = useState<AgentVoiceState>("idle");
  const [targetId, setTargetId] = useState<string | undefined>("maya:keyLight_01");
  const [selectedSkills, setSelectedSkills] = useState<string[]>(["dcc-lookdev"]);
  const [composerDraft, setComposerDraft] = useState<AgentComposerDraft | undefined>();
  const [composerChips, setComposerChips] = useState<AgentComposerChip[]>([
    { id: "chip-keylight", kind: "scene", label: "keyLight_01", badge: "Light", online: true },
    { id: "chip-scene", kind: "file", label: "shot_140.ma", detail: "Maya 2025" },
  ]);
  const [queuedPrompts, setQueuedPrompts] = useState<AgentQueuedPrompt[]>([
    {
      id: "q-turntable",
      text: "Export turntable EXR contact sheet after light rig approval",
      badge: "Next",
    },
  ]);

  /* Context window meter */
  const [contextUsage, setContextUsage] = useState<AgentContextUsage>(INITIAL_CONTEXT_USAGE);
  const [autoCompact, setAutoCompact] = useState(true);
  const [compacting, setCompacting] = useState(false);

  /* Streaming session interactive cards */
  const [planSteps, setPlanSteps] = useState<readonly AgentPlanStep[]>(INITIAL_PLAN_STEPS);
  const [streamStatus, setStreamStatus] = useState<AgentStreamingStatus>("done");
  const [streamText, setStreamText] = useState<string>(STREAM_FULL_TEXT);
  const [streamProgress, setStreamProgress] = useState<number>(100);
  const [streamElapsedMs, setStreamElapsedMs] = useState<number>(2410);
  const [subagents, setSubagents] = useState<readonly AgentSubagentItem[]>(INITIAL_SUBAGENTS);
  const [inspectedNote, setInspectedNote] = useState<string | undefined>();
  const [checkpointRestoring, setCheckpointRestoring] = useState(false);
  const [checkpointSummary, setCheckpointSummary] = useState<string>(
    "Snapshot captures lighting_rig_v07.usda, hero_coat.mtlx, and camera lock.",
  );

  /* Handoff session interactive cards + shared DCC scene params */
  const [exposure, setExposure] = useState<number>(0.35);
  const [roughness, setRoughness] = useState<number>(24);
  const [samples, setSamples] = useState<number>(64);
  const [denoise, setDenoise] = useState<boolean>(true);
  const [paramSubmitting, setParamSubmitting] = useState(false);
  const [selectedDelivery, setSelectedDelivery] = useState<string>("exr-16");
  const [patchStatus, setPatchStatus] = useState<AgentDocumentPatchStatus>("pending");
  const [recoveryRetrying, setRecoveryRetrying] = useState(false);
  const [recoveryResolved, setRecoveryResolved] = useState(false);

  /* Approval session synchronized state */
  const [approval, setApproval] = useState<AgentApproval>(() => createInitialApproval());
  const [approvalSubmitting, setApprovalSubmitting] = useState(false);
  const [approvalError, setApprovalError] = useState<string>();
  const [approvalOptionLabel, setApprovalOptionLabel] = useState<string | undefined>();

  /* Preview pane state (Artifact, DCC Scene, Viewport Lightbox) */
  const [artifactVersion, setArtifactVersion] = useState<string>("v2");
  const [artifactReviewStatus, setArtifactReviewStatus] = useState<AgentArtifactReviewStatus>("open");
  const [sceneNodes, setSceneNodes] = useState<readonly AgentSceneNode[]>(INITIAL_SCENE_TREE);
  const [selectedSceneNodeId, setSelectedSceneNodeId] = useState<string>("node-key");
  const [keyLightPos, setKeyLightPos] = useState<number[]>([3.85, 5.1, 2.4]);
  const [keyIntensity, setKeyIntensity] = useState<number>(125);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  /* Top-level flagship surface & toast */
  const [surface, setSurface] = useState<StudioSurfaceId>(() => {
    const requested = new URLSearchParams(location.search).get("surface");
    return STUDIO_SURFACES.some((item) => item.id === requested) ? (requested as StudioSurfaceId) : "workbench";
  });
  const [studioToast, setStudioToast] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  /* Surface 2: Smart Canvas state */
  const [canvasNodes, setCanvasNodes] = useState<readonly AgentCanvasNode[]>(INITIAL_CANVAS_NODES);
  const [canvasEdges, setCanvasEdges] = useState<readonly AgentCanvasEdge[]>(INITIAL_CANVAS_EDGES);
  const [selectedCanvasNodeId, setSelectedCanvasNodeId] = useState<string | null>("lookdev-rig-agent");
  const [canvasRunning, setCanvasRunning] = useState(false);
  const extraNodeCounter = useRef(0);

  /* Surface 3: DCC Media state */
  const [modelClip, setModelClip] = useState<string>("Turntable");
  const [modelFrame, setModelFrame] = useState<number>(24);
  const [modelPlaying, setModelPlaying] = useState<boolean>(false);
  const [modelSpeed, setModelSpeed] = useState<0.5 | 1 | 2>(1);
  const [activeTextureMapId, setActiveTextureMapId] = useState<string>("tex-basecolor");
  const [imageStrokes, setImageStrokes] = useState<readonly AgentImageStroke[]>(INITIAL_IMAGE_STROKES);

  /* Surface 4: Data & Magpie state */
  const [magpieStamp, setMagpieStamp] = useState<string>(() => formatClock(new Date()));
  const [selectedTelemetryId, setSelectedTelemetryId] = useState<string | undefined>("row-1");

  /* Surface 5: Marketplace & Auth state */
  const [marketplaceItems, setMarketplaceItems] = useState<readonly AgentMarketplaceItem[]>(INITIAL_MARKETPLACE_ITEMS);
  const [authPhase, setAuthPhase] = useState<AgentAuthPhase>("connected");
  const [activeAccountId, setActiveAccountId] = useState<string>("acc-lead");
  const [permissions, setPermissions] = useState<readonly AgentPermissionEntry[]>(INITIAL_PERMISSIONS);
  const [mcpServers, setMcpServers] = useState<readonly AgentMcpServerItem[]>(INITIAL_MCP_SERVERS);

  /* Refs for cleanup */
  const decisionInFlight = useRef(false);
  const replyTimer = useRef<number | undefined>(undefined);
  const streamInterval = useRef<number | undefined>(undefined);
  const streamTimeout = useRef<number | undefined>(undefined);
  const compactTimer = useRef<number | undefined>(undefined);
  const checkpointTimer = useRef<number | undefined>(undefined);
  const recoveryTimer = useRef<number | undefined>(undefined);
  const paramTimer = useRef<number | undefined>(undefined);
  const toastTimer = useRef<number | undefined>(undefined);
  const canvasTimers = useRef<number[]>([]);
  const auxTimers = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      window.clearTimeout(replyTimer.current);
      window.clearInterval(streamInterval.current);
      window.clearTimeout(streamTimeout.current);
      window.clearTimeout(compactTimer.current);
      window.clearTimeout(checkpointTimer.current);
      window.clearTimeout(recoveryTimer.current);
      window.clearTimeout(paramTimer.current);
      window.clearTimeout(toastTimer.current);
      canvasTimers.current.forEach((id) => window.clearTimeout(id));
      auxTimers.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  useEffect(() => {
    if (surface !== "media" || !modelPlaying) return;
    const intervalMs = Math.max(16, Math.round(1000 / (24 * modelSpeed)));
    const timer = window.setInterval(() => {
      setModelFrame((prev) => (prev + 1) % 121);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [surface, modelPlaying, modelSpeed]);

  /* Derived models & session state */
  const currentSession = sessions.find((s) => s.id === sessionId) ?? sessions[0];
  const activeModel = MODEL_OPTIONS.find((m) => m.id === modelId) ?? MODEL_OPTIONS[0];
  const selectedSceneNode = useMemo(
    () => findSceneNode(sceneNodes, selectedSceneNodeId),
    [sceneNodes, selectedSceneNodeId],
  );

  const presencePhase = resolveAgentPresencePhase({
    streaming: Boolean(pending) || streamStatus === "streaming" || streamStatus === "thinking",
    awaitingInput: sessionId === "approval" && approval.status === "pending",
  });

  const sessionListItems = useMemo<AgentSessionItem[]>(
    () =>
      sessions.map((item) => {
        let status: AgentSessionStatus = "idle";
        if ((pending && item.id === sessionId) || (streamStatus === "streaming" && item.id === "streaming")) {
          status = "running";
        } else if (item.id === "approval" && approval.status === "pending") {
          status = "attention";
        }
        return {
          id: item.id,
          title: item.title,
          subtitle: item.subtitle,
          badge: item.badge,
          pinned: item.pinned,
          group: item.group,
          updatedAt: item.updatedAt,
          status,
        };
      }),
    [sessions, pending, sessionId, streamStatus, approval.status],
  );

  const artifactHtml = useMemo(
    () =>
      buildRenderBudgetArtifactHtml({
        theme: uiConfig.theme,
        version: artifactVersion,
        exposure,
        keyIntensity,
      }),
    [uiConfig.theme, artifactVersion, exposure, keyIntensity],
  );

  const hostTelemetryItems = useMemo<AgentHostContextItem[]>(
    () => [
      { label: "Host Bridge", value: "Maya 2025.3 · Blender 4.3" },
      { label: "Active Scene", value: "shots/sq02/sh140/shot_140.ma", monospace: true },
      { label: "Renderer", value: "Arnold 7.3 · ACEScg" },
      { label: "Active Camera", value: "hero_cam_01 (50mm)", monospace: true },
      { label: "Frame Range", value: "101–156 (24 fps)", monospace: true },
      {
        label: "keyLight_01",
        value: `${exposure >= 0 ? "+" : ""}${exposure.toFixed(2)} EV · [${keyLightPos.map((v) => v.toFixed(1)).join(", ")}]`,
        monospace: true,
      },
    ],
    [exposure, keyLightPos],
  );

  const handoffParamValues = useMemo<Record<string, AgentParameterValue>>(
    () => ({
      exposure,
      roughness,
      samples,
      denoise,
    }),
    [exposure, roughness, samples, denoise],
  );

  /* ------------------------------------------------------------------------ */
  /* Handlers                                                                 */
  /* ------------------------------------------------------------------------ */

  function openPreviewTab(tabId: string) {
    setPreviewTab(tabId);
    if (dock) setPanel("preview");
  }

  function openCameraBrowserDoc() {
    setBrowserRequest({
      id: crypto.randomUUID(),
      url: new URL("./browser-document.html?page=camera", location.href).href,
    });
    openPreviewTab("browser");
  }

  function addSceneChip(node: AgentSceneNode) {
    const chipId = `chip-node-${node.id}`;
    setComposerChips((prev) => {
      if (prev.some((c) => c.id === chipId)) return prev;
      return [
        ...prev,
        {
          id: chipId,
          kind: "scene",
          label: node.name,
          badge: node.kind,
          online: node.visible !== false,
        },
      ];
    });
  }

  function handleQuoteBrowserTab(tab: AgentBrowserTab) {
    const chipId = `chip-quote-${tab.id}`;
    setComposerChips((prev) => [
      ...prev.filter((c) => c.kind !== "quote"),
      {
        id: chipId,
        kind: "quote",
        label: tab.title,
        detail: "Browser quote",
      },
    ]);
  }

  function replayLiveStream() {
    window.clearInterval(streamInterval.current);
    window.clearTimeout(streamTimeout.current);
    setStreamStatus("thinking");
    setStreamText("");
    setStreamProgress(6);
    const started = performance.now();

    streamTimeout.current = window.setTimeout(() => {
      setStreamStatus("streaming");
      let chunkIdx = 0;
      let built = "";
      streamInterval.current = window.setInterval(() => {
        if (chunkIdx >= STREAM_CHUNKS.length) {
          window.clearInterval(streamInterval.current);
          setStreamProgress(100);
          setStreamElapsedMs(Math.round(performance.now() - started));
          setStreamStatus("done");
          return;
        }
        built += STREAM_CHUNKS[chunkIdx];
        chunkIdx += 1;
        setStreamText(built);
        setStreamProgress(Math.min(96, Math.round((chunkIdx / STREAM_CHUNKS.length) * 95)));
      }, 420);
    }, 320);
  }

  function advancePlanStep() {
    setPlanSteps((prev) => {
      const activeIdx = prev.findIndex((s) => s.status === "in_progress");
      if (activeIdx >= 0) {
        const next = prev.map((step, idx): AgentPlanStep => {
          if (idx === activeIdx) return { ...step, status: "done" };
          if (idx === activeIdx + 1 && step.status === "pending") return { ...step, status: "in_progress" };
          return step;
        });
        if (activeIdx === prev.length - 1) openPreviewTab("viewport");
        return next;
      }
      const pendingIdx = prev.findIndex((s) => s.status === "pending");
      if (pendingIdx >= 0) {
        return prev.map((step, idx): AgentPlanStep => (idx === pendingIdx ? { ...step, status: "in_progress" } : step));
      }
      return prev;
    });
  }

  function handleCompactContext() {
    if (compacting) return;
    setCompacting(true);
    window.clearTimeout(compactTimer.current);
    compactTimer.current = window.setTimeout(() => {
      setContextUsage(COMPACTED_CONTEXT_USAGE);
      setCompacting(false);
    }, 520);
  }

  function handleCheckpointRestore() {
    if (checkpointRestoring) return;
    setCheckpointRestoring(true);
    window.clearTimeout(checkpointTimer.current);
    checkpointTimer.current = window.setTimeout(() => {
      setExposure(0.0);
      setKeyLightPos([3.4, 4.8, 2.6]);
      setCheckpointRestoring(false);
      setCheckpointSummary("Restored baseline checkpoint (3 files synchronized · keyLight_01 reset to 0.00 EV).");
    }, 620);
  }

  function handleApprovalSubmit(approvalId: string, decision: "approve" | "reject", optionLabel?: string) {
    if (decisionInFlight.current || approval.id !== approvalId || approval.status !== "pending") return;
    decisionInFlight.current = true;
    setApprovalSubmitting(true);
    setApprovalError(undefined);
    window.setTimeout(() => {
      setApproval((prev) =>
        prev.id === approvalId && prev.status === "pending"
          ? { ...prev, status: decision === "approve" ? "approved" : "rejected" }
          : prev,
      );
      setApprovalOptionLabel(optionLabel ?? (decision === "approve" ? "Approved" : "Rejected"));
      decisionInFlight.current = false;
      setApprovalSubmitting(false);
    }, 450);
  }

  function handleApprovalOption({ approvalId, optionId }: { approvalId: string; optionId: string }) {
    const opt = approval.options?.find((o) => o.id === optionId);
    const decision = optionId === "reject" ? "reject" : "approve";
    handleApprovalSubmit(approvalId, decision, opt?.label);
  }

  async function decideApproval({ approvalId, decision }: AgentApprovalDecision) {
    handleApprovalSubmit(approvalId, decision);
  }

  function handleSlashCommand(command: AgentSlashCommand) {
    switch (command.id) {
      case "plan":
        setExecMode("plan");
        setComposerDraft({
          id: crypto.randomUUID(),
          text: "Draft a 4-step lookdev plan for @keyLight_01 before modifying shot_140.ma.",
          mode: "replace",
        });
        break;
      case "compact":
        handleCompactContext();
        break;
      case "customize":
        setAppearanceOpen(true);
        break;
      case "dock":
        setDock((prev) => !prev);
        break;
      case "stream":
        selectSession("streaming");
        setPanel("conversation");
        replayLiveStream();
        break;
      case "queue":
        setQueuedPrompts((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            text: `Capture beauty + specular AOV compare at ${exposure >= 0 ? "+" : ""}${exposure.toFixed(2)} EV`,
            badge: "Queued",
          },
        ]);
        break;
    }
  }

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (trimmed === "/compact") {
      handleCompactContext();
      return;
    }
    if (trimmed === "/customize") {
      setAppearanceOpen(true);
      return;
    }
    if (trimmed === "/dock") {
      setDock((prev) => !prev);
      return;
    }
    if (trimmed === "/stream") {
      selectSession("streaming");
      replayLiveStream();
      return;
    }

    const activeId = sessionId;
    const id = crypto.randomUUID();
    const chipNames = composerChips.map((c) => c.label);
    const skillsText = selectedSkills.length ? selectedSkills.map((s) => `$${s}`).join(", ") : "none";

    setPending({
      key: id,
      input: trimmed,
      text: `Evaluating request with **${activeModel.label}** (${execMode} mode, ${effort} effort)…`,
      createdAt: new Date(),
      activities: [
        {
          id: `${id}-act`,
          kind: "tool",
          status: "running",
          name: "dcc.studio.inspect_context",
          input: JSON.stringify({ project: projectName ?? "none", chips: chipNames }),
        },
      ],
    });

    window.clearTimeout(replyTimer.current);
    replyTimer.current = window.setTimeout(() => {
      const replyLines = [
        `Recorded locally using **${activeModel.label}** in \`${execMode}\` mode (\`${effort}\` effort).`,
        chipNames.length
          ? `Attached context: ${chipNames.map((n) => `\`${n}\``).join(", ")} · Skills: ${skillsText}.`
          : `Active skills: ${skillsText}.`,
        "Connect your own MCP / AuroraView transport to dispatch this turn to a live DCC host.",
      ];
      const nowDate = new Date();
      setThreads((prev) => ({
        ...prev,
        [activeId]: [
          ...(prev[activeId] ?? []),
          { id: `${id}-user`, role: "user", content: trimmed, createdAt: nowDate },
          {
            id: `${id}-assistant`,
            role: "assistant",
            content: replyLines.join("\n\n"),
            createdAt: nowDate,
            activities: [
              {
                id: `${id}-act`,
                kind: "tool",
                status: "completed",
                name: "dcc.studio.inspect_context",
                output: `Project: ${projectName ?? "unassigned"} · Mode: ${execMode} · Context chips: ${chipNames.length}`,
              },
            ],
          },
        ],
      }));
      setSessions((prev) =>
        prev.map((s) => (s.id === activeId ? { ...s, updatedAt: nowDate } : s)),
      );
      setContextUsage((prev) => ({
        ...prev,
        usedTokens: Math.min(prev.maxTokens, prev.usedTokens + 1_850),
        inputTokens: (prev.inputTokens ?? 0) + 1_240,
        outputTokens: (prev.outputTokens ?? 0) + 610,
        sessionTotalTokens: (prev.sessionTotalTokens ?? 0) + 1_850,
      }));
      setPending(undefined);
    }, 680);
  }

  async function cancel() {
    window.clearTimeout(replyTimer.current);
    setPending(undefined);
  }

  /* Session management */
  function createNewSession() {
    const id = `session-${crypto.randomUUID().slice(0, 6)}`;
    const nextIndex = sessions.length + 1;
    const created: StudioSession = {
      id,
      title: `Untitled shot ${nextIndex}`,
      subtitle: "Fresh conversation",
      group: "Today",
      updatedAt: new Date(),
    };
    setSessions((prev) => [created, ...prev]);
    setThreads((prev) => ({ ...prev, [id]: [] }));
    selectSession(id);
    setPanel("conversation");
  }

  function forkSession(sourceId: string, upToMessageId?: string) {
    const source = sessions.find((s) => s.id === sourceId);
    if (!source) return;
    const sourceMsgs = threads[sourceId] ?? [];
    const cutIndex = upToMessageId ? sourceMsgs.findIndex((m) => m.id === upToMessageId) : -1;
    const copiedMsgs = (cutIndex >= 0 ? sourceMsgs.slice(0, cutIndex + 1) : sourceMsgs).map((m) => ({
      ...m,
      id: `${m.id}-fork-${crypto.randomUUID().slice(0, 4)}`,
    }));
    const newId = `fork-${crypto.randomUUID().slice(0, 6)}`;
    const forked: StudioSession = {
      id: newId,
      title: `${source.title} (Fork)`,
      subtitle: `Branched from ${source.title}`,
      badge: source.badge,
      group: "Today",
      updatedAt: new Date(),
    };
    setSessions((prev) => [forked, ...prev]);
    setThreads((prev) => ({ ...prev, [newId]: copiedMsgs }));
    selectSession(newId);
    setPanel("conversation");
  }

  function deleteSession(id: string) {
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0) {
        const fallback = { ...INITIAL_SESSIONS[1], id: `welcome-${crypto.randomUUID().slice(0, 4)}`, updatedAt: new Date() };
        setThreads((t) => ({ ...t, [fallback.id]: [] }));
        selectSession(fallback.id);
        return [fallback];
      }
      if (id === sessionId) selectSession(remaining[0].id);
      return remaining;
    });
  }

  function resetSession(id: string) {
    const template = INITIAL_SESSIONS.find((s) => s.id === id);
    if (template) {
      setSessions((prev) => prev.map((s) => (s.id === id ? { ...template, updatedAt: new Date() } : s)));
      setThreads((prev) => ({ ...prev, [id]: INITIAL_MESSAGES[id] ?? [] }));
      if (id === "streaming") {
        setPlanSteps(INITIAL_PLAN_STEPS);
        setSubagents(INITIAL_SUBAGENTS);
        setStreamStatus("done");
        setStreamText(STREAM_FULL_TEXT);
        setStreamProgress(100);
      } else if (id === "handoff") {
        setPatchStatus("pending");
        setRecoveryResolved(false);
        setRecoveryRetrying(false);
      } else if (id === "approval") {
        setApproval(createInitialApproval());
        setApprovalOptionLabel(undefined);
        setApprovalError(undefined);
      }
    } else {
      setThreads((prev) => ({ ...prev, [id]: [] }));
    }
  }

  function handleRetryMessage(messageId: string) {
    const list = threads[sessionId] ?? [];
    const idx = list.findIndex((m) => m.id === messageId);
    const precedingUser = idx > 0 ? [...list.slice(0, idx)].reverse().find((m) => m.role === "user") : undefined;
    void send(precedingUser?.content ?? "Re-run the latest studio analysis.");
  }

  function handleFeedback(messageId: string, feedback: AgentMessageFeedback) {
    setFeedbackByMessageId((prev) => ({
      ...prev,
      [messageId]: prev[messageId] === feedback ? undefined : feedback,
    }));
  }

  /* Context menu items for right-clicked session */
  const contextTarget = sessions.find((s) => s.id === contextMenu.sessionId);
  const contextMenuItems = useMemo<AgentContextMenuItem[]>(() => {
    if (!contextTarget) return [];
    return [
      {
        id: "pin",
        label: contextTarget.pinned ? "Unpin conversation" : "Pin conversation",
        shortcut: "P",
      },
      {
        id: "fork",
        label: "Duplicate / Fork",
        shortcut: "⌘D",
      },
      {
        id: "rename",
        label: "Rename…",
        shortcut: "R",
      },
      {
        id: "reset",
        label: "Reset demo state",
      },
      {
        id: "delete",
        label: "Delete conversation",
        tone: "danger",
        separatorBefore: true,
      },
    ];
  }, [contextTarget]);

  function handleContextMenuSelect(item: AgentContextMenuItem) {
    const id = contextMenu.sessionId;
    if (!id) return;
    if (item.id === "pin") {
      setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s)));
    } else if (item.id === "fork") {
      forkSession(id);
    } else if (item.id === "rename") {
      const target = sessions.find((s) => s.id === id);
      if (target) {
        setRenameTargetId(id);
        setRenameDraft(target.title);
      }
    } else if (item.id === "reset") {
      resetSession(id);
    } else if (item.id === "delete") {
      deleteSession(id);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Preview Tabs (5 clean surfaces, keepMounted)                             */
  /* ------------------------------------------------------------------------ */

  const previewTabs = useMemo<AgentPreviewTab[]>(
    () => [
      {
        id: "artifact",
        label: "Artifact",
        dirty: artifactReviewStatus === "changes_requested",
        content: (
          <AgentArtifactSurface
            title="Shot 140 · Render Budget"
            description="Inline dark/light SVG dashboard"
            versions={[
              { id: "v2", label: "v2 · Area rig" },
              { id: "v1", label: "v1 · Baseline" },
            ]}
            activeVersionId={artifactVersion}
            onSelectVersion={setArtifactVersion}
            reviewStatus={artifactReviewStatus}
            html={artifactHtml}
            sourceLanguage="html"
            showSourceToggle
            onSendFeedback={(fb) => {
              setArtifactReviewStatus("changes_requested");
              void send(`Artifact review (${artifactVersion}): ${fb}`);
            }}
          />
        ),
      },
      {
        id: "scene",
        label: "Scene",
        content: (
          <div className="studio-preview-scroll">
            <AgentHostContextBar
              hostName="Maya 2025.3"
              hostBadge="Live"
              summary="shot_140.ma · 24 fps"
              items={hostTelemetryItems}
              defaultOpen={false}
            />
            <AgentSceneOutliner
              title="Shot 140 Outliner"
              nodes={sceneNodes}
              selectedId={selectedSceneNodeId}
              onSelect={(node) => setSelectedSceneNodeId(node.id)}
              onMentionNode={(node) => {
                addSceneChip(node);
                if (dock) setPanel("conversation");
              }}
              onToggleVisibility={(node, visible) => {
                setSceneNodes((prev) => updateSceneNodeVisibility(prev, node.id, visible));
              }}
            />
            <section className="studio-inspector-section" aria-label="Transform and light controls">
              <div className="studio-inspector-head">
                <strong>{selectedSceneNode?.name ?? "keyLight_01"}</strong>
                <span className="studio-muted">{selectedSceneNode?.kind ?? "areaLight"} · Channel Box</span>
              </div>
              <AgentVectorInput
                label="Key Light Position"
                values={keyLightPos}
                onChange={setKeyLightPos}
                step={0.1}
                precision={2}
                unit="m"
              />
              <div className="studio-scrubber-row">
                <AgentNumberScrubber
                  label="Exposure"
                  value={exposure}
                  onChange={setExposure}
                  min={-2}
                  max={4}
                  step={0.05}
                  precision={2}
                  unit="EV"
                />
                <AgentNumberScrubber
                  label="Key Intensity"
                  value={keyIntensity}
                  onChange={setKeyIntensity}
                  min={0}
                  max={250}
                  step={5}
                  precision={1}
                  unit="cd"
                />
              </div>
            </section>
          </div>
        ),
      },
      {
        id: "viewport",
        label: "Viewport",
        content: (
          <div className="studio-preview-scroll">
            <AgentViewportCompare
              beforeSrc={VIEWPORT_BEFORE_URI}
              afterSrc={VIEWPORT_AFTER_URI}
              beforeLabel="Baseline v06"
              afterLabel="Area Rig v07"
              beforeAlt="Baseline v06 flat lighting render"
              afterAlt="Area Rig v07 balanced lookdev render"
              defaultPosition={46}
              aspectRatio="16 / 9"
            />
            <AgentImageGallery
              layout="filmstrip"
              title="Render Passes"
              images={VIEWPORT_PASSES}
              onSelect={(_, idx) => setLightboxIndex(idx)}
            />
          </div>
        ),
      },
      {
        id: "browser",
        label: "Browser",
        content: <StudioBrowser openRequest={browserRequest} onQuote={handleQuoteBrowserTab} />,
      },
      {
        id: "brief",
        label: "Brief",
        badge: sessionId === "approval" && approval.status === "pending" ? "1" : undefined,
        content: (
          <div className="studio-preview-scroll studio-brief">
            {sessionId === "approval" ? (
              <>
                <div className="studio-brief-head">
                  <h2>Maya Receipt · Synchronized</h2>
                  <span className="studio-muted">Read-only mirror of the thread approval card</span>
                </div>
                <p className="studio-approval-id">{approval.id}</p>
                <AgentApprovalCard approval={approval} />
                {approvalOptionLabel && (
                  <p className="studio-receipt-note" role="status">
                    Recorded option: <strong>{approvalOptionLabel}</strong>
                  </p>
                )}
                <button
                  type="button"
                  className="studio-inline-btn"
                  disabled={approvalSubmitting}
                  onClick={() => {
                    setApproval(createInitialApproval());
                    setApprovalOptionLabel(undefined);
                    setApprovalError(undefined);
                  }}
                >
                  Reset approval demo
                </button>
              </>
            ) : (
              <>
                <div className="studio-brief-head">
                  <h2>Shot Brief</h2>
                  <p className="studio-shot">S02 / 0140</p>
                </div>
                <dl className="studio-brief-dl">
                  <div>
                    <dt>Pass</dt>
                    <dd>Lighting v07 · ACEScg</dd>
                  </div>
                  <div>
                    <dt>Frame range</dt>
                    <dd>101–156 (24 fps)</dd>
                  </div>
                  <div>
                    <dt>Render budget</dt>
                    <dd>45 s / frame (38.0 s avg)</dd>
                  </div>
                  <div>
                    <dt>Key Light</dt>
                    <dd className="studio-mono">
                      {exposure >= 0 ? "+" : ""}
                      {exposure.toFixed(2)} EV · [{keyLightPos.map((v) => v.toFixed(2)).join(", ")}]
                    </dd>
                  </div>
                  <div>
                    <dt>Active Model</dt>
                    <dd>
                      {activeModel.label} · {effort}
                    </dd>
                  </div>
                </dl>
              </>
            )}
          </div>
        ),
      },
    ],
    [
      artifactVersion,
      artifactReviewStatus,
      artifactHtml,
      hostTelemetryItems,
      sceneNodes,
      selectedSceneNodeId,
      selectedSceneNode,
      keyLightPos,
      exposure,
      keyIntensity,
      browserRequest,
      sessionId,
      approval,
      approvalOptionLabel,
      approvalSubmitting,
      activeModel.label,
      effort,
      dock,
    ],
  );

  /* ------------------------------------------------------------------------ */
  /* Assistant Extension Renderer                                             */
  /* ------------------------------------------------------------------------ */

  const allPlanDone = planSteps.every((s) => s.status === "done" || s.status === "skipped");

  function renderAssistantExtension(messageId: string) {
    if (messageId === "streaming-review") {
      return (
        <div className="studio-ext-stack">
          <AgentReasoningCard
            steps={REASONING_STEPS}
            durationMs={2400}
            tokenCount={642}
            defaultExpanded
            content="Frame 128 crosses 42 s primarily due to 6 area samples on keyLight_01 combined with broad fill bounce. Dropping key samples to 3 spp and tightening spread preserves edge contrast while keeping all three frames inside the 45 s ceiling."
            onOpenFile={(filePath) => {
              if (filePath.endsWith(".html")) openPreviewTab("artifact");
              else openPreviewTab("scene");
            }}
          />

          <AgentPlanCard
            title="Shot 140 Lookdev Plan"
            summary="Non-destructive USD lighting adjustments with viewport verification."
            steps={planSteps}
            onApprovePlan={allPlanDone ? undefined : advancePlanStep}
            onEditPlan={() => setPlanSteps(INITIAL_PLAN_STEPS)}
            onSelectStep={(step) => {
              if (step.id === "p1") openPreviewTab("artifact");
              else if (step.id === "p2") openPreviewTab("brief");
              else if (step.id === "p3") openPreviewTab("scene");
              else openPreviewTab("viewport");
            }}
            labels={{
              approve: "Mark next step done",
              edit: "Reset plan",
            }}
          />

          <AgentStreamingCard
            title="Lookdev light rig synthesis"
            subtitle="Arnold · shot_140.ma · keyLight_01"
            badge="Live stream"
            status={streamStatus}
            streamingText={streamText}
            progress={streamProgress}
            liveClock={streamStatus === "streaming" || streamStatus === "thinking"}
            elapsedMs={streamStatus === "done" ? streamElapsedMs : undefined}
            collapsible
            defaultExpanded
            headerActions={
              <button
                type="button"
                className="studio-inline-btn"
                disabled={streamStatus === "streaming" || streamStatus === "thinking"}
                onClick={replayLiveStream}
              >
                {streamStatus === "streaming" || streamStatus === "thinking"
                  ? "Streaming…"
                  : "Replay live stream"}
              </button>
            }
          />

          <AgentSubagentList
            title="Specialist DCC Subagents"
            items={subagents}
            onInspect={(item) => {
              setInspectedNote(`Inspecting ${item.name} (${item.role ?? item.roleTone ?? "specialist"})`);
              if (item.id === "sub-lookdev") openPreviewTab("viewport");
              else if (item.id === "sub-rig") openPreviewTab("scene");
              else openPreviewTab("artifact");
            }}
            onCancel={(item) => {
              setSubagents((prev) =>
                prev.map((s) =>
                  s.id === item.id
                    ? { ...s, status: "cancelled", currentAction: "Cancelled by operator" }
                    : s,
                ),
              );
            }}
          />

          {inspectedNote && (
            <div className="studio-citation-note" role="status">
              <span>{inspectedNote}</span>
              <button type="button" className="studio-inline-link" onClick={() => setInspectedNote(undefined)}>
                Dismiss
              </button>
            </div>
          )}

          <div className="studio-citation-note">
            <span>Grounded in shot telemetry</span>
            <AgentCitationPill
              index={1}
              title="Shot 140 Render Budget Report"
              onClick={() => openPreviewTab("artifact")}
            />
            <AgentCitationPill
              index={2}
              title="Camera Handoff Notes · v07"
              onClick={openCameraBrowserDoc}
            />
            <AgentCitationPill
              index={3}
              title="Lookdev Viewport A/B Capture"
              onClick={() => openPreviewTab("viewport")}
            />
          </div>

          <AgentSourcesCard
            title="Reference Sources"
            sources={STUDIO_SOURCES}
            onOpenSource={(source) => {
              if (source.id === "src-budget") openPreviewTab("artifact");
              else if (source.id === "src-camera") openCameraBrowserDoc();
              else openPreviewTab("viewport");
            }}
          />

          <AgentCheckpointBar
            id="cp-light-rig-v07"
            label="Before light rig tweak"
            fileCount={3}
            timestamp="10:41:18"
            summary={checkpointSummary}
            restoring={checkpointRestoring}
            onCompare={() => {
              setCheckpointSummary("Comparing baseline checkpoint against Area Rig v07 in Viewport.");
              openPreviewTab("viewport");
            }}
            onRestore={handleCheckpointRestore}
          />

          <AgentMcpApp
            toolName="Render timings"
            resourceUri={resourceUri}
            sandboxUrl={sandboxUrl}
            readResource={readTimings}
            toolResult={mcpToolResult}
            callTool={timingDetails}
            hostContext={{ theme: uiConfig.theme }}
          />
        </div>
      );
    }

    if (messageId === "handoff-reply") {
      return (
        <div className="studio-ext-stack">
          <AgentAttachmentList
            attachments={[
              {
                id: "camera-notes",
                name: "camera-handoff.md",
                kind: "document",
                typeLabel: "Markdown",
                sizeBytes: 1836,
                previewText:
                  "Camera handoff\nShot 140 · Camera v07\nReview frame range 101–156 and 45s budget.",
              },
              {
                id: "shader-manifest",
                name: "shader-manifest.json",
                kind: "document",
                typeLabel: "JSON",
                sizeBytes: 4210,
                previewText: '{"hero_coat":"v07","colorspace":"ACEScg","udims":[1001,1002,1003,1004]}',
              },
            ]}
            onOpen={(att) => {
              if (att.id === "camera-notes") openCameraBrowserDoc();
              else openPreviewTab("artifact");
            }}
          />

          <AgentParameterForm
            title="Lookdev Export Parameters"
            description="Adjust sliders here or in the DCC Scene tab — values stay synchronized."
            fields={HANDOFF_PARAM_FIELDS}
            values={handoffParamValues}
            submitting={paramSubmitting}
            onChange={(fieldId, value) => {
              if (fieldId === "exposure" && typeof value === "number") setExposure(value);
              else if (fieldId === "roughness" && typeof value === "number") setRoughness(value);
              else if (fieldId === "samples" && typeof value === "number") setSamples(value);
              else if (fieldId === "denoise" && typeof value === "boolean") setDenoise(value);
            }}
            onSubmit={(snapshot) => {
              setParamSubmitting(true);
              window.clearTimeout(paramTimer.current);
              paramTimer.current = window.setTimeout(() => {
                setParamSubmitting(false);
                void send(
                  `Apply handoff parameters: exposure ${snapshot.exposure} EV, roughness ${snapshot.roughness}%, ${snapshot.samples} spp, denoise=${String(snapshot.denoise)}.`,
                );
              }, 420);
            }}
            labels={{ submit: "Apply to shot_140.ma", submitting: "Syncing DCC…" }}
          />

          <AgentChoiceCard
            title="Delivery Profile"
            description="Select the output bundle format for lighting & comp handoff."
            options={HANDOFF_CHOICES}
            selectedId={selectedDelivery}
            onSelect={(opt) => setSelectedDelivery(opt.id)}
          />

          <AgentChangedFilesCard
            title="Staged Handoff Files"
            files={HANDOFF_CHANGED_FILES}
            defaultExpanded
            onOpenFile={(file) => {
              if (file.path.endsWith(".usda")) openPreviewTab("scene");
              else openPreviewTab("artifact");
            }}
          />

          <AgentDocumentPatchCard
            targetLabel="shots/sq02/sh140/materials/hero_coat.mtlx"
            summary="Normalize clearcoat roughness for neutral HDRI lookdev review"
            beforeText={`<input name="coat_roughness" type="float" value="0.42" />\n<input name="coat_ior" type="float" value="1.50" />`}
            afterText={`<input name="coat_roughness" type="float" value="${(roughness / 100).toFixed(2)}" />\n<input name="coat_ior" type="float" value="1.52" />`}
            status={patchStatus}
            onAccept={() => setPatchStatus("accepted")}
            onReject={() => setPatchStatus("rejected")}
          />

          {recoveryResolved ? (
            <div className="studio-recovery-ok" role="status">
              <span>UDIM tile 1004 recovered cleanly with cached normal maps (4.2 s).</span>
              <button
                type="button"
                className="studio-inline-btn"
                onClick={() => setRecoveryResolved(false)}
              >
                Show error card again
              </button>
            </div>
          ) : (
            <AgentTurnRecoveryCard
              title="Texture baker timed out"
              reason="UDIM tile 1004 exceeded the 12 s local preview timeout while baking displacement."
              hint="Retry with cached normal maps or start a fresh bake pass."
              technicalDetails={"EXIT 124 · bake_udim --tile 1004 --res 4096\nElapsed: 12.04 s · VRAM peak: 7.8 GB"}
              retrying={recoveryRetrying}
              onRetry={() => {
                setRecoveryRetrying(true);
                window.clearTimeout(recoveryTimer.current);
                recoveryTimer.current = window.setTimeout(() => {
                  setRecoveryRetrying(false);
                  setRecoveryResolved(true);
                }, 900);
              }}
              onStartFresh={() => {
                setRecoveryResolved(false);
                void send("Start a fresh 2K UDIM bake pass for tile 1004.");
              }}
            />
          )}
        </div>
      );
    }

    if (messageId === "approval-reply") {
      return (
        <div className="studio-ext-stack">
          <AgentApprovalCard
            approval={approval}
            submitting={approvalSubmitting}
            error={approvalError}
            onSelectOption={handleApprovalOption}
            onDecide={(intent) => {
              void decideApproval(intent);
            }}
          />
        </div>
      );
    }

    return null;
  }

  /* ------------------------------------------------------------------------ */
  /* Render                                                                   */
  /* ------------------------------------------------------------------------ */

  const activeMessages = threads[sessionId] ?? [];

  function showToast(message: string, actionLabel?: string, onAction?: () => void) {
    window.clearTimeout(toastTimer.current);
    setStudioToast({ message, actionLabel, onAction });
    toastTimer.current = window.setTimeout(() => {
      setStudioToast(null);
    }, 4500);
  }

  function attachComposerChip(chip: AgentComposerChip) {
    setComposerChips((prev) => [
      ...prev.filter((c) => c.id !== chip.id),
      chip,
    ]);
  }

  /* Smart Canvas handlers */
  const selectedCanvasNode = useMemo(
    () => canvasNodes.find((n) => n.id === selectedCanvasNodeId) ?? null,
    [canvasNodes, selectedCanvasNodeId],
  );

  function handleRunCanvasGraph() {
    if (canvasRunning) return;
    canvasTimers.current.forEach((id) => window.clearTimeout(id));
    canvasTimers.current = [];
    setCanvasRunning(true);

    setCanvasNodes((prev) =>
      prev.map((n) => {
        if (n.id === "maya-shot-140" || n.id === "pbr-texture-set") return { ...n, status: "completed" };
        if (n.id === "lookdev-rig-agent") return { ...n, status: "running" };
        return { ...n, status: "idle" };
      }),
    );
    setCanvasEdges((prev) =>
      prev.map((e) => ({
        ...e,
        active: e.toNodeId === "lookdev-rig-agent",
        animated: e.toNodeId === "lookdev-rig-agent",
      })),
    );

    const t1 = window.setTimeout(() => {
      setCanvasNodes((prev) =>
        prev.map((n) => {
          if (n.id === "lookdev-rig-agent") return { ...n, status: "completed" };
          if (n.id === "render-gate") return { ...n, status: "running" };
          return n;
        }),
      );
      setCanvasEdges((prev) =>
        prev.map((e) => ({
          ...e,
          active: e.toNodeId === "lookdev-rig-agent" || e.toNodeId === "render-gate",
          animated: e.toNodeId === "render-gate",
        })),
      );
    }, 650);

    const t2 = window.setTimeout(() => {
      setCanvasNodes((prev) =>
        prev.map((n) => {
          if (n.id === "render-gate") return { ...n, status: "completed" };
          if (n.id === "magpie-telemetry") return { ...n, status: "running" };
          return n;
        }),
      );
      setCanvasEdges((prev) =>
        prev.map((e) => ({
          ...e,
          active: true,
          animated: e.toNodeId === "magpie-telemetry",
        })),
      );
    }, 1300);

    const t3 = window.setTimeout(() => {
      setCanvasNodes((prev) => prev.map((n) => ({ ...n, status: "completed" })));
      setCanvasEdges((prev) => prev.map((e) => ({ ...e, active: true, animated: false })));
      setCanvasRunning(false);
      showToast("Smart Canvas pipeline completed · 38.0s avg within 45s budget");
    }, 1950);

    canvasTimers.current.push(t1, t2, t3);
  }

  function handleAddCanvasNode() {
    const idx = extraNodeCounter.current;
    extraNodeCounter.current += 1;
    const template = EXTRA_CANVAS_TEMPLATES[idx % EXTRA_CANVAS_TEMPLATES.length];
    const id = `extra-node-${idx + 1}`;
    const nextNode: AgentCanvasNode = {
      id,
      title: `${template.title} ${idx > 2 ? `#${idx + 1}` : ""}`.trim(),
      subtitle: template.subtitle,
      kind: template.kind,
      badge: template.badge,
      status: "idle",
      x: 332 + (idx % 3) * 240,
      y: 316,
      inputs: [{ id: "in", label: "in", dataType: "any" }],
      outputs: [{ id: "out", label: "out", dataType: "any" }],
    };
    setCanvasNodes((prev) => [...prev, nextNode]);
    setSelectedCanvasNodeId(id);
  }

  /* Data & Magpie derived collections & columns */
  const magpieCollections = useMemo(
    () => buildMagpieCollections(magpieStamp),
    [magpieStamp],
  );

  const telemetryColumns = useMemo<readonly AgentTableColumn<TelemetryRow>[]>(
    () => [
      {
        id: "frame",
        label: "Frame",
        sortable: true,
        width: "84px",
        render: (row) => <span className="studio-mono">F{row.frame}</span>,
        sortValue: (row) => row.frame,
      },
      {
        id: "pass",
        label: "Pass",
        sortable: true,
        render: (row) => <span className="studio-mono">{row.pass}</span>,
        sortValue: (row) => row.pass,
      },
      {
        id: "durationSec",
        label: "Duration (s)",
        align: "end",
        sortable: true,
        render: (row) => <span className="studio-mono">{row.durationSec.toFixed(1)}s</span>,
        sortValue: (row) => row.durationSec,
      },
      {
        id: "shadowRaysM",
        label: "Shadow Rays",
        align: "end",
        sortable: true,
        render: (row) => <span className="studio-mono">{row.shadowRaysM.toFixed(1)}M</span>,
        sortValue: (row) => row.shadowRaysM,
      },
      {
        id: "status",
        label: "Status",
        sortable: true,
        render: (row) => (
          <span className="studio-telemetry-badge" data-status={row.status}>
            {row.status === "pass" ? "Within 45s" : row.status === "near" ? "Near limit" : "Check"}
          </span>
        ),
        sortValue: (row) => row.status,
      },
    ],
    [],
  );

  return (
    <AgentThemeProvider
      config={uiConfig}
      onOcclusionChange={(isOccluded) => setOccluded(isOccluded)}
      as="main"
      className={dock ? "studio studio-dock" : "studio"}
    >
      <header className="studio-header">
        <div className="studio-header-brand">
          <span className="studio-mark" aria-hidden="true">A</span>
          <strong className="studio-title">AuroraView Agent UI</strong>
          <span className="studio-divider" aria-hidden="true" />
          <div className="studio-mode-switch" role="group" aria-label="Workspace form factor">
            <button
              type="button"
              aria-pressed={!dock}
              onClick={() => setDock(false)}
            >
              Desktop
            </button>
            <button
              type="button"
              aria-pressed={dock}
              onClick={() => setDock(true)}
            >
              DCC Dock
            </button>
          </div>
        </div>

        <nav className="studio-surface-nav" aria-label="Studio surfaces">
          {STUDIO_SURFACES.map((item) => (
            <button
              key={item.id}
              type="button"
              className="studio-surface-pill"
              aria-pressed={surface === item.id}
              onClick={() => setSurface(item.id)}
            >
              {dock ? item.shortLabel : item.label}
            </button>
          ))}
        </nav>

        <div className="studio-header-controls">
          <AgentPresenceStatus
            phase={presencePhase}
            detail={
              pending
                ? "Streaming response…"
                : streamStatus === "streaming"
                  ? "Synthesizing light rig…"
                  : undefined
            }
          />
          <select
            className="studio-header-select"
            aria-label="Chat skin"
            value={uiConfig.skin}
            onChange={(event) =>
              setUiConfig((prev) => ({ ...prev, skin: event.target.value as AgentChatSkin }))
            }
          >
            {AGENT_SKIN_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="studio-header-btn"
            aria-label={`Switch to ${uiConfig.theme === "dark" ? "light" : "dark"} theme`}
            onClick={() =>
              setUiConfig((prev) => ({ ...prev, theme: prev.theme === "dark" ? "light" : "dark" }))
            }
          >
            <SunMoonIcon theme={uiConfig.theme} />
            <span>{uiConfig.theme === "dark" ? "Light" : "Dark"}</span>
          </button>
          <button
            type="button"
            className="studio-header-btn studio-header-btn-accent"
            aria-expanded={appearanceOpen}
            onClick={() => setAppearanceOpen(true)}
          >
            <SlidersIcon />
            <span>Customize</span>
          </button>
        </div>
      </header>

      {surface === "workbench" && (
      <AgentWorkspace
        preset={dock ? "dcc" : "desktop"}
        layoutKey={dock ? "demo.dock.v2" : "demo.studio.v2"}
        selectedPanel={panel}
        onPanelChange={setPanel}
        labels={{ history: "Sessions", conversation: "Chat", preview: "Preview" }}
        history={
          <AgentSessionList
            items={sessionListItems}
            selectedId={sessionId}
            onSelect={(id) => {
              if (pending) return;
              selectSession(id);
              setPanel("conversation");
              if (id === "approval") setPreviewTab("brief");
            }}
            onCreate={createNewSession}
            onPin={(id, pinned) =>
              setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, pinned } : s)))
            }
            onDelete={deleteSession}
            onContextMenu={(item, coords) =>
              setContextMenu({ open: true, x: coords.x, y: coords.y, sessionId: item.id })
            }
            formatTime={formatClock}
            labels={{ heading: "Sessions", newSession: "+ New" }}
          />
        }
        preview={
          <AgentPreviewTabs
            tabs={previewTabs}
            activeId={previewTab}
            onSelect={setPreviewTab}
            keepMounted
          />
        }
      >
        <div className="studio-conversation">
          <div className="studio-conversation-titles">
            <h1>{currentSession.title}</h1>
            <span>{currentSession.subtitle}</span>
          </div>
          <span className="studio-conversation-meta">
            {activeModel.label} · {execMode}
          </span>
        </div>

        <AgentThread
          messages={activeMessages}
          pending={pending}
          enabled
          onSend={send}
          onCancel={cancel}
          skin={uiConfig.skin}
          decoration={uiConfig.decoration}
          density={uiConfig.density}
          activityPresentation={uiConfig.activityMode}
          formatTime={formatClock}
          draft={composerDraft}
          onDraftApplied={() => setComposerDraft(undefined)}
          assistantIdentity={
            <span className="studio-agent">
              <AgentAvatar avatar="AV" /> {activeModel.label}
            </span>
          }
          messageActions={{
            onRetry: handleRetryMessage,
            onFork: (msgId) => forkSession(sessionId, msgId),
            onFeedback: handleFeedback,
            feedbackByMessageId,
          }}
          composerTop={
            <>
              <AgentPromptQueue
                items={queuedPrompts}
                onSteer={(item) => {
                  setQueuedPrompts((prev) => prev.filter((q) => q.id !== item.id));
                  void send(item.text);
                }}
                onEdit={(item) => {
                  setQueuedPrompts((prev) => prev.filter((q) => q.id !== item.id));
                  setComposerDraft({ id: crypto.randomUUID(), text: item.text, mode: "replace" });
                }}
                onRemove={(item) =>
                  setQueuedPrompts((prev) => prev.filter((q) => q.id !== item.id))
                }
                onClearAll={() => setQueuedPrompts([])}
              />
              <AgentComposerChips
                chips={composerChips}
                maxVisible={4}
                onInspect={(chip) => {
                  if (chip.kind === "scene") openPreviewTab("scene");
                  else if (chip.kind === "quote") openPreviewTab("browser");
                  else openPreviewTab("artifact");
                }}
                onRemove={(chip) =>
                  setComposerChips((prev) => prev.filter((c) => c.id !== chip.id))
                }
              />
            </>
          }
          composerContext={
            <>
              <AgentProjectPicker
                selectedName={projectName}
                onChoose={() => {
                  const projects = ["sq02 / sh140", "asset / hero_mech", "lookdev / studio_hdri"];
                  const idx = projectName ? projects.indexOf(projectName) : -1;
                  setProjectName(projects[(idx + 1) % projects.length]);
                }}
                onClear={() => setProjectName(undefined)}
                labels={{
                  choose: "Choose project",
                  change: "Switch project",
                  clear: "Clear project",
                }}
              />
              <AgentModeSelector
                variant="segmented"
                modes={EXECUTION_MODES}
                value={execMode}
                onChange={setExecMode}
              />
              {occluded && (
                <span className="studio-occlusion-pill" role="status">
                  Overlay active
                </span>
              )}
            </>
          }
          controls={
            <>
              <AgentOptionPicker
                items={MODEL_OPTIONS}
                selectedId={modelId}
                onSelect={(item) => setModelId(item.id)}
                searchable
                searchPlaceholder="Filter models…"
                ariaLabel="Model"
              />
              <AgentEffortPicker value={effort} onChange={setEffort} />
              <AgentContextMeter
                usage={contextUsage}
                autoCompact={autoCompact}
                onToggleAutoCompact={setAutoCompact}
                compacting={compacting}
                onCompact={handleCompactContext}
              />
            </>
          }
          composerActions={
            <AgentVoiceButton
              state={voiceState}
              label={voiceState === "listening" ? "Stop dictation" : "Voice input"}
              onClick={() => setVoiceState((prev) => (prev === "idle" ? "listening" : "idle"))}
            />
          }
          targets={{
            items: DCC_TARGETS,
            selectedId: targetId,
            onSelect: setTargetId,
          }}
          skills={{
            items: STUDIO_SKILLS,
            selectedIds: selectedSkills,
            onSelect: (id) =>
              setSelectedSkills((prev) => (prev.includes(id) ? prev : [...prev, id])),
            onRemove: (id) => setSelectedSkills((prev) => prev.filter((s) => s !== id)),
          }}
          commands={{
            items: SLASH_COMMANDS,
            onSelect: handleSlashCommand,
          }}
          labels={{
            placeholder: "Ask about shot 140, @ target, $ skill, or / command…",
          }}
          emptyState={
            <div className="studio-welcome">
              <div className="studio-welcome-hero">
                <span className="studio-welcome-mark" aria-hidden="true">A</span>
                <div>
                  <h2>What would you like to inspect or build?</h2>
                  <p>Live DCC telemetry is synced below. Pick a starter workflow or switch skins anytime.</p>
                </div>
              </div>
              <AgentHostContextBar
                hostName="Maya 2025.3 · Blender 4.3"
                hostBadge="DCC Bridge"
                summary="shot_140.ma · 24 fps · ACEScg"
                items={hostTelemetryItems}
                defaultOpen
              />
              <AgentPromptSuggestions
                variant="cards"
                title="Studio workflows"
                suggestions={WELCOME_SUGGESTIONS}
                onSelect={(suggestion) => {
                  void send(suggestion.prompt);
                }}
              />
            </div>
          }
          status={
            activeMessages.length > 0 && !pending ? (
              <AgentPromptSuggestions
                variant="pills"
                suggestions={FOLLOWUP_SUGGESTIONS}
                onSelect={(suggestion) => {
                  void send(suggestion.prompt);
                }}
              />
            ) : undefined
          }
          renderAssistantExtension={renderAssistantExtension}
        />
      </AgentWorkspace>
      )}

      {surface === "canvas" && (
        <section className="studio-canvas-layout" aria-label="Smart Canvas pipeline">
          <div className="studio-canvas-stage">
            <AgentNodeCanvas
              nodes={canvasNodes}
              edges={canvasEdges}
              selectedNodeId={selectedCanvasNodeId ?? undefined}
              onSelectNode={(id) => setSelectedCanvasNodeId(id)}
              onMoveNode={(id, pos) =>
                setCanvasNodes((prev) =>
                  prev.map((n) => (n.id === id ? { ...n, x: pos.x, y: pos.y } : n)),
                )
              }
              onConnect={(conn) => {
                setCanvasEdges((prev) => {
                  const exists = prev.some(
                    (e) =>
                      e.fromNodeId === conn.fromNodeId &&
                      e.fromPortId === conn.fromPortId &&
                      e.toNodeId === conn.toNodeId &&
                      e.toPortId === conn.toPortId,
                  );
                  if (exists) return prev;
                  return [
                    ...prev,
                    {
                      id: `e-${crypto.randomUUID().slice(0, 6)}`,
                      fromNodeId: conn.fromNodeId,
                      fromPortId: conn.fromPortId,
                      toNodeId: conn.toNodeId,
                      toPortId: conn.toPortId,
                      active: true,
                    },
                  ];
                });
                showToast("Connected pipeline ports");
              }}
              onRunGraph={handleRunCanvasGraph}
              running={canvasRunning}
              onAddNode={handleAddCanvasNode}
              toolbarActions={
                <button
                  type="button"
                  className="studio-inline-btn studio-inline-btn-primary"
                  disabled={canvasRunning}
                  onClick={handleRunCanvasGraph}
                >
                  {canvasRunning ? "Running Pipeline…" : "Run Pipeline"}
                </button>
              }
            />
          </div>

          <aside className="studio-canvas-inspector" aria-label="Node Inspector">
            <div className="studio-surface-card-head">
              <h2>Node Inspector</h2>
              <span className="studio-muted">{canvasNodes.length} nodes · {canvasEdges.length} edges</span>
            </div>
            {selectedCanvasNode ? (
              <div className="studio-inspector-body">
                <div className="studio-inspector-title-row">
                  <strong>{selectedCanvasNode.title}</strong>
                  {selectedCanvasNode.badge && (
                    <span className="studio-pill-badge">{selectedCanvasNode.badge}</span>
                  )}
                </div>
                {selectedCanvasNode.subtitle && (
                  <p className="studio-muted">{selectedCanvasNode.subtitle}</p>
                )}
                <dl className="studio-brief-dl">
                  <div>
                    <dt>Kind</dt>
                    <dd className="studio-mono">{selectedCanvasNode.kind}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd className="studio-mono">{selectedCanvasNode.status ?? "idle"}</dd>
                  </div>
                  <div>
                    <dt>Position</dt>
                    <dd className="studio-mono">
                      ({Math.round(selectedCanvasNode.x)}, {Math.round(selectedCanvasNode.y)})
                    </dd>
                  </div>
                  <div>
                    <dt>Ports</dt>
                    <dd className="studio-mono">
                      {(selectedCanvasNode.inputs?.length ?? 0)} in · {(selectedCanvasNode.outputs?.length ?? 0)} out
                    </dd>
                  </div>
                </dl>
                <div className="studio-inspector-actions">
                  <button
                    type="button"
                    className="studio-inline-btn studio-inline-btn-primary"
                    onClick={() => {
                      attachComposerChip({
                        id: `chip-canvas-${selectedCanvasNode.id}`,
                        kind: "scene",
                        label: selectedCanvasNode.title,
                        badge: selectedCanvasNode.badge ?? selectedCanvasNode.kind,
                        online: true,
                      });
                      setComposerDraft({
                        id: crypto.randomUUID(),
                        text: `Inspect ${selectedCanvasNode.title} (${selectedCanvasNode.subtitle ?? selectedCanvasNode.kind}) in the active pipeline.`,
                        mode: "replace",
                      });
                      setSurface("workbench");
                      setPanel("conversation");
                      showToast(`Sent ${selectedCanvasNode.title} to Workbench composer`);
                    }}
                  >
                    Send Node to Workbench
                  </button>
                  <button
                    type="button"
                    className="studio-inline-btn"
                    disabled={canvasRunning}
                    onClick={handleRunCanvasGraph}
                  >
                    {canvasRunning ? "Running…" : "Run Pipeline"}
                  </button>
                </div>
              </div>
            ) : (
              <p className="studio-muted">Select any node on the canvas to inspect its ports and metadata.</p>
            )}
          </aside>
        </section>
      )}

      {surface === "media" && (
        <section className="studio-surface-scroll" aria-label="DCC Media showcase">
          <div className="studio-surface-intro">
            <div>
              <h1 className="studio-surface-heading">DCC Media &amp; Shader Surfaces</h1>
              <p className="studio-muted">
                Interactive 3D USD viewport, MaterialX PBR channel inspector, and non-destructive frame markup.
              </p>
            </div>
          </div>

          <div className="studio-media-top-grid">
            <AgentModelViewport
              title="hero_mech_pod_v07.usd"
              subtitle="Maya 2025 · 1:1 cm"
              stats={{
                meshes: 4,
                vertices: 14820,
                triangles: 28416,
                bounds: "1.84 × 1.84 × 1.84 m",
                format: "USD / MTx",
              }}
              turntable={false}
              animation={{
                clips: ["Turntable", "Reveal Rig", "Idle Hover"],
                activeClip: modelClip,
                frameCount: 120,
                fps: 24,
                currentFrame: modelFrame,
                playing: modelPlaying,
                speed: modelSpeed,
              }}
              onFrameChange={setModelFrame}
              onTogglePlay={setModelPlaying}
              onSelectClip={(clip) => {
                setModelClip(clip);
                setModelFrame(0);
              }}
              onSpeedChange={setModelSpeed}
              onCaptureToChat={(snapshot: AgentModelSnapshot) => {
                attachComposerChip({
                  id: "chip-model-snapshot",
                  kind: "file",
                  label: "hero_mech_pod_snap.png",
                  detail: `${snapshot.shadingMode} · F${modelFrame}`,
                });
                showToast("Captured 3D viewport snapshot to Workbench", "Open Workbench", () => {
                  setSurface("workbench");
                  setPanel("conversation");
                });
              }}
              onSendToDcc={() =>
                showToast(`Synced hero_mech_pod_v07.usd (${modelClip} · F${modelFrame}) to Maya 2025`)
              }
            />

            <AgentTextureInspector
              materialName="hero_coat_mtlx"
              maps={MEDIA_TEXTURE_MAPS}
              activeMapId={activeTextureMapId}
              onSelectMap={(map) => setActiveTextureMapId(map.id)}
              onBindInDcc={(map) =>
                showToast(`Bound ${map.label} (${map.slot}) to hero_coat_mtlx in Maya`)
              }
              onCaptureToChat={(map) => {
                attachComposerChip({
                  id: `chip-tex-${map.slot}`,
                  kind: "file",
                  label: map.label,
                  detail: `${map.width}×${map.height} · ${map.colorSpace ?? "Raw"}`,
                });
                showToast(`Attached ${map.label} to Workbench`, "Open Workbench", () => {
                  setSurface("workbench");
                  setPanel("conversation");
                });
              }}
            />
          </div>

          <div className="studio-media-bottom">
            <AgentImageEditor
              title="Shot 140 · Frame 128 Markup"
              src={MEDIA_RENDER_FRAME_URI}
              alt="Shot 140 Frame 128 beauty render"
              initialStrokes={imageStrokes}
              onChangeStrokes={setImageStrokes}
              onExport={(payload: AgentImageExportPayload) => {
                attachComposerChip({
                  id: "chip-markup-export",
                  kind: "file",
                  label: "shot_140_f128_markup.png",
                  detail: `${payload.strokeCount} strokes`,
                });
                showToast(
                  `Exported markup (${payload.strokeCount} strokes) to Workbench`,
                  "Open Workbench",
                  () => {
                    setSurface("workbench");
                    setPanel("conversation");
                  },
                );
              }}
              onSendToDcc={(payload: AgentImageExportPayload) => {
                attachComposerChip({
                  id: "chip-markup-dcc",
                  kind: "file",
                  label: "shot_140_f128_note.png",
                  detail: payload.hasMask ? "Inpaint mask + strokes" : `${payload.strokeCount} strokes`,
                });
                showToast(
                  `Sent frame 128 markup (${payload.strokeCount} strokes) to Maya & Workbench`,
                  "Open Workbench",
                  () => {
                    setSurface("workbench");
                    setPanel("conversation");
                  },
                );
              }}
            />
          </div>
        </section>
      )}

      {surface === "data" && (
        <section className="studio-surface-scroll" aria-label="Data and Magpie telemetry">
          <div className="studio-data-header">
            <div>
              <h1 className="studio-surface-heading">Magpie Telemetry &amp; Generative Data</h1>
              <p className="studio-muted">
                Live presence peers, KPI sparklines, threshold charts, Magpie DB collections, and windowed telemetry.
              </p>
            </div>
            <div className="studio-data-header-right">
              <AgentPresencePeers peers={MAGPIE_PEERS} maxVisible={4} />
              <span className="studio-perf-pill">2,000 Virtualized Rows · &lt;3ms slice</span>
            </div>
          </div>

          <AgentMetricGrid
            columns={4}
            items={MAGPIE_METRICS}
            onSelectMetric={(item) =>
              showToast(`${item.label}: ${item.value}${item.subtitle ? ` — ${item.subtitle}` : ""}`)
            }
          />

          <div className="studio-data-mid-grid">
            <AgentChartCard
              title="Render Pass Latency"
              subtitle="Arnold per-frame render time vs 45s budget"
              data={RENDER_PASS_LATENCY}
              allowKindSwitch
              unit="s"
              threshold={{ value: 45, label: "45s ceiling" }}
              onSelectDatum={(datum) =>
                showToast(`${datum.label}: ${datum.value}s${datum.meta ? ` (${datum.meta})` : ""}`)
              }
              onExport={(fmt) =>
                showToast(`Exported Render Pass Latency chart as ${fmt.toUpperCase()}`)
              }
            />

            <AgentDataInspector
              title="Magpie Collections"
              collections={magpieCollections}
              onRefresh={() => {
                setMagpieStamp(formatClock(new Date()));
                showToast("Refreshed Magpie DB collections");
              }}
              onCopyDocument={(doc) => showToast(`Copied ${doc.id} JSON to clipboard`)}
            />
          </div>

          <div className="studio-data-bottom-grid">
            <AgentDataTable<TelemetryRow>
              title="Shot 140 Frame Telemetry"
              columns={telemetryColumns}
              rows={SHOT_TELEMETRY_ROWS}
              getRowId={(row) => row.id}
              searchable
              rowHeight={36}
              maxHeight={260}
              virtualizeAbove={40}
              selectedRowId={selectedTelemetryId}
              onSelectRow={(row) => {
                setSelectedTelemetryId(row.id);
                showToast(`Selected F${row.frame} · ${row.pass} (${row.durationSec.toFixed(1)}s)`);
              }}
              onExport={(fmt) =>
                showToast(`Exported ${SHOT_TELEMETRY_ROWS.length} telemetry rows as ${fmt.toUpperCase()}`)
              }
            />

            <section className="studio-virtual-card" aria-label="Streaming trace virtual list">
              <header className="studio-surface-card-head">
                <h2>Live Agent Trace Stream</h2>
                <span className="studio-pill-badge">2,000 events · windowed</span>
              </header>
              <AgentVirtualList<TraceEventItem>
                items={VIRTUAL_TRACE_EVENTS}
                itemHeight={34}
                height={240}
                overscan={6}
                getKey={(item) => item.id}
                ariaLabel="Streaming trace events"
                renderItem={(item) => (
                  <div className="studio-trace-row">
                    <span className="studio-mono studio-trace-seq">#{item.seq}</span>
                    <span className="studio-mono studio-trace-time">{item.timestamp}</span>
                    <span className="studio-trace-agent">{item.agent}</span>
                    <span className="studio-trace-action">{item.action}</span>
                    <span className="studio-mono studio-trace-ms">{item.durationMs}ms</span>
                  </div>
                )}
              />
            </section>
          </div>
        </section>
      )}

      {surface === "marketplace" && (
        <section className="studio-surface-scroll" aria-label="Marketplace and Authentication">
          <div className="studio-surface-intro">
            <div>
              <h1 className="studio-surface-heading">Marketplace, Auth &amp; MCP Governance</h1>
              <p className="studio-muted">
                Install DCC plugins &amp; skills, switch OAuth accounts, enforce capability policies, and inspect MCP servers.
              </p>
            </div>
          </div>

          <div className="studio-marketplace-grid">
            <AgentMarketplaceCatalog
              title="Studio Extensions & Skills"
              items={marketplaceItems}
              onInstall={(item) => {
                setMarketplaceItems((prev) =>
                  prev.map((m) => (m.id === item.id ? { ...m, state: "installing" } : m)),
                );
                const t = window.setTimeout(() => {
                  setMarketplaceItems((prev) =>
                    prev.map((m) =>
                      m.id === item.id ? { ...m, state: "installed", runtimeStatus: "live" } : m,
                    ),
                  );
                  showToast(`Installed ${item.name}`);
                }, 420);
                auxTimers.current.push(t);
              }}
              onUpdate={(item) => {
                setMarketplaceItems((prev) =>
                  prev.map((m) =>
                    m.id === item.id ? { ...m, state: "installed", runtimeStatus: "live" } : m,
                  ),
                );
                showToast(`Updated ${item.name} to latest`);
              }}
              onToggleEnabled={(item, enabled) => {
                setMarketplaceItems((prev) =>
                  prev.map((m) =>
                    m.id === item.id
                      ? { ...m, state: enabled ? "installed" : "disabled", runtimeStatus: enabled ? "live" : "idle" }
                      : m,
                  ),
                );
                showToast(`${enabled ? "Enabled" : "Disabled"} ${item.name}`);
              }}
              onUninstall={(item) => {
                setMarketplaceItems((prev) =>
                  prev.map((m) =>
                    m.id === item.id ? { ...m, state: "available", runtimeStatus: undefined } : m,
                  ),
                );
                showToast(`Uninstalled ${item.name}`);
              }}
              onConfigure={(item) => showToast(`Opened configuration for ${item.name}`)}
              onTryPrompt={(prompt, item) => {
                setSurface("workbench");
                setPanel("conversation");
                void send(prompt);
                showToast(`Running prompt from ${item.name} in Workbench`);
              }}
            />

            <div className="studio-marketplace-sidebar">
              <AgentAuthGate
                providerName="DCC-MCP Cloud & OAuth"
                runtimeStage="ready"
                phase={authPhase}
                accounts={AUTH_ACCOUNTS}
                activeAccountId={activeAccountId}
                scopeSummary="dcc.scene.read · dcc.scene.write · renderfarm.jobs"
                onSignIn={() => {
                  setAuthPhase("signing_in");
                  const t = window.setTimeout(() => {
                    setAuthPhase("connected");
                    showToast("Signed in to DCC-MCP Cloud & OAuth");
                  }, 420);
                  auxTimers.current.push(t);
                }}
                onCancelSignIn={() => setAuthPhase("signed_out")}
                onSignOut={() => {
                  setAuthPhase("signed_out");
                  showToast("Signed out of DCC-MCP Cloud");
                }}
                onSwitchAccount={(id) => {
                  setActiveAccountId(id);
                  const acc = AUTH_ACCOUNTS.find((a) => a.id === id);
                  showToast(`Switched active account to ${acc?.label ?? id}`);
                }}
              />

              <AgentPermissionMatrix
                title="Agent Capability Policy"
                description="Control host and MCP actions per session."
                entries={permissions}
                onChangeLevel={(id, next) => {
                  setPermissions((prev) =>
                    prev.map((entry) => (entry.id === id ? { ...entry, level: next } : entry)),
                  );
                }}
                onResetAll={() => {
                  setPermissions(INITIAL_PERMISSIONS);
                  showToast("Reset mutable permissions to defaults");
                }}
              />

              <AgentMcpServerList
                title="Connected MCP Servers"
                servers={mcpServers}
                onToggle={(srv, enabled) => {
                  setMcpServers((prev) =>
                    prev.map((s) =>
                      s.id === srv.id
                        ? { ...s, enabled, status: enabled ? "connected" : "disconnected" }
                        : s,
                    ),
                  );
                }}
                onTest={(srv) => {
                  setMcpServers((prev) =>
                    prev.map((s) => (s.id === srv.id ? { ...s, status: "testing" } : s)),
                  );
                  const t = window.setTimeout(() => {
                    setMcpServers((prev) =>
                      prev.map((s) => (s.id === srv.id ? { ...s, status: "connected" } : s)),
                    );
                    showToast(`${srv.name} health check passed`);
                  }, 450);
                  auxTimers.current.push(t);
                }}
                onOAuthLogin={(srv) => {
                  setMcpServers((prev) =>
                    prev.map((s) => (s.id === srv.id ? { ...s, status: "testing" } : s)),
                  );
                  const t = window.setTimeout(() => {
                    setMcpServers((prev) =>
                      prev.map((s) => (s.id === srv.id ? { ...s, status: "connected" } : s)),
                    );
                    showToast(`Authenticated ${srv.name} via OAuth`);
                  }, 450);
                  auxTimers.current.push(t);
                }}
                onSelectTool={(tool, srv) => {
                  setComposerDraft({
                    id: crypto.randomUUID(),
                    text: `Invoke ${tool.name} on ${srv.name} for shot_140.ma`,
                    mode: "replace",
                  });
                  setSurface("workbench");
                  setPanel("conversation");
                }}
              />
            </div>
          </div>
        </section>
      )}

      {surface === "hud" && <StudioHudShowcase />}
      {surface === "viewport" && <StudioViewportIconsShowcase />}

      {studioToast && (
        <div className="studio-toast" role="status" aria-live="polite">
          <span>{studioToast.message}</span>
          {studioToast.actionLabel && studioToast.onAction && (
            <button
              type="button"
              className="studio-inline-btn studio-inline-btn-primary"
              onClick={() => {
                studioToast.onAction?.();
                setStudioToast(null);
              }}
            >
              {studioToast.actionLabel}
            </button>
          )}
          <button
            type="button"
            className="studio-inline-link"
            onClick={() => setStudioToast(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Appearance & Layout Drawer */}
      <AgentDrawer
        open={appearanceOpen}
        onClose={() => setAppearanceOpen(false)}
        title="Appearance & Layout"
        description="Live-test themes, palettes, skins, density, corner radius, and activity presentation."
      >
        <AgentAppearancePanel
          value={uiConfig}
          onChange={(patch) => setUiConfig((prev) => ({ ...prev, ...patch }))}
          onReset={() => setUiConfig(DEFAULT_STUDIO_CONFIG)}
          showActivityMode
          showDecoration
        />
      </AgentDrawer>

      {/* Right-click Session Context Menu */}
      <AgentContextMenu
        open={contextMenu.open}
        x={contextMenu.x}
        y={contextMenu.y}
        items={contextMenuItems}
        onSelect={handleContextMenuSelect}
        onClose={() => setContextMenu((prev) => ({ ...prev, open: false }))}
        ariaLabel="Session actions"
      />

      {/* Rename Session Dialog */}
      <AgentDialog
        open={renameTargetId !== null}
        onClose={() => setRenameTargetId(null)}
        title="Rename conversation"
        size="sm"
      >
        <form
          className="studio-rename-form"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = renameDraft.trim();
            if (trimmed && renameTargetId) {
              setSessions((prev) =>
                prev.map((s) => (s.id === renameTargetId ? { ...s, title: trimmed } : s)),
              );
            }
            setRenameTargetId(null);
          }}
        >
          <input
            type="text"
            className="studio-rename-input"
            value={renameDraft}
            onChange={(event) => setRenameDraft(event.target.value)}
            aria-label="Conversation title"
            autoFocus
          />
          <div className="studio-rename-actions">
            <button type="button" className="studio-inline-btn" onClick={() => setRenameTargetId(null)}>
              Cancel
            </button>
            <button type="submit" className="studio-inline-btn studio-inline-btn-primary" disabled={!renameDraft.trim()}>
              Save
            </button>
          </div>
        </form>
      </AgentDialog>

      {/* Viewport Render Pass Lightbox */}
      <AgentLightbox
        images={VIEWPORT_PASSES}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </AgentThemeProvider>
  );
}

const root = createRoot(document.getElementById("root")!);
const options = new URLSearchParams(location.search);
if (options.has("live-workspace")) {
  void import("./live-workspace-demo.js").then(({ LiveReview }) => {
    root.render(<StrictMode><LiveReview images={VIEWPORT_PASSES} hostIcons={options.has("host-icons")} /></StrictMode>);
  });
} else {
  root.render(<StrictMode><Studio /></StrictMode>);
}
