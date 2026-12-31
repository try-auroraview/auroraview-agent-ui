/** Explicit offline sync only. Normal package builds never read another checkout. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [root, mode, requested] = process.argv.slice(2);
assert(root && ["--check", "--update"].includes(mode), "Expected an Artwork checkout and --check or --update <commit>");
const lock = new URL("../artwork.lock.json", import.meta.url);
const table = new URL("../../../src/icons-data.ts", import.meta.url);
const revision = mode === "--update" ? requested : JSON.parse(readFileSync(lock, "utf8")).revision;
assert.match(revision, /^[a-f0-9]{40}$/);
const sha256 = {};
const digest = data => createHash("sha256").update(data).digest("hex");
function read(file) {
  const bytes = execFileSync("git", ["-C", root, "show", revision + ":" + file]);
  sha256[file] = digest(bytes);
  return bytes.toString("utf8");
}

const version = JSON.parse(read("studio/system.json")).version;
for (const file of ["README.md", "studio/brand/README.md", "studio/adapters/README.md",
  "studio/ui/README.md", "studio/ui/tokens.css", "studio/ui/reading/contract.json", "studio/ui/hosts/README.md"]) read(file);
const entries = {
  "dcc-buddy-mark": "buddy/mark-dark",
  "dcc-mcp-mark": "family/app",
  "dcc-buddy-app-icon": "desktop/app",
  "dcc-buddy-lockup-dark": "buddy/lockup-dark",
  "dcc-buddy-lockup-light": "buddy/lockup-light",
};
const original = readFileSync(table, "utf8").replaceAll("\r\n", "\n");
let source = original;
const outputs = {};
for (const [name, path] of Object.entries(entries)) {
  const svg = read("studio/brand/" + path + ".svg");
  const match = svg.match(/viewBox="([^"]+)"[^>]*>\s*<title>([^<]+)<\/title>\s*([\s\S]+?)\s*<\/svg>/);
  assert(match && !/<(?:script|foreignObject)|\bon\w+=|href=|[\x24\x60]/i.test(match[3]), name);
  const [, viewBox, title, geometry] = match;
  let body = geometry.replaceAll(' stroke="none" stroke-width="0"', "");
  if (name === "dcc-buddy-mark") body = body.replace('fill="#FFFEF8"', 'fill="currentColor"');
  outputs[name] = digest(body);
  const start = source.indexOf('  "' + name + '": {');
  const end = source.indexOf("\n  },", start);
  assert(start >= 0 && end >= 0);
  source = source.slice(0, start) + `  "${name}": {
    title: "${title}",
    viewBox: "${viewBox}",
    body: \`${body}\`,` + source.slice(end);
}
const expected = JSON.stringify({ source: "dcc-mcp/artwork", version, revision, sha256, outputs }, null, 2) + "\n";
if (mode === "--check") {
  assert.equal(readFileSync(lock, "utf8").replaceAll("\r\n", "\n"), expected, "Artwork lock drift");
  assert.equal(original, source, "Artwork mark drift");
} else {
  writeFileSync(table, source);
  writeFileSync(lock, expected);
}
console.log("Verified", Object.keys(entries).length, "Studio identities at", revision);
