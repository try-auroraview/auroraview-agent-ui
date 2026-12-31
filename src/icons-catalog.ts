/**
 * Shared 49-app DCC catalog and normalizer compiled into both packages.
 * Zero runtime, DOM, or host dependencies;
 * zero top-level side effects so bundlers tree-shake unused symbols cleanly.
 */

export type AgentDccCategory = "3d" | "fx" | "engine" | "comp" | "pipeline";

export interface AgentDccCatalogEntry {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly category: AgentDccCategory;
  readonly monogram: string;
  readonly accent: string;
  readonly motif: string;
  readonly aliases: readonly string[];
}

type CompactRow = readonly [
  id: string,
  name: string,
  shortName: string,
  category: AgentDccCategory,
  monogram: string,
  accent: string,
  motif: string,
  aliases: string,
];

const COMPACT_ROWS: readonly CompactRow[] = [
  ["maya", "Autodesk Maya", "Maya", "3d", "MY", "#4f9aa8", "joint-rig", "autodesk maya|dcc-mcp-maya|maya-2024|maya-2025|maya-2026"],
  ["3dsmax", "Autodesk 3ds Max", "3ds Max", "3d", "MX", "#4b8ea0", "modifier-stack", "3ds max|max|autodesk 3ds max|dcc-mcp-3dsmax|3ds"],
  ["blender", "Blender", "Blender", "3d", "BL", "#c9854c", "quad-cage", "blender 4|blender 5|dcc-mcp-blender|blender foundation"],
  ["c4d", "Cinema 4D", "C4D", "3d", "C4", "#5c7fc2", "cloner-array", "cinema4d|cinema 4d|maxon c4d|dcc-mcp-c4d|cinema|maxon cinema 4d"],
  ["zbrush", "Maxon ZBrush", "ZBrush", "3d", "ZB", "#b56958", "sculpt-stroke", "zbrush|dcc-mcp-zbrush|zbrush-cua|pixologic zbrush"],
  ["motionbuilder", "MotionBuilder", "MoBu", "3d", "MB", "#5c8fb8", "mocap-skeleton", "mobu|dcc-mcp-mobu|autodesk motionbuilder"],
  ["modo", "Foundry Modo", "Modo", "3d", "MD", "#7b8a99", "subd-mesh", "modo"],
  ["cascadeur", "Cascadeur", "Cascadeur", "3d", "CS", "#5a9a9e", "physics-pose", "cascadeur"],
  ["blockbench", "Blockbench", "Blockbench", "3d", "BB", "#5f8ac4", "voxel-cube", "blockbench"],
  ["sketchup", "SketchUp", "SketchUp", "3d", "SU", "#bf6666", "arch-extrude", "sketchup"],
  ["nomad", "Nomad Sculpt", "Nomad", "3d", "NM", "#8d79b8", "clay-sphere", "nomad sculpt"],
  ["marmoset", "Marmoset Toolbag", "Toolbag", "3d", "MT", "#b86b5e", "turntable-bake", "toolbag|marmoset toolbag"],
  ["houdini", "SideFX Houdini", "Houdini", "fx", "HO", "#c97a4b", "particle-network", "sidefx houdini|dcc-mcp-houdini|houdinifx"],
  ["marvelous", "Marvelous Designer", "Marvelous", "fx", "MV", "#c2934e", "cloth-drape", "marvelous designer|dcc-mcp-marvelous-designer"],
  ["clo3d", "CLO 3D", "CLO", "fx", "CL", "#6d88a8", "garment-pattern", "clo 3d|clo"],
  ["speedtree", "SpeedTree", "SpeedTree", "fx", "ST", "#629c76", "foliage-branch", "speedtree|dcc-mcp-speedtree"],
  ["katana", "Foundry Katana", "Katana", "fx", "KT", "#b89b52", "lookdev-rig", "katana|dcc-mcp-katana"],
  ["gaffer", "Gaffer", "Gaffer", "fx", "GF", "#b36b59", "scene-graph", "gaffer"],
  ["clarisse", "Isotropix Clarisse", "Clarisse", "fx", "CR", "#5c8aa8", "scatter-layout", "clarisse"],
  ["embergen", "JangaFX EmberGen", "EmberGen", "fx", "EG", "#c7744c", "volumetric-plume", "embergen"],
  ["liquigen", "JangaFX LiquiGen", "LiquiGen", "fx", "LG", "#4e96b5", "fluid-sim", "liquigen|dcc-mcp-liquigen"],
  ["gaea", "QuadSpinner Gaea", "Gaea", "fx", "GA", "#7b9468", "terrain-ridge", "gaea|gaeaea"],
  ["unreal", "Unreal Engine", "Unreal", "engine", "UE", "#6f86b8", "stage-clapper", "ue|ue5|unreal engine|dcc-mcp-unreal|unrealeditor"],
  ["unity", "Unity Editor", "Unity", "engine", "UN", "#8891a0", "iso-axes", "unity|unity3d|dcc-mcp-unity"],
  ["godot", "Godot Engine", "Godot", "engine", "GD", "#5f8dc4", "scene-tree", "godot|godot engine|dcc-mcp-godot"],
  ["o3de", "Open 3D Engine", "O3DE", "engine", "O3", "#6e87a8", "gem-engine", "o3de"],
  ["omniverse", "NVIDIA Omniverse", "Omniverse", "engine", "OV", "#6da15e", "usd-nucleus", "nvidia omniverse"],
  ["touchdesigner", "TouchDesigner", "TD", "engine", "TD", "#5a9a94", "realtime-ops", "touchdesigner|dcc-mcp-touchdesigner"],
  ["wwise", "Audiokinetic Wwise", "Wwise", "engine", "WW", "#7b78b8", "audio-bus", "wwise"],
  ["tiled", "Tiled Map Editor", "Tiled", "engine", "TL", "#6a88b5", "tile-grid", "tiled"],
  ["nuke", "Foundry Nuke", "Nuke", "comp", "NK", "#bfa04d", "comp-stack", "nuke|dcc-mcp-nuke|nukex"],
  ["body-paint", "DCC Buddy Paint", "BodyPaint", "comp", "BP", "#4fa8c4", "uv-brush-3d", "bodypaint|dcc-buddy-paint|dcc body painter|dcc buddy paint"],
  ["substance-painter", "Adobe Substance 3D Painter", "Substance Painter", "comp", "SP", "#629c76", "material-brush", "substance painter|substance 3d painter|substance|substance3d_painter|substance3dpainter|painter"],
  ["substance-designer", "Substance 3D Designer", "Substance Designer", "comp", "SD", "#c2864e", "pbr-graph", "substance designer|substance 3d designer|substance3d_designer|substance3ddesigner"],
  ["material-maker", "Material Maker", "MatMaker", "comp", "MM", "#6d93a8", "shader-nodes", "material maker|materialmaker"],
  ["mari", "Foundry Mari", "Mari", "comp", "MR", "#b8745e", "udim-paint", "mari"],
  ["photoshop", "Adobe Photoshop", "Photoshop", "comp", "PS", "#4e8bc4", "layer-canvas", "adobe photoshop|dcc-mcp-photoshop|ps"],
  ["after-effects", "Adobe After Effects", "After Effects", "comp", "AE", "#8070bd", "motion-keyframe", "after effects|ae|aftereffects"],
  ["premiere", "Adobe Premiere Pro", "Premiere", "comp", "PR", "#886ab8", "edit-track", "premiere pro|premiere|pr|adobe premiere"],
  ["illustrator", "Adobe Illustrator", "Illustrator", "comp", "AI", "#c4844a", "bezier-pen", "illustrator|ai"],
  ["davinci", "DaVinci Resolve", "Resolve", "comp", "DR", "#5f91b8", "color-wheels", "davinci resolve|resolve"],
  ["krita", "Krita", "Krita", "comp", "KR", "#8a75b8", "digital-nib", "krita"],
  ["gimp", "GIMP", "GIMP", "comp", "GP", "#7c8491", "raster-edit", "gimp"],
  ["comfyui", "ComfyUI", "ComfyUI", "pipeline", "CF", "#6a91b8", "diffusion-flow", "comfy|comfyui"],
  ["shotgrid", "Flow Production Tracking", "ShotGrid", "pipeline", "SG", "#5c92b0", "shot-tracker", "fpt|shotgun|flow production tracking|dcc-mcp-shotgrid"],
  ["renderdoc", "RenderDoc", "RenderDoc", "pipeline", "RD", "#629c7c", "frame-lens", "renderdoc"],
  ["freecad", "FreeCAD", "FreeCAD", "pipeline", "FC", "#5f88b8", "cad-gear", "freecad"],
  ["openusd", "OpenUSD", "OpenUSD", "pipeline", "US", "#4f8fb8", "usd-stage", "usd|dcc-mcp-openusd"],
  ["rhino", "Rhino 3D", "Rhino", "pipeline", "RH", "#7f8c9c", "nurbs-surface", "rhinoceros|rhino 3d"],
];

