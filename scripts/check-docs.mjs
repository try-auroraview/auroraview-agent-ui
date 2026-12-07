import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, extname, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
function markdownFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? markdownFiles(path) : entry.name.endsWith(".md") ? [path] : [];
  });
}

function headingIds(text) {
  const seen = new Map();
  return new Set([...text.matchAll(/^#{1,6}\s+(.+)$/gm)].map(([, heading]) => {
    const base = heading.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, "").replaceAll(" ", "-");
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count ? `${base}-${count}` : base;
  }));
}

let links = 0;
let examples = 0;
for (const file of [resolve(root, "README.md"), ...markdownFiles(resolve(root, "docs")), ...markdownFiles(resolve(root, "skills"))]) {
  const content = readFileSync(file, "utf8");
  for (const [, example, snippet] of content.matchAll(/<!-- example: (.*?) -->\s*```tsx\s*\r?\n([\s\S]*?)^```/gm)) {
    const source = readFileSync(resolve(root, example), "utf8");
    assert.equal(snippet.replaceAll("\r\n", "\n").trim(), source.replaceAll("\r\n", "\n").trim(),
      `${relative(root, file)}: example differs from ${example}`);
    examples++;
  }
  for (const [, json] of content.matchAll(/^```json\s*\r?\n([\s\S]*?)^```/gm)) {
    JSON.parse(json); examples++;
  }
  const prose = content.replace(/^```[^\r\n]*\r?\n[\s\S]*?^```/gm, "");
  const targets = [
    ...[...prose.matchAll(/!?\[[^\]]*\]\(([^)\r\n]+)\)/g)].map((match) => match[1]),
    ...[...prose.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map((match) => match[1]),
  ];
  for (const raw of targets) {
    const href = raw.startsWith("<") ? raw.slice(1, raw.indexOf(">")) : raw.split(/\s+["']/)[0];
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) continue;
    const [path, fragment] = href.split("#");
    const target = path ? resolve(dirname(file), decodeURIComponent(path)) : file;
    assert.ok(existsSync(target), `${relative(root, file)}: missing link ${href}`);
    if (fragment && extname(target) === ".md") {
      assert.ok(headingIds(readFileSync(target, "utf8")).has(decodeURIComponent(fragment)),
        `${relative(root, file)}: missing heading ${href}`);
    }
    links++;
  }
}
console.log(`Checked ${links} local documentation links and ${examples} bound/JSON examples.`);
