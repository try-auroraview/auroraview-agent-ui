/** Compile the same catalog, host adapters and artwork that Agent UI consumes. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = path.resolve(root, "dist");
assert.equal(path.dirname(dist), path.resolve(root));
rmSync(dist, { recursive: true, force: true });
execFileSync(process.execPath, [
  path.resolve(root, "../../node_modules/typescript/bin/tsc"), "-p", path.join(root, "tsconfig.json"),
], { stdio: "inherit" });

const { AGENT_DCC_CATALOG: catalog } = await import("../dist/icons-catalog.js");
const { AGENT_BRAND_SVGS: brand, AGENT_DCC_SVGS: dcc, AGENT_TOOL_SVGS: ui } = await import("../dist/icons-data.js");
const artwork = JSON.parse(readFileSync(path.join(root, "artwork.lock.json"), "utf8"));
for (const [name, digest] of Object.entries(artwork.outputs)) {
  assert.equal(createHash("sha256").update(brand[name].body).digest("hex"), digest, "Artwork drift: " + name);
}
// Consumers get only the per-icon modules, never a second table of all SVGs.
for (const ext of ["js", "d.ts"]) unlinkSync(path.join(dist, "icons-data." + ext));

function write(file, content) {
  const target = path.join(dist, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content + "\n");
}

function exportName(kind, slug) {
  const joined = slug.split("-").map(part => part[0].toUpperCase() + part.slice(1)).join("");
  return (/^\d/.test(joined) ? "Dcc" : "") + joined + (kind === "brand" ? "" : "Icon");
}

const stroke = ' fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
const reactStroke = 'fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round",';
const names = new Set();
const symbols = [];
const manifest = {
  schema: "auroraview.icons/v1",
  license: "MIT",
  artwork: { source: artwork.source, version: artwork.version, revision: artwork.revision },
  catalog,
  counts: { brand: Object.keys(brand).length, ui: Object.keys(ui).length,
    dccWorkflow: Object.keys(dcc).length, dccCatalog: catalog.length },
  brand: [], ui: [], dcc: [],
};

write("props.d.ts", `import type { SVGProps } from "react";
export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "children" | "dangerouslySetInnerHTML"> {
  size?: number | string;
  title?: string;
  decorative?: boolean;
}`);

function emitIcon(kind, id, spec) {
  const name = exportName(kind, id);
  assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert(!names.has(name), "Duplicate export " + name);
  names.add(name);
  const [, , width, height] = spec.viewBox.split(" ").map(Number);
  const aspect = width / height;
  const attributes = `viewBox="${spec.viewBox}"${kind === "brand" ? "" : stroke}`;
  const title = spec.title.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" ${attributes} width="${Math.round(24 * aspect)}" height="24" role="img" aria-label="${title}"><title>${title}</title>${spec.body}</svg>`;
  const svgPath = `svg/${kind}/${id}.svg`;
  write(svgPath, svg);
  symbols.push(`<symbol id="${kind}-${id}" ${attributes}>${spec.body}</symbol>`);
  const accent = kind === "dcc" && catalog.find(entry => entry.id === id)?.accent;
  manifest[kind].push({
    id, exportName: name, title: spec.title, group: spec.group, ...(accent && { accent }),
    viewBox: spec.viewBox, svgPath, bytes: Buffer.byteLength(svg + "\n"),
    sha256: createHash("sha256").update(svg + "\n").digest("hex"),
  });
  const defaultWidth = aspect === 1 ? "size" : `(typeof h === "number" ? Math.round(h * ${aspect}) : "auto")`;
  write(`${kind}/${id}.js`, `import { jsx } from "react/jsx-runtime";
export function ${name}({ size = 16, width, height, title = ${JSON.stringify(spec.title)}, decorative = false, style, ...rest } = {}) {
  const h = height ?? size;
  return jsx("svg", {
    ${kind === "brand" ? "" : reactStroke}
    ...rest, viewBox: ${JSON.stringify(spec.viewBox)}, width: width ?? ${defaultWidth}, height: h,
    role: decorative ? undefined : "img",
    "aria-hidden": decorative || undefined, "aria-label": decorative ? undefined : title,
    style: { display: "inline-block", flexShrink: 0, ...style },
    dangerouslySetInnerHTML: { __html: ${JSON.stringify(spec.body)} },
  });
}
export default ${name};`);
  write(`${kind}/${id}.d.ts`, `import type { IconProps } from "../props.js";
export type { IconProps };
export declare function ${name}(props?: IconProps): React.JSX.Element;
export default ${name};`);
  return `export { ${name} } from "./${id}.js";`;
}

for (const [kind, map] of Object.entries({ brand, ui, dcc })) {
  const barrel = Object.entries(map).map(([id, spec]) => emitIcon(kind, id, spec)).join("\n");
  write(`${kind}/index.js`, barrel);
  write(`${kind}/index.d.ts`, 'export type { IconProps } from "../props.js";\n' + barrel);
}

const exportsLine = 'export { AGENT_DCC_CATALOG as DCC_ICON_CATALOG, exactDccKey, normalizeDccKey, resolveDccMeta } from "./icons-catalog.js";';
write("catalog.js", `${exportsLine}
export const DCC_WORKFLOW_ICON_IDS = /*#__PURE__*/ new Set(${JSON.stringify(Object.keys(dcc))});`);
write("catalog.d.ts", `${exportsLine}
export type { AgentDccCategory as DccIconCategory, AgentDccCatalogEntry as DccIconEntry } from "./icons-catalog.js";
export declare const DCC_WORKFLOW_ICON_IDS: ReadonlySet<string>;`);

function loaders(kind, icons) {
  return Object.keys(icons).map(id => `  "${id}": () => import("./${kind}/${id}.js")`).join(",\n");
}

write("dynamic.js", `"use client";
import { useEffect, useReducer } from "react";
import { jsx } from "react/jsx-runtime";
import { DccIconFrame, useDccIcon } from "./host-icon.js";
export { AgentHostIcon, AgentIconProvider } from "./host-icon.js";

