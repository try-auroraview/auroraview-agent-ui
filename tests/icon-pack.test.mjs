import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { act, createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AgentDccIcon, AgentHostIcon, AgentIconProvider, AGENT_BRAND_SVGS, AGENT_TOOL_SVGS,
  AGENT_DCC_SVGS, AGENT_DCC_CATALOG, exactDccKey } from "@auroraview/agent-ui/icons";
import { AGENT_HOST_ICON_SCHEMA, createAgentHostIconResolver } from "@auroraview/agent-ui/icon-pack";
import { mount, window } from "./dom.mjs";

const icon = { id: "maya", kind: "dcc", label: "Maya", file: "dcc/maya.svg", sha256: "b".repeat(64) };
const pack = { schema: AGENT_HOST_ICON_SCHEMA, version: "1", icons: [icon,
  { ...icon, id: "painter", kind: "agent", aliases: ["paint-tool"], label: "Painter", file: "agent/painter.png" }] };
const urlFor = entry => "/assets/" + entry.file;
const dist = new URL("../packages/icons/dist/", import.meta.url);
const digest = body => createHash("sha256").update(body).digest("hex");

test("one registry supplies every vector, actual SVG body, symbol, export, alias and digest", async () => {
  const { DCC_ICON_CATALOG, exactDccKey: standaloneExact } = await import("../packages/icons/dist/catalog.js");
  const manifest = JSON.parse(readFileSync(new URL("manifest.json", dist)));
  const sprite = readFileSync(new URL("sprite.svg", dist), "utf8");
  assert.deepEqual(DCC_ICON_CATALOG, AGENT_DCC_CATALOG);
  for (const [kind, source] of Object.entries({ brand: AGENT_BRAND_SVGS, ui: AGENT_TOOL_SVGS, dcc: AGENT_DCC_SVGS })) {
    for (const entry of manifest[kind]) {
      const spec = source[entry.id];
      const svg = readFileSync(new URL(entry.svgPath, dist), "utf8");
      assert.equal(digest(svg), entry.sha256);
      assert.equal(entry.bytes, Buffer.byteLength(svg));
      assert.ok(svg.includes(spec.body));
      assert.ok(sprite.includes(spec.body + "</symbol>"));
      const mod = await import(new URL(kind + "/" + entry.id + ".js", dist));
      assert.equal(mod.default, mod[entry.exportName]);
      const html = renderToStaticMarkup(h(mod.default, { size: 24 }));
      assert.ok(html.includes(spec.body));
      if (kind !== "brand") {
        assert.match(svg, /stroke-width="1.5"/);
        assert.match(html, /stroke-width="1.5"/);
      }
      if (entry.id.includes("lockup")) {
        assert.match(html, /width="105"/);
        assert.match(svg, /width="105"/);
      }
    }
  }
  const lock = JSON.parse(readFileSync(new URL("../artwork.lock.json", dist)));
  for (const [id, expected] of Object.entries(lock.outputs)) assert.equal(digest(AGENT_BRAND_SVGS[id].body), expected);
  for (const [raw, canonical] of Object.entries({ "substance3d_designer": "substance-designer",
    substance3dpainter: "substance-painter", "local-HoudiniFX-02": "houdini", "local-NukeX_03": "nuke",
    "ZBrush-CUA-01": "zbrush", "dcc-target:ue5": "unreal" })) {
    assert.equal(exactDccKey(raw), canonical);
    assert.equal(standaloneExact(raw), canonical);
  }
});

test("private packs match exact identities only and keep agent and DCC namespaces distinct", async () => {
  const { createAgentHostIconResolver: standalone } = await import("../packages/icons/dist/icon-pack.js");
  for (const build of [createAgentHostIconResolver, standalone]) {
    const resolve = build(pack, urlFor);
    assert.equal(resolve("dcc", "@Maya 2026").src, "/assets/dcc/maya.svg");
    assert.equal(resolve("agent", "local-paint_tool-08").src, "/assets/agent/painter.png");
    assert.equal(resolve("dcc", "paint-tool"), undefined);
    assert.equal(resolve("agent", "maya"), undefined);
    assert.equal(resolve("dcc", "unknown-maya-file"), undefined);
    assert.throws(() => build({ ...pack, schema: "unknown" }, urlFor));
    for (const file of ["../bad", "/root.svg", "a/../test.svg", "https://example.org/a.svg", "x.js", "x.svg#bad"]) {
      assert.throws(() => build({ ...pack, icons: [{ ...icon, file }] }, urlFor), /descriptor/);
    }
    assert.throws(() => build({ ...pack, icons: [icon, { ...icon, id: "other", aliases: ["maya"] }] }, urlFor), /Ambiguous/);
  }
});

test("scoped packs render inside one workspace, respect an explicit override, and recover from a missing mark", () => {
  const resolve = createAgentHostIconResolver(pack, urlFor);
  function Pair({ override }) {
    return h("div", null, h(AgentIconProvider, { resolve },
      h(AgentDccIcon, { app: "Maya 2025", customLogoResolver: override }),
      h(AgentHostIcon, { kind: "agent", name: "paint-tool", decorative: true })),
      h(AgentDccIcon, { app: "maya" }));
  }
  const { container, render } = mount(Pair);
  assert.equal(container.querySelectorAll("img").length, 2);
  assert.equal(container.querySelectorAll("svg").length, 1);
  const image = container.querySelector("img");
  assert.equal(image.parentElement.getAttribute("aria-label"), "Maya");
  assert.equal(image.getAttribute("alt"), "");
  act(() => image.dispatchEvent(new window.Event("error")));
  assert.equal(container.querySelectorAll("svg").length, 2);
  render({ override: () => "/override.svg" });
  assert.equal(container.querySelector("img").getAttribute("src"), "/override.svg");
});

test("lazy icons never show a previously loaded identity on switch", async () => {
  const { DccIcon } = await import("../packages/icons/dist/dynamic.js");
  const { container, render } = mount(DccIcon, { app: "maya" });
  await act(async () => { await import("../packages/icons/dist/dcc/maya.js"); });
  assert.ok(container.querySelector("svg"));
  render({ app: "modo" });
  assert.equal(container.querySelector("svg"), null);
  assert.equal(container.textContent, "MD");
  render({ app: "constructor" });
  assert.equal(container.textContent, "CO");
});

test("the same app identity can name a provider, an agent and a tinted UI icon without cross-lookup", () => {
  const resolve = createAgentHostIconResolver({ ...pack, icons: [
    { ...icon, kind: "provider", id: "openai", label: "OpenAI", file: "provider/openai.svg" },
    { ...icon, kind: "ui", id: "file-text", label: "File", file: "ui/file-text.svg", monochrome: true },
    { ...icon, kind: "brand", id: "wide", label: "Studio", file: "brand/wide.svg", aspectRatio: 421 / 96 },
  ] }, urlFor);
  const { container } = mount(AgentIconProvider, { resolve, children: [
    h(AgentHostIcon, { kind: "ui", name: "File Text", key: "ui" }),
    h(AgentHostIcon, { kind: "brand", name: "wide", size: 24, key: "brand" }),
    h(AgentHostIcon, { kind: "agent", name: "openai", key: "agent", fallback: "unassigned" }),
  ] });
  assert.ok(container.querySelector('[aria-label="File"]'));
  assert.equal(container.querySelector('[aria-label="Studio"]').style.width, "105px");
  assert.equal(container.textContent, "unassigned");
});
