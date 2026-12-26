/**
 * Builds @auroraview/icons from single-source-of-truth SVG definitions:
 *   - dist/{brand,ui,dcc}/*.js + *.d.ts (tree-shakable React 19 ESM modules)
 *   - dist/catalog.js + dist/catalog.d.ts (zero-React 49-app DCC normalizer)
 *   - dist/dynamic.js + dist/dynamic.d.ts (on-demand import() lazy icon components)
 *   - dist/svg/{brand,ui,dcc}/*.svg (raw SVGs for Rust BodyPaint / Qt / Python)
 *   - dist/sprite.svg + dist/manifest.json (SHA-256 inventory)
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DCC_ICON_CATALOG } from "../source/catalog.mjs";
import { BRAND_ICONS, DCC_WORKFLOW_ICONS, UI_ICONS } from "../source/icons.mjs";

const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(PKG_ROOT, "dist");

function toPascal(slug) {
  const parts = slug.split(/[^a-zA-Z0-9]+/).filter(Boolean);
  const joined = parts.map((p) => p[0].toUpperCase() + p.slice(1)).join("");
  return /^\d/.test(joined) ? `Dcc${joined}` : joined;
}

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

function makeRawSvg(spec) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${spec.viewBox}" width="24" height="24" role="img" aria-label="${spec.title}"><title>${spec.title}</title>${spec.body}</svg>\n`;
}

function makeReactComponentModule(exportName, spec) {
  const bodyJson = JSON.stringify(spec.body);
  const titleJson = JSON.stringify(spec.title);
  const viewBoxJson = JSON.stringify(spec.viewBox);
  const js = `import { jsx } from "react/jsx-runtime";
export function ${exportName}({ size = 16, width, height, title = ${titleJson}, decorative = false, style, ...rest } = {}) {
  const resolvedW = width ?? size;
  const resolvedH = height ?? size;
  return jsx("svg", {
    viewBox: ${viewBoxJson},
    width: resolvedW,
    height: resolvedH,
    role: decorative ? undefined : "img",
    "aria-hidden": decorative ? true : undefined,
    "aria-label": decorative ? undefined : title,
    style: { display: "inline-block", flexShrink: 0, ...style },
    dangerouslySetInnerHTML: { __html: ${bodyJson} },
    ...rest,
  });
}
export default ${exportName};
`;
  const dts = `import type { SVGProps } from "react";
export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  size?: number | string;
  title?: string;
  decorative?: boolean;
}
export declare function ${exportName}(props?: IconProps): React.JSX.Element;
export default ${exportName};
`;
  return { js, dts };
}

rmSync(DIST, { recursive: true, force: true });
for (const dir of ["brand", "ui", "dcc", "svg/brand", "svg/ui", "svg/dcc"]) {
  mkdirSync(path.join(DIST, dir), { recursive: true });
}

const manifest = {
  schema: "auroraview.icons/v1",
  license: "MIT",
  generatedAt: new Date().toISOString().slice(0, 10),
  counts: { brand: 0, ui: 0, dccWorkflow: 0, dccCatalog: DCC_ICON_CATALOG.length },
  brand: [],
  ui: [],
  dcc: [],
};
const symbols = [];

function emitGroup(kind, map, suffix) {
  const barrelJs = [];
  const barrelDts = [];
  for (const [slug, spec] of Object.entries(map)) {
    const exportName = `${toPascal(slug)}${suffix}`;
    const { js, dts } = makeReactComponentModule(exportName, spec);
    writeFileSync(path.join(DIST, kind, `${slug}.js`), js);
    writeFileSync(path.join(DIST, kind, `${slug}.d.ts`), dts);

    const rawSvg = makeRawSvg(spec);
    writeFileSync(path.join(DIST, "svg", kind, `${slug}.svg`), rawSvg);

    symbols.push(`<symbol id="${kind}-${slug}" viewBox="${spec.viewBox}">${spec.body}</symbol>`);
    manifest[kind].push({
      id: slug,
      exportName,
      title: spec.title,
      ...(spec.group ? { group: spec.group } : {}),
      ...(spec.accent ? { accent: spec.accent } : {}),
      viewBox: spec.viewBox,
      svgPath: `svg/${kind}/${slug}.svg`,
      bytes: Buffer.byteLength(rawSvg, "utf8"),
      sha256: sha256(rawSvg),
    });

    barrelJs.push(`export { ${exportName} } from "./${slug}.js";`);
    barrelDts.push(`export { ${exportName}, type IconProps } from "./${slug}.js";`);
  }
  writeFileSync(path.join(DIST, kind, "index.js"), `${barrelJs.join("\n")}\n`);
  writeFileSync(path.join(DIST, kind, "index.d.ts"), `${barrelDts.join("\n")}\n`);
}

emitGroup("brand", BRAND_ICONS, "");
emitGroup("ui", UI_ICONS, "Icon");
emitGroup("dcc", DCC_WORKFLOW_ICONS, "Icon");
manifest.counts.brand = Object.keys(BRAND_ICONS).length;
manifest.counts.ui = Object.keys(UI_ICONS).length;
manifest.counts.dccWorkflow = Object.keys(DCC_WORKFLOW_ICONS).length;

// Build zero-React compact catalog module (zero top-level side effects)
const compactRows = DCC_ICON_CATALOG.map((e) => [e.id, e.name, e.shortName, e.category, e.monogram, e.accent, e.motif, (e.aliases ?? []).join("|")]);
const catalogJs = `const COMPACT_ROWS = ${JSON.stringify(compactRows)};
export const DCC_ICON_CATALOG = /*#__PURE__*/ COMPACT_ROWS.map(([id, name, shortName, category, monogram, accent, motif, aliases]) => ({
  id, name, shortName, category, monogram, accent, motif, aliases: aliases ? aliases.split("|") : [],
}));
export const DCC_WORKFLOW_ICON_IDS = /*#__PURE__*/ new Set(${JSON.stringify(Object.keys(DCC_WORKFLOW_ICONS))});

