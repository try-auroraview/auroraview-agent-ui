import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { inspectPublishedVersion } from "../scripts/check-npm-version.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

test("package.json declares public npm publishConfig and covers every export in files", () => {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.name, "@auroraview/agent-ui");
  assert.equal(pkg.license, "MIT");
  assert.equal(pkg.repository?.url, "git+https://github.com/try-auroraview/auroraview-agent-ui.git");
  assert.equal(pkg.publishConfig?.access, "public");
  assert.equal(pkg.publishConfig?.registry, "https://registry.npmjs.org/");

  const fileEntries = new Set(pkg.files ?? []);
  for (const [subpath, condition] of Object.entries(pkg.exports ?? {})) {
    const targets = typeof condition === "string" ? [condition] : Object.values(condition);
    for (const target of targets) {
      const normalized = target.replace(/^\.\//, "");
      const covered =
        fileEntries.has(normalized) ||
        [...fileEntries].some((entry) => normalized.startsWith(`${entry.replace(/\/$/, "")}/`));
      assert.ok(covered, `Export ${subpath} -> ${target} is not covered by package.json#files`);
    }
  }
});

test("release-package workflow preserves GitHub tarball/checksum upload and uses OIDC trusted publishing", () => {
  const workflow = readFileSync(
    path.join(ROOT, ".github/workflows/release-package.yml"),
    "utf8",
  );

  // Preserves GitHub Release tarball and SHA-256 upload.
  assert.match(workflow, /gh release upload/);
  assert.match(workflow, /\.sha256/);
  assert.match(workflow, /scripts\/check-package\.mjs/);

  // Uses OIDC trusted publishing without long-lived npm tokens.
  assert.match(workflow, /id-token:\s*write/);
  assert.match(workflow, /name:\s*npm\b/);
  assert.match(workflow, /npm publish "\$VERIFIED_ARCHIVE"/);
  assert.match(workflow, /--provenance/);
  assert.match(workflow, /--access public/);
  assert.match(workflow, /--ignore-scripts/);
  assert.match(workflow, /scripts\/check-npm-version\.mjs/);
  assert.doesNotMatch(workflow, /registry-url:/);
  assert.doesNotMatch(workflow, /package-manager-cache:/);

  assert.doesNotMatch(workflow, /NPM_TOKEN/);
  assert.doesNotMatch(workflow, /NODE_AUTH_TOKEN/);
});

const npmView = (status, stdout, stderr = "") => () => ({ status, stdout, stderr });

test("npm version check publishes when npm reports E404 JSON on stdout", () => {
  assert.deepEqual(
    inspectPublishedVersion({
      packageName: "@auroraview/agent-ui",
      version: "1.2.3",
      expectedIntegrity: "sha512-verified",
      run: npmView(1, JSON.stringify({ error: { code: "E404" } })),
    }),
    { result: "publish", message: "Version 1.2.3 is not published yet." },
  );
});

test("npm version check skips a matching immutable version", () => {
  assert.equal(
    inspectPublishedVersion({
      packageName: "@auroraview/agent-ui",
      version: "1.2.3",
      expectedIntegrity: "sha512-verified",
      run: npmView(0, JSON.stringify({ integrity: "sha512-verified" })),
    }).result,
    "skipped",
  );
});

test("npm version check rejects a conflicting immutable version", () => {
  assert.throws(
    () =>
      inspectPublishedVersion({
        packageName: "@auroraview/agent-ui",
        version: "1.2.3",
        expectedIntegrity: "sha512-verified",
        run: npmView(0, JSON.stringify({ integrity: "sha512-other" })),
      }),
    /Immutable npm version conflicts/,
  );
});

test("npm version check exposes non-404 registry failures", () => {
  assert.throws(
    () =>
      inspectPublishedVersion({
        packageName: "@auroraview/agent-ui",
        version: "1.2.3",
        expectedIntegrity: "sha512-verified",
        run: npmView(1, JSON.stringify({ error: { code: "E500" } }), "registry unavailable"),
      }),
    /registry unavailable/,
  );
});
