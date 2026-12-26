import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mount } from "./dom.mjs";
import {
  AGENT_BRAND_SVGS,
  AGENT_DCC_CATALOG,
  AGENT_DCC_SVGS,
  AGENT_TOOL_SVGS,
  AgentBrandMark,
  AgentDccIcon,
  AgentToolIcon,
  exactDccKey,
  normalizeDccKey,
  resolveDccMeta,
} from "../dist/icons.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("49-app DCC catalog normalizes versions, aliases, targets, and BodyPaint", () => {
  assert.equal(AGENT_DCC_CATALOG.length, 49);
  assert.equal(exactDccKey("maya-2025"), "maya");
  assert.equal(exactDccKey("dcc-target:SideFX Houdini"), "houdini");
  assert.equal(normalizeDccKey("BodyPaint"), "body-paint");
  assert.equal(normalizeDccKey("DCC Body Painter"), "body-paint");
  assert.equal(normalizeDccKey("Adobe Substance 3D Designer 14.0"), "substance-designer");
  assert.equal(normalizeDccKey("Flow Production Tracking"), "shotgrid");
  assert.equal(normalizeDccKey("@ue5"), "unreal");
  assert.equal(resolveDccMeta("body-paint")?.monogram, "BP");
  assert.equal(resolveDccMeta("maya")?.category, "3d");
});

test("AgentBrandMark, AgentToolIcon, and AgentDccIcon render accessible SVGs and fallbacks", () => {
  const brand = mount(AgentBrandMark, { name: "dcc-buddy-lockup-dark", height: 24 });
  const brandSvg = brand.container.querySelector("svg");
  assert.equal(brandSvg.getAttribute("role"), "img");
  assert.equal(brandSvg.getAttribute("aria-label"), "DCC Buddy");
  assert.ok(Number(brandSvg.getAttribute("width")) > 90, "wide lockup preserves aspect ratio");

  const tool = mount(AgentToolIcon, { name: "monitor-wall", size: 18 });
  const toolSvg = tool.container.querySelector("svg");
  assert.equal(toolSvg.getAttribute("width"), "18");
  assert.equal(toolSvg.getAttribute("stroke-width"), "1.5");

  // DCC with dedicated original workflow SVG
  const maya = mount(AgentDccIcon, { app: "Maya 2025", size: 22 });
  assert.equal(maya.container.querySelector("[data-dcc-id='maya']").getAttribute("role"), "img");
  assert.ok(maya.container.querySelector("svg"), "Maya renders workflow SVG");

  // DCC falling back to crisp monogram tile
  const modo = mount(AgentDccIcon, { app: "Foundry Modo", size: 22 });
  assert.equal(modo.container.querySelector("[data-dcc-id='modo']").textContent, "MD");

  // Custom vendor logo resolver hook (host-owned authorized asset injection)
  const custom = mount(AgentDccIcon, {
    app: "maya",
    size: 20,
    customLogoResolver: (id) => (id === "maya" ? "/host-logos/maya.svg" : undefined),
  });
  assert.equal(custom.container.querySelector("img").getAttribute("src"), "/host-logos/maya.svg");
});

test("standalone @auroraview/icons package stays synchronized 1:1 with @auroraview/agent-ui/icons", async () => {
  const pkgCatalog = await import("../packages/icons/dist/catalog.js");
  assert.equal(pkgCatalog.DCC_ICON_CATALOG.length, AGENT_DCC_CATALOG.length);
  assert.deepEqual(
    pkgCatalog.DCC_ICON_CATALOG.map((e) => e.id),
    AGENT_DCC_CATALOG.map((e) => e.id),
  );

  const manifestPath = path.join(ROOT, "packages/icons/dist/manifest.json");
  assert.ok(existsSync(manifestPath), "packages/icons/dist/manifest.json must be built");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.license, "MIT");
  assert.deepEqual(manifest.brand.map((b) => b.id), Object.keys(AGENT_BRAND_SVGS));
  assert.deepEqual(manifest.ui.map((u) => u.id), Object.keys(AGENT_TOOL_SVGS));
  assert.deepEqual(manifest.dcc.map((d) => d.id), Object.keys(AGENT_DCC_SVGS));
});