function cleanKey(raw) {
  return String(raw ?? "").toLowerCase().trim().replace(/^@+/, "").replace(/^dcc-target:/, "").trim();
}

let cachedIndex = null;
function getIndex() {
  if (cachedIndex) return cachedIndex;
  const rules = [];
  const subs = [];
  const byId = new Map();
  for (const entry of DCC_ICON_CATALOG) {
    byId.set(entry.id, entry);
    const exact = new Set([entry.id, entry.name.toLowerCase(), entry.shortName.toLowerCase()]);
    for (const token of [entry.id, entry.name, entry.shortName, ...entry.aliases]) {
      const clean = token.toLowerCase().trim();
      if (!clean) continue;
      exact.add(clean);
      if (clean.length >= 3) subs.push({ id: entry.id, token: clean });
    }
    rules.push({ id: entry.id, exact });
  }
  subs.sort((a, b) => b.token.length - a.token.length);
  cachedIndex = { rules, subs, byId };
  return cachedIndex;
}

export function exactDccKey(raw) {
  const s = cleanKey(raw);
  if (!s) return undefined;
  const { rules } = getIndex();
  for (const rule of rules) if (rule.exact.has(s)) return rule.id;
  const stripped = s.replace(/[-_\\s]+\\d+(?:\\.\\d+)*$/, "");
  if (stripped !== s) {
    for (const rule of rules) if (rule.exact.has(stripped)) return rule.id;
  }
  return undefined;
}

export function normalizeDccKey(raw) {
  const s = cleanKey(raw);
  if (!s) return "dcc";
  const exact = exactDccKey(s);
  if (exact) return exact;
  for (const pair of getIndex().subs) {
    if (s.includes(pair.token)) return pair.id;
  }
  return s;
}