export const AGENT_DCC_CATALOG: readonly AgentDccCatalogEntry[] = /*#__PURE__*/ COMPACT_ROWS.map(
  ([id, name, shortName, category, monogram, accent, motif, aliases]) => ({
    id,
    name,
    shortName,
    category,
    monogram,
    accent,
    motif,
    aliases: aliases ? aliases.split("|") : [],
  }),
);

let cachedIndex: { exact: Map<string, AgentDccCatalogEntry>; subs: string[] } | undefined;

function getIndex() {
  if (cachedIndex) return cachedIndex;
  const exact = new Map<string, AgentDccCatalogEntry>();
  for (const entry of AGENT_DCC_CATALOG) {
    for (const token of [entry.id, entry.name, entry.shortName, ...entry.aliases]) {
      const clean = token.toLowerCase().trim();
      if (clean && !exact.has(clean)) exact.set(clean, entry);
    }
  }
  const subs = Array.from(exact.keys()).filter(token => token.length >= 3).sort((a, b) => b.length - a.length);
  cachedIndex = { exact, subs };
  return cachedIndex;
}

function cleanKey(raw: string | null | undefined): string {
  return String(raw ?? "").toLowerCase().trim().replace(/^@+/, "").replace(/^dcc-target:/, "").replace(/^local-/, "").trim();
}

/** Exact host-id resolution (strips version suffixes like `maya-2025`). */
export function exactDccKey(raw?: string | null): string | undefined {
  const s = cleanKey(raw);
  if (!s) return undefined;
  const { exact } = getIndex();
  return (exact.get(s) ?? exact.get(s.replace(/[-_\s]+\d+(?:\.\d+)*$/, "")))?.id;
}

/** Normalizes any DCC display label, alias, or adapter slug into its canonical catalog ID. */
export function normalizeDccKey(raw?: string | null): string {
  const s = cleanKey(raw);
  if (!s) return "dcc";
  const exact = exactDccKey(s);
  if (exact) return exact;
  const { subs, exact: entries } = getIndex();
  for (const token of subs) {
    if (s.includes(token)) return entries.get(token)!.id;
  }
  return s;
}

/** Looks up canonical metadata for a DCC host or alias. */
export function resolveDccMeta(raw?: string | null): AgentDccCatalogEntry | undefined {
  return getIndex().exact.get(normalizeDccKey(raw));
}
