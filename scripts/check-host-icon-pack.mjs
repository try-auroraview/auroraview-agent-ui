// Offline verification at the handoff between an authorized host and both SDKs.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { createAgentHostIconResolver as resolveUi } from "../dist/icon-pack.js";
import { createAgentHostIconResolver as resolveStandalone } from "../packages/icons/dist/icon-pack.js";

assert(process.argv[2], "Expected the directory containing the host icon manifest");
const root = realpathSync(process.argv[2]);
function read(file) {
  const absolute = realpathSync(path.resolve(root, file));
  const relative = path.relative(root, absolute);
  assert(relative && !relative.startsWith("..") && !path.isAbsolute(relative), "Resource outside the icon pack");
  return readFileSync(absolute);
}
const manifest = JSON.parse(read("manifest.json"));
const resolvers = [resolveUi, resolveStandalone].map(build => build(manifest, entry => entry.file));
const counts = new Map();
for (const asset of manifest.icons) {
  assert.equal(createHash("sha256").update(read(asset.file)).digest("hex"), asset.sha256,
    "Digest mismatch for " + asset.kind + "/" + asset.id);
  for (const name of [asset.id, ...asset.aliases ?? []]) {
    for (const resolve of resolvers) {
      assert.equal(resolve(asset.kind, name)?.src, asset.file, "Unresolvable icon " + asset.kind + "/" + name);
    }
  }
  counts.set(asset.kind, (counts.get(asset.kind) ?? 0) + 1);
}
assert(counts.size > 0, "Empty host icon pack");
console.log("Verified host icon pack", manifest.version, Object.fromEntries(counts));