export function resolveDccMeta(raw) {
  return getIndex().byId.get(normalizeDccKey(raw));
}
`;
const catalogDts = `export type DccIconCategory = "3d" | "fx" | "engine" | "comp" | "pipeline";
export interface DccIconEntry {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly category: DccIconCategory;
  readonly monogram: string;
  readonly accent: string;
  readonly motif: string;
  readonly aliases: readonly string[];
}
export declare const DCC_ICON_CATALOG: readonly DccIconEntry[];
export declare const DCC_WORKFLOW_ICON_IDS: ReadonlySet<string>;
export declare function exactDccKey(raw?: string | null): string | undefined;
export declare function normalizeDccKey(raw?: string | null): string;
export declare function resolveDccMeta(raw?: string | null): DccIconEntry | undefined;
`;
writeFileSync(path.join(DIST, "catalog.js"), catalogJs);
writeFileSync(path.join(DIST, "catalog.d.ts"), catalogDts);

// Build dynamic lazy loader with per-icon chunk imports + in-memory cache
const brandLoaders = Object.keys(BRAND_ICONS).map((k) => `  ${JSON.stringify(k)}: () => import("./brand/${k}.js").then((m) => m.default)`).join(",\n");
const uiLoaders = Object.keys(UI_ICONS).map((k) => `  ${JSON.stringify(k)}: () => import("./ui/${k}.js").then((m) => m.default)`).join(",\n");
const dccLoaders = Object.keys(DCC_WORKFLOW_ICONS).map((k) => `  ${JSON.stringify(k)}: () => import("./dcc/${k}.js").then((m) => m.default)`).join(",\n");

const dynamicJs = `import { useEffect, useState } from "react";
import { jsx } from "react/jsx-runtime";
import { normalizeDccKey, resolveDccMeta } from "./catalog.js";

const BRAND_LOADERS = {\n${brandLoaders}\n};
const UI_LOADERS = {\n${uiLoaders}\n};
const DCC_LOADERS = {\n${dccLoaders}\n};
const CACHE = new Map();