const brand = {\n${loaders("brand", brand)}\n};
const ui = {\n${loaders("ui", ui)}\n};
const dcc = {\n${loaders("dcc", dcc)}\n};
const cache = new Map();

function useIcon(loaders, key) {
  const loader = Object.hasOwn(loaders, key) ? loaders[key] : undefined;
  const [, refresh] = useReducer(n => n + 1, 0);
  const component = cache.get(loader);
  useEffect(() => {
    if (!loader || component) return;
    let active = true;
    loader().then(module => {
      cache.set(loader, module.default);
      if (active) refresh();
    }).catch(() => {});
    return () => { active = false; };
  }, [loader, component]);
  return component;
}

function lazyMark(loaders, defaultSize) {
  return function Mark({ name, size = defaultSize, ...props }) {
    const Component = useIcon(loaders, name);
    if (Component) return jsx(Component, { ...props, size });
    return jsx("span", { className: props.className, "aria-hidden": true,
      style: { display: "inline-block", width: size, height: size, ...props.style } });
  };
}
export const BrandIcon = lazyMark(brand, 20);
export const ToolIcon = lazyMark(ui, 16);
export function DccIcon({ size = 18, ...props }) {
  const identity = useDccIcon(props);
  const Component = useIcon(dcc, identity.mark ? "" : identity.key);
  return jsx(DccIconFrame, { ...props, identity, size,
    children: Component ? jsx(Component, { size: props.bare ? size : Math.round(size * 0.72), decorative: true }) : undefined });
}`);

const union = icons => Object.keys(icons).map(id => JSON.stringify(id)).join(" | ");
write("dynamic.d.ts", `import type { IconProps } from "./props.js";
import type { AgentDccIconProps as DccIconProps } from "./host-icon.js";
export type { DccIconProps };
export { AgentHostIcon, AgentIconProvider, type AgentHostIconProps, type AgentIconProviderProps } from "./host-icon.js";
export type BrandIconName = ${union(brand)};
export type ToolIconName = ${union(ui)};
export interface BrandIconProps extends IconProps { name: BrandIconName; }
export interface ToolIconProps extends IconProps { name: ToolIconName; }
export declare function BrandIcon(props: BrandIconProps): React.JSX.Element;
export declare function ToolIcon(props: ToolIconProps): React.JSX.Element;
export declare function DccIcon(props: DccIconProps): React.JSX.Element;`);

const barrel = ["catalog", "icon-pack", "dynamic", "brand/index", "ui/index", "dcc/index"]
  .map(name => `export * from "./${name}.js";`).join("\n");
write("index.js", barrel);
write("index.d.ts", barrel);
write("sprite.svg", `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">\n${symbols.join("\n")}\n</svg>`);
write("manifest.json", JSON.stringify(manifest, null, 2));
if (process.argv.includes("--verify")) {
  assert.deepEqual(manifest.counts, { brand: 8, ui: 43, dccWorkflow: 24, dccCatalog: 49 });
  for (const icon of manifest.dcc) assert(icon.accent, "Missing catalog entry for " + icon.id);
}
console.log("Built @auroraview/icons", manifest.counts);
