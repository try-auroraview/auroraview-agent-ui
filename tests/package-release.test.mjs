import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { inspectPublishedVersion } from "../scripts/check-npm-version.mjs";
import { planReleaseAssetUploads, resolveReleaseTarget } from "../scripts/release-target.mjs";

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

  // Preserves GitHub Release tarball and SHA-256 upload without clobbering existing assets.
  assert.match(workflow, /gh release upload "\$RELEASE_TAG" "\$\{UPLOAD_FILES\[@\]\}"/);
  assert.doesNotMatch(workflow, /SC2086/);
  assert.doesNotMatch(workflow, /--clobber/);
  assert.match(workflow, /\.sha256/);
  assert.match(workflow, /scripts\/check-package\.mjs/);
  assert.match(workflow, /scripts\/check-icons-package\.mjs/);
  assert.match(workflow, /scripts\/release-target\.mjs/);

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

test("packages/icons/package.json declares public npm publishConfig, directory, prepack, and covers exports in files", () => {
  const pkg = JSON.parse(readFileSync(path.join(ROOT, "packages/icons/package.json"), "utf8"));
  assert.equal(pkg.name, "@auroraview/icons");
  assert.equal(pkg.license, "MIT");
  assert.equal(pkg.sideEffects, false);
  assert.equal(pkg.repository?.url, "git+https://github.com/try-auroraview/auroraview-agent-ui.git");
  assert.equal(pkg.repository?.directory, "packages/icons");
  assert.equal(pkg.publishConfig?.access, "public");
  assert.equal(pkg.publishConfig?.registry, "https://registry.npmjs.org/");
  assert.equal(pkg.scripts?.prepack, "npm run build");

  const fileEntries = new Set(pkg.files ?? []);
  for (const [subpath, condition] of Object.entries(pkg.exports ?? {})) {
    const targets = typeof condition === "string" ? [condition] : Object.values(condition);
    for (const target of targets) {
      const normalized = target.replace(/^\.\//, "");
      const covered =
        fileEntries.has(normalized) ||
        [...fileEntries].some((entry) => normalized.startsWith(`${entry.replace(/\/$/, "")}/`));
      assert.ok(covered, `Icons export ${subpath} -> ${target} is not covered by files`);
    }
  }
});

test("release-target routes agent-ui and icons tags and guards immutable release assets", () => {
  const agentUi = resolveReleaseTarget("v0.8.0");
  assert.equal(agentUi.packageName, "@auroraview/agent-ui");
  assert.equal(agentUi.version, "0.8.0");
  assert.equal(agentUi.manifestPath, "package.json");
  assert.equal(agentUi.checkScript, "scripts/check-package.mjs");

  const icons = resolveReleaseTarget("icons-v0.1.0");
  assert.equal(icons.packageName, "@auroraview/icons");
  assert.equal(icons.version, "0.1.0");
  assert.equal(icons.manifestPath, "packages/icons/package.json");
  assert.equal(icons.expectedDirectory, "packages/icons");
  assert.equal(icons.checkScript, "scripts/check-icons-package.mjs");

  assert.throws(() => resolveReleaseTarget("release-1"), /Unsupported release tag/);

  const fresh = planReleaseAssetUploads([], [
    { name: "auroraview-icons-0.1.0.tgz", path: "a.tgz", sha256: "abc" },
  ]);
  assert.equal(fresh.toUpload.length, 1);
  assert.deepEqual(fresh.skipped, []);

  const idempotent = planReleaseAssetUploads(
    [{ name: "auroraview-icons-0.1.0.tgz", digest: "sha256:abc" }],
    [{ name: "auroraview-icons-0.1.0.tgz", path: "a.tgz", sha256: "abc" }],
  );
  assert.deepEqual(idempotent.toUpload, []);
  assert.deepEqual(idempotent.skipped, ["auroraview-icons-0.1.0.tgz"]);

  assert.throws(
    () =>
      planReleaseAssetUploads(
        [{ name: "auroraview-agent-ui-0.7.0.tgz", digest: "sha256:old" }],
        [{ name: "auroraview-agent-ui-0.7.0.tgz", path: "a.tgz", sha256: "new" }],
      ),
    /Refusing to overwrite existing immutable release asset/,
  );
});

test("release-target can be imported from stdin without process.argv[1]", () => {
  const result = spawnSync(process.execPath, ["--input-type=module"], {
    cwd: ROOT,
    input: [
      'import assert from "node:assert/strict";',
      'import { resolveReleaseTarget, planReleaseAssetUploads } from "./scripts/release-target.mjs";',
      'const target = resolveReleaseTarget("icons-v0.1.0");',
      'assert.equal(target.packageName, "@auroraview/icons");',
      'const plan = planReleaseAssetUploads([], [{ name: "a.tgz", path: "a.tgz", sha256: "abc" }]);',
      'assert.equal(plan.toUpload.length, 1);',
      'console.log(target.artifactName);',
    ].join("\n"),
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.stdout.trim(), "release-icons-npm-package");
});