function useLazyIcon(cacheKey, loader) {
  const [Comp, setComp] = useState(() => CACHE.get(cacheKey) ?? null);
  useEffect(() => {
    if (!loader) { setComp(null); return; }
    const hit = CACHE.get(cacheKey);
    if (hit) { setComp(() => hit); return; }
    let cancelled = false;
    loader().then((Loaded) => {
      CACHE.set(cacheKey, Loaded);
      if (!cancelled) setComp(() => Loaded);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [cacheKey, loader]);
  return Comp;
}

export function BrandIcon({ name, size = 20, className, style, title, decorative = false }) {
  const Comp = useLazyIcon("brand:" + name, BRAND_LOADERS[name]);
  if (!Comp) return jsx("span", { style: { display: "inline-block", width: size, height: size, ...style }, className, "aria-hidden": true });
  return jsx(Comp, { size, className, style, title, decorative });
}

export function ToolIcon({ name, size = 16, className, style, title, decorative = false }) {
  const Comp = useLazyIcon("ui:" + name, UI_LOADERS[name]);
  if (!Comp) return jsx("span", { style: { display: "inline-block", width: size, height: size, ...style }, className, "aria-hidden": true });
  return jsx(Comp, { size, className, style, title, decorative });
}

export function DccIcon({ app, size = 18, className, style, customLogoResolver, decorative = false }) {
  const key = normalizeDccKey(app);
  const meta = resolveDccMeta(key);
  const customUrl = customLogoResolver?.(key, meta);
  const Comp = useLazyIcon("dcc:" + key, customUrl ? undefined : DCC_LOADERS[key]);
  const radius = Math.max(4, Math.round(size * 0.24));
  const accent = meta?.accent ?? "#7da2d6";
  const label = meta?.name ?? app ?? "DCC";
  if (customUrl) {
    return jsx("span", {
      className,
      title: decorative ? undefined : label,
      style: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: size, height: size, borderRadius: radius, overflow: "hidden", flexShrink: 0, ...style },
      children: jsx("img", { src: customUrl, alt: decorative ? "" : label, width: size, height: size, style: { width: "100%", height: "100%", objectFit: "contain" } }),
    });
  }
  if (Comp) {
    return jsx("span", {
      className,
      title: decorative ? undefined : label,
      style: { display: "inline-flex", alignItems: "center", justifyContent: "center", width: size, height: size, borderRadius: radius, color: accent, background: "color-mix(in srgb, " + accent + " 14%, transparent)", border: "1px solid color-mix(in srgb, " + accent + " 28%, transparent)", flexShrink: 0, ...style },
      children: jsx(Comp, { size: Math.round(size * 0.72), decorative: true }),
    });
  }
  const mono = meta?.monogram ?? String(app || "DC").slice(0, 2).toUpperCase();
  return jsx("span", {
    className,
    role: decorative ? undefined : "img",
    "aria-label": decorative ? undefined : label,
    "aria-hidden": decorative ? true : undefined,
    title: decorative ? undefined : label,
    style: { display: "inline-grid", placeItems: "center", width: size, height: size, borderRadius: radius, fontSize: Math.max(8, Math.round(size * 0.44)), fontWeight: 650, letterSpacing: "-0.03em", color: accent, background: "color-mix(in srgb, " + accent + " 14%, transparent)", border: "1px solid color-mix(in srgb, " + accent + " 28%, transparent)", flexShrink: 0, ...style },
    children: mono,
  });
}
`;
const dynamicDts = `import type { CSSProperties } from "react";
import type { DccIconEntry } from "./catalog.js";
export type BrandIconName = ${Object.keys(BRAND_ICONS).map((k) => JSON.stringify(k)).join(" | ")};
export type ToolIconName = ${Object.keys(UI_ICONS).map((k) => JSON.stringify(k)).join(" | ")};
export interface BrandIconProps { name: BrandIconName; size?: number; className?: string; style?: CSSProperties; title?: string; decorative?: boolean; }
export interface ToolIconProps { name: ToolIconName; size?: number; className?: string; style?: CSSProperties; title?: string; decorative?: boolean; }
export interface DccIconProps { app: string; size?: number; className?: string; style?: CSSProperties; customLogoResolver?: (id: string, meta?: DccIconEntry) => string | undefined; decorative?: boolean; }
export declare function BrandIcon(props: BrandIconProps): React.JSX.Element;
export declare function ToolIcon(props: ToolIconProps): React.JSX.Element;
export declare function DccIcon(props: DccIconProps): React.JSX.Element;
`;
writeFileSync(path.join(DIST, "dynamic.js"), dynamicJs);
writeFileSync(path.join(DIST, "dynamic.d.ts"), dynamicDts);

// Root barrel
writeFileSync(path.join(DIST, "index.js"), `export * from "./catalog.js";\nexport * from "./dynamic.js";\nexport * from "./brand/index.js";\nexport * from "./ui/index.js";\nexport * from "./dcc/index.js";\n`);
writeFileSync(path.join(DIST, "index.d.ts"), `export * from "./catalog.js";\nexport * from "./dynamic.js";\nexport * from "./brand/index.js";\nexport * from "./ui/index.js";\nexport * from "./dcc/index.js";\n`);

// Sprite & manifest for Rust BodyPaint / Qt / Docs
const sprite = `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n${symbols.join("\n")}\n</svg>\n`;
writeFileSync(path.join(DIST, "sprite.svg"), sprite);
writeFileSync(path.join(DIST, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

if (process.argv.includes("--verify")) {
  assert.equal(manifest.counts.brand, 8);
  assert.equal(manifest.counts.ui, 36);
  assert.equal(manifest.counts.dccWorkflow, 24);
  assert.equal(manifest.counts.dccCatalog, 49);
}

console.log(
  `Built @auroraview/icons: ${manifest.counts.brand} brand, ${manifest.counts.ui} ui, ${manifest.counts.dccWorkflow} dcc workflow (${manifest.counts.dccCatalog} catalog entries), sprite ${(Buffer.byteLength(sprite) / 1024).toFixed(1)} KB`,
);
