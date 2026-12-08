import assert from "node:assert/strict";
import test from "node:test";
import { AGENT_HOST_CONTRACT_SCHEMA, resolveAgentHostSurface } from "../dist/index.js";

test("resolveAgentHostSurface resolves desktop, web, and embedded DCC surfaces without hardcoded fallbacks", () => {
  const desktop = resolveAgentHostSurface("");
  assert.equal(desktop.schema, AGENT_HOST_CONTRACT_SCHEMA);
  assert.equal(desktop.kind, "desktop");
  assert.equal(desktop.isEmbeddedDcc, false);
  assert.equal(desktop.dccApp, null);
  assert.equal(desktop.instanceId, null);

  const web = resolveAgentHostSurface("?surface=mobile");
  assert.equal(web.kind, "web");
  assert.equal(web.isEmbeddedDcc, false);

  const genericDock = resolveAgentHostSurface("?surface=auroraview");
  assert.equal(genericDock.kind, "dcc-dock");
  assert.equal(genericDock.isEmbeddedDcc, true);
  assert.equal(genericDock.dccApp, null);

  const normalizedDock = resolveAgentHostSurface(
    "?surface=auroraview&dcc=Cinema4D&instanceId=c4d-01",
    (raw) => (raw.trim().toLowerCase() === "cinema4d" ? "c4d" : raw.trim().toLowerCase()),
  );
  assert.equal(normalizedDock.kind, "dcc-dock");
  assert.equal(normalizedDock.dccApp, "c4d");
  assert.equal(normalizedDock.instanceId, "c4d-01");
  assert.equal(normalizedDock.isEmbeddedDcc, true);

  const explicitHost = resolveAgentHostSurface("?dccHost=houdini");
  assert.equal(explicitHost.kind, "dcc-dock");
  assert.equal(explicitHost.dccApp, "houdini");
  assert.equal(explicitHost.isEmbeddedDcc, true);
});
