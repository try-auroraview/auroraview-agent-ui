import { useMemo, useState } from "react";
import {
  AGENT_BRAND_SVGS,
  AGENT_DCC_CATALOG,
  AGENT_DCC_SVGS,
  AGENT_TOOL_SVGS,
  AgentBrandMark,
  AgentDccIcon,
  AgentLiveViewportWall,
  AgentRemoteDisplayControl,
  AgentToolIcon,
  normalizeDccKey,
  type AgentBrandIconName,
  type AgentDccCategory,
  type AgentRemoteDisplayCommand,
  type AgentRemoteDisplayState,
  type AgentToolIconName,
  type AgentViewportChannel,
  type AgentViewportGridPreset,
  type AgentViewportSourceKind,
} from "../../src/index.js";

function viewportFrameUri(opts: {
  title: string;
  subtitle: string;
  accent: string;
  camera: string;
  fps: string;
  shape: "sphere" | "wire" | "stage" | "uv" | "comp";
}): string {
  const geo =
    opts.shape === "sphere"
      ? `<circle cx="320" cy="175" r="76" fill="url(#g)" stroke="${opts.accent}" stroke-opacity="0.45" stroke-width="2"/><ellipse cx="320" cy="264" rx="108" ry="16" fill="#000" fill-opacity="0.48"/>`
      : opts.shape === "wire"
        ? `<polygon points="320,88 412,140 412,232 320,280 228,232 228,140" fill="url(#g)" fill-opacity="0.45" stroke="${opts.accent}" stroke-width="2"/><line x1="320" y1="88" x2="320" y2="280" stroke="${opts.accent}" stroke-opacity="0.55"/><line x1="228" y1="140" x2="412" y2="232" stroke="${opts.accent}" stroke-opacity="0.4"/>`
        : opts.shape === "stage"
          ? `<rect x="176" y="102" width="288" height="156" rx="10" fill="url(#g)" stroke="${opts.accent}" stroke-opacity="0.5" stroke-width="1.8"/><circle cx="270" cy="178" r="34" fill="${opts.accent}" fill-opacity="0.28"/><rect x="336" y="138" width="84" height="74" rx="8" fill="#ffffff" fill-opacity="0.08" stroke="${opts.accent}" stroke-opacity="0.45"/>`
          : opts.shape === "uv"
            ? `<rect x="196" y="92" width="248" height="176" rx="8" fill="#131720" stroke="${opts.accent}" stroke-opacity="0.55"/><path d="M196 150h248M196 208h248M278 92v176M360 92v176" stroke="${opts.accent}" stroke-opacity="0.25"/><path d="M234 218c26-54 64-78 138-88" fill="none" stroke="${opts.accent}" stroke-width="5" stroke-linecap="round"/>`
            : `<rect x="190" y="114" width="96" height="54" rx="6" fill="#18202c" stroke="${opts.accent}"/><rect x="354" y="114" width="96" height="54" rx="6" fill="#18202c" stroke="${opts.accent}"/><rect x="272" y="210" width="96" height="54" rx="6" fill="#1c2734" stroke="${opts.accent}" stroke-width="2"/><path d="M238 168v20h164v-20M320 188v22" fill="none" stroke="${opts.accent}" stroke-width="2"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360">
    <defs>
      <radialGradient id="g" cx="38%" cy="32%" r="65%">
        <stop offset="0%" stop-color="${opts.accent}" stop-opacity="0.65"/>
        <stop offset="55%" stop-color="#222938"/>
        <stop offset="100%" stop-color="#11141c"/>
      </radialGradient>
    </defs>
    <rect width="640" height="360" fill="#12141a"/>
    <g stroke="#ffffff" stroke-opacity="0.06" stroke-width="1">
      <line x1="0" y1="256" x2="640" y2="256"/><line x1="0" y1="292" x2="640" y2="292"/>
      <line x1="160" y1="256" x2="80" y2="360"/><line x1="320" y1="256" x2="320" y2="360"/><line x1="480" y1="256" x2="560" y2="360"/>
    </g>
    ${geo}
    <rect x="16" y="14" width="236" height="24" rx="5" fill="#090b0f" fill-opacity="0.78" stroke="#ffffff" stroke-opacity="0.1"/>
    <text x="26" y="30" fill="#e5e7eb" font-family="ui-monospace,Consolas,monospace" font-size="11">${opts.title}</text>
    <text x="18" y="344" fill="#9ca3af" font-family="ui-monospace,Consolas,monospace" font-size="10.5">${opts.subtitle} · ${opts.camera} · ${opts.fps}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const STUDIO_LIVE_CHANNELS: readonly AgentViewportChannel[] = [
  {
    id: "ch-maya",
    dccApp: "maya",
    label: "Maya 2025 · shot_140.ma",
    source: "remote",
    online: true,
    scene: "shot_140.ma · ACEScg",
    agentActive: true,
    agentLabel: "Lookdev Agent",
    frameUrl: viewportFrameUri({
      title: "MAYA · SHOT_140 LOOKDEV",
      subtitle: "Arnold IPR",
      accent: "#4f9aa8",
      camera: "hero_cam_01",
      fps: "24 fps",
      shape: "sphere",
    }),
  },
  {
    id: "ch-blender",
    dccApp: "blender",
    label: "Blender 4.3 · asset_turntable",
    source: "remote",
    online: true,
    scene: "hero_mech.blend",
    frameUrl: viewportFrameUri({
      title: "BLENDER · CYCLES VIEWPORT",
      subtitle: "SubD Cage",
      accent: "#c9854c",
      camera: "persp_01",
      fps: "30 fps",
      shape: "wire",
    }),
  },
  {
    id: "ch-unreal",
    dccApp: "unreal",
    label: "Unreal 5.5 · Stage_SQ02",
    source: "remote",
    online: true,
    scene: "LV_Shot140.umap",
    agentActive: true,
    agentLabel: "Stage Sync",
    frameUrl: viewportFrameUri({
      title: "UNREAL 5.5 · LUMEN STAGE",
      subtitle: "CineCameraActor",
      accent: "#6f86b8",
      camera: "CineCam_140",
      fps: "60 fps",
      shape: "stage",
    }),
  },
  {
    id: "ch-bodypaint",
    dccApp: "body-paint",
    label: "DCC Buddy Paint · hero_coat",
    source: "remote",
    online: true,
    scene: "UDIM 1001–1004",
    frameUrl: viewportFrameUri({
      title: "BODYPAINT · 3D UV TEXTURE",
      subtitle: "PBR Coat Mask",
      accent: "#4fa8c4",
      camera: "UV / 3D Sync",
      fps: "60 fps",
      shape: "uv",
    }),
  },
  {
    id: "ch-nuke",
    dccApp: "nuke",
    label: "Nuke 15 · sh140_comp_v07",
    source: "remote",
    online: true,
    scene: "sh140_comp_v07.nk",
    frameUrl: viewportFrameUri({
      title: "NUKE · COMPOSITE TREE",
      subtitle: "EXR 16-bit",
      accent: "#bfa04d",
      camera: "Viewer1",
      fps: "24 fps",
      shape: "comp",
    }),
  },
  {
    id: "ch-houdini",
    dccApp: "houdini",
    label: "Houdini · pyro_cache_worker",
    source: "remote",
    online: true,
    headless: true,
    pid: 4120,
    parentPid: 4001,
    port: 18824,
    scene: "pyro_v09.hip",
  },
  {
    id: "ch-photoshop",
    dccApp: "photoshop",
    label: "Photoshop · albedo_decal.psd",
    source: "local",
    online: true,
    scene: "albedo_decal.psd",
    frameUrl: viewportFrameUri({
      title: "PHOTOSHOP · DECAL SHEET",
      subtitle: "4K 16-bit",
      accent: "#4e8bc4",
      camera: "Canvas 100%",
      fps: "30 fps",
      shape: "uv",
    }),
  },
  {
    id: "ch-unity",
    dccApp: "unity",
    label: "Unity 6 · LightingProbe",
    source: "local",
    online: true,
    scene: "LookdevScene.unity",
    frameUrl: viewportFrameUri({
      title: "UNITY 6 · HDRP PROBE",
      subtitle: "Baked GI",
      accent: "#8891a0",
      camera: "MainCamera",
      fps: "60 fps",
      shape: "stage",
    }),
  },
];

const BRAND_KEYS = Object.keys(AGENT_BRAND_SVGS) as AgentBrandIconName[];
const TOOL_KEYS = Object.keys(AGENT_TOOL_SVGS) as AgentToolIconName[];

export function StudioViewportIconsShowcase() {
  const [preset, setPreset] = useState<AgentViewportGridPreset>(4);
  const [sourceMode, setSourceMode] = useState<AgentViewportSourceKind>("remote");
  const [eventLog, setEventLog] = useState<string>("Ready · 8 live DCC channels (Remote / Local / Virtual)");
  const [remoteDisplay, setRemoteDisplay] = useState<AgentRemoteDisplayState>({
    application: "Autodesk Maya",
    display: "Remote X11 :99 · 1920×1080",
    runtime: "Isolated Virtual Display",
    pid: 9012,
    instanceId: "inst-8f2a99c1-44b0",
    owner: "agent",
    stage: "Perspective · Relighting pass 3/4",
    progress: 74,
    recording: true,
    frameUrl: STUDIO_LIVE_CHANNELS[0].frameUrl,
    availableCommands: ["pause", "take", "resume", "front", "side", "perspective"],
  });

  const [iconSearch, setIconSearch] = useState("");
  const [toolGroup, setToolGroup] = useState<"all" | "paint" | "viewport" | "browser" | "agent" | "workspace">("all");
  const [dccCategory, setDccCategory] = useState<"all" | AgentDccCategory>("all");
  const [selectedSnippet, setSelectedSnippet] = useState<string>(
    'import { MayaIcon } from "@auroraview/icons/dcc/maya"; // 470 B gzipped',
  );

  function handleRemoteCommand(cmd: AgentRemoteDisplayCommand) {
    setRemoteDisplay((prev) => {
      if (cmd === "take") return { ...prev, owner: "user", stage: "Operator took interactive control" };
      if (cmd === "resume") return { ...prev, owner: "agent", stage: "Agent resumed lookdev pass 3/4" };
      if (cmd === "pause") return { ...prev, stage: "Stream paused by operator", recording: false };
      return { ...prev, stage: `Camera switched → ${cmd.toUpperCase()} view` };
    });
    setEventLog(`Remote display command: ${cmd}`);
  }

  const filteredTools = useMemo(() => {
    const q = iconSearch.trim().toLowerCase();
    return TOOL_KEYS.filter((key) => {
      const spec = AGENT_TOOL_SVGS[key];
      if (toolGroup !== "all" && spec.group !== toolGroup) return false;
      if (!q) return true;
      return key.includes(q) || spec.title.toLowerCase().includes(q);
    });
  }, [iconSearch, toolGroup]);

  const filteredDccs = useMemo(() => {
    const q = iconSearch.trim().toLowerCase();
    const normalized = q ? normalizeDccKey(q) : "";
    return AGENT_DCC_CATALOG.filter((entry) => {
      if (dccCategory !== "all" && entry.category !== dccCategory) return false;
      if (!q) return true;
      return (
        entry.id === normalized ||
        entry.id.includes(q) ||
        entry.name.toLowerCase().includes(q) ||
        entry.shortName.toLowerCase().includes(q) ||
        entry.aliases.some((alias) => alias.toLowerCase().includes(q))
      );
    });
  }, [iconSearch, dccCategory]);

  return (
    <section className="studio-surface-scroll studio-vp-icons-surface" aria-label="Live DCC Viewport Wall and Unified Icon System">
      <div className="studio-surface-intro">
        <div>
          <h1 className="studio-surface-heading">Live DCC Viewport Wall &amp; Unified Icon System</h1>
          <p className="studio-muted">
            Host-independent 1/2/4/5/6/7/8/16/24-screen monitor wall, isolated remote display handover, and tree-shakable MIT Studio &amp; 49-app DCC icons.
          </p>
        </div>
        <span className="studio-vp-status-pill" data-testid="studio-vp-event-log">{eventLog}</span>
      </div>

      <div className="studio-vp-wall-frame">
        <AgentLiveViewportWall
          channels={STUDIO_LIVE_CHANNELS}
          preset={preset}
          onPresetChange={(next) => {
            setPreset(next);
            setEventLog(`Monitor wall layout switched → ${String(next).toUpperCase()} screen preset`);
          }}
          sourceMode={sourceMode}
          onSourceModeChange={(mode) => {
            setSourceMode(mode);
            setEventLog(`Viewport source switched → ${mode}`);
          }}
          onCaptureChannel={(ch) => setEventLog(`Captured frame from ${ch.label}`)}
          onSnipRegion={(ch, region) =>
            setEventLog(`Snipped ${ch.label} (${Math.round(region.x1 * 100)}%, ${Math.round(region.y1 * 100)}% → ${Math.round(region.x2 * 100)}%, ${Math.round(region.y2 * 100)}%)`)
          }
          onCaptureWall={(vis, p) => setEventLog(`Captured ${vis.length} live feeds in ${String(p)}-screen wall`)}
          onJumpToParent={(pid) => setEventLog(`Jumped to parent DCC GUI process #${pid}`)}
          virtualDisplay={
            <AgentRemoteDisplayControl display={remoteDisplay} onCommand={handleRemoteCommand} />
          }
        />
      </div>

      <section className="studio-icons-section" aria-label="Unified Studio and DCC Icon Catalog">
        <header className="studio-icons-header">
          <div>
            <h2>@auroraview/icons &amp; @auroraview/agent-ui/icons</h2>
            <p className="studio-muted">
              {Object.keys(AGENT_BRAND_SVGS).length} Studio brand marks, {TOOL_KEYS.length} tools, and {AGENT_DCC_CATALOG.length} DCC hosts with workflow symbols or monograms.
            </p>
          </div>
          <div className="studio-icons-search-wrap">
            <input
              type="search"
              className="studio-icons-search"
              aria-label="Filter icons and DCC apps"
              placeholder="Search e.g. maya-2025, BodyPaint, brush, snip…"
              value={iconSearch}
              onChange={(event) => setIconSearch(event.target.value)}
            />
          </div>
        </header>

        <div className="studio-icons-snippet" data-testid="studio-icon-snippet">
          <code>{selectedSnippet}</code>
        </div>

        <div className="studio-icons-group">
          <h3>Studio Brand Marks &amp; Lockups ({BRAND_KEYS.length})</h3>
          <div className="studio-brand-grid">
            {BRAND_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                className="studio-icon-card studio-brand-card"
                onClick={() =>
                  setSelectedSnippet(`import { AgentBrandMark } from "@auroraview/agent-ui/icons"; // <AgentBrandMark name="${key}" />`)
                }
              >
                <div className="studio-brand-preview">
                  <AgentBrandMark name={key} height={key.includes("lockup") ? 22 : 28} decorative />
                </div>
                <span className="studio-icon-name">{key}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="studio-icons-group">
          <div className="studio-icons-group-head">
            <h3>Precision 1.5px Tool Icons ({filteredTools.length} / {TOOL_KEYS.length})</h3>
            <div className="studio-range-pills" role="group" aria-label="Tool icon group">
              {(["all", "paint", "viewport", "browser", "agent", "workspace"] as const).map((grp) => (
                <button key={grp} type="button" aria-pressed={toolGroup === grp} onClick={() => setToolGroup(grp)}>
                  {grp}
                </button>
              ))}
            </div>
          </div>
          <div className="studio-tool-grid">
            {filteredTools.map((key) => (
              <button
                key={key}
                type="button"
                className="studio-icon-card"
                onClick={() =>
                  setSelectedSnippet(`import { AgentToolIcon } from "@auroraview/agent-ui/icons"; // <AgentToolIcon name="${key}" size={16} />`)
                }
              >
                <AgentToolIcon name={key} size={18} decorative />
                <span className="studio-icon-name">{key}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="studio-icons-group">
          <div className="studio-icons-group-head">
            <h3>49-App DCC Ecosystem Catalog ({filteredDccs.length} / {AGENT_DCC_CATALOG.length})</h3>
            <div className="studio-range-pills" role="group" aria-label="DCC category">
              {(["all", "3d", "fx", "engine", "comp", "pipeline"] as const).map((cat) => (
                <button key={cat} type="button" aria-pressed={dccCategory === cat} onClick={() => setDccCategory(cat)}>
                  {cat}
                </button>
              ))}
            </div>
          </div>
          <div className="studio-dcc-grid">
            {filteredDccs.map((entry) => {
              const hasVector = Boolean(AGENT_DCC_SVGS[entry.id]);
              return (
                <button
                  key={entry.id}
                  type="button"
                  className="studio-icon-card studio-dcc-card"
                  data-vector={hasVector ? "true" : "false"}
                  onClick={() =>
                    setSelectedSnippet(
                      hasVector
                        ? `import { AgentDccIcon } from "@auroraview/agent-ui/icons"; // <AgentDccIcon app="${entry.id}" /> (MIT workflow SVG)`
                        : `import { AgentDccIcon } from "@auroraview/agent-ui/icons"; // <AgentDccIcon app="${entry.id}" /> (monogram + customLogoResolver)`,
                    )
                  }
                >
                  <AgentDccIcon app={entry.id} size={22} decorative />
                  <div className="studio-dcc-card-text">
                    <strong>{entry.shortName}</strong>
                    <span>{entry.category} · {hasVector ? "SVG" : entry.monogram}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </section>
  );
}
