import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { inspectPublishedVersion, verifyPublishedVersion } from "../scripts/check-npm-version.mjs";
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
  const [publish, verify] = workflow.split(/^  verify-npm:\s*$/m);
  assert.ok(verify, "Rerunning verification must not repeat the publish job");
  assert.match(publish, /integrity: \$\{\{ steps\.archive\.outputs\.integrity \}\}/);
  assert.match(verify, /needs: \[release-tarball, publish-npm\]/);
  assert.match(verify, /VERIFIED_INTEGRITY: \$\{\{ needs\.publish-npm\.outputs\.integrity \}\}/);
  assert.match(verify, /node scripts\/check-npm-version\.mjs --verify-published/);
  assert.doesNotMatch(verify, /id-token:|: write|npm publish |\bif:/);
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

function registryFixture(key = "icons", version = "0.1.1") {
  const bytes = Buffer.from("verified release");
  const expectedIntegrity = "sha512-" + createHash("sha512").update(bytes).digest("base64");
  const packageName = "@auroraview/" + key;
  const dist = {
    tarball: `https://registry.npmjs.org/${packageName}/-/${key}-${version}.tgz`,
    integrity: expectedIntegrity,
    attestations: { provenance: { predicateType: "https://slsa.dev/provenance/v1" } },
  };
  const release = {
    packageName, version, expectedIntegrity,
    run: npmView(0, JSON.stringify(dist)),
    download: async (url, options) => {
      assert.equal(url, dist.tarball);
      assert.equal(options.redirect, "error");
      return new Response(bytes);
    },
    wait: async () => {},
  };
  return { release, bytes, dist };
}

test("both npm packages require public bytes matching the verified archive", async () => {
  for (const [key, version] of [["icons", "0.1.1"], ["agent-ui", "0.8.1"]]) {
    const { release } = registryFixture(key, version);
    const message = await verifyPublishedVersion(release);
    assert.ok(message.includes(`@auroraview/${key}@${version}`));
    await assert.rejects(verifyPublishedVersion({
      ...release, download: async () => new Response("different content"),
    }), /Downloaded npm archive differs/);
  }
});

test("public verification waits for version metadata, provenance and the tarball without republishing", async () => {
  const { release, dist, bytes } = registryFixture();
  const views = [
    npmView(1, JSON.stringify({ error: { code: "E404" } })),
    npmView(0, JSON.stringify({ ...dist, attestations: undefined })),
    release.run, release.run,
  ];
  const waits = [];
  let downloads = 0;
  await verifyPublishedVersion({
    ...release,
    run: (command, args) => {
      assert.equal(command, "npm");
      assert.deepEqual(args.slice(0, 3), ["view", "@auroraview/icons@0.1.1", "dist"]);
      assert.ok(args.includes("--prefer-online"));
      return views.shift()();
    },
    wait: async ms => waits.push(ms),
    download: async () => ++downloads === 1 ? new Response(null, { status: 404 }) : new Response(bytes),
  });
  assert.equal(views.length, 0);
  assert.equal(downloads, 2);
  assert.equal(waits.length, 3);
});

test("slow npm processing can take several minutes after a successful publish", async () => {
  const { release, dist } = registryFixture();
  let elapsed = 0;
  const wait = async ms => { elapsed += ms; };
  const pending = npmView(1, JSON.stringify({ error: { code: "E404" } }));
  const unsigned = npmView(0, JSON.stringify({ ...dist, attestations: undefined }));
  await verifyPublishedVersion({
    ...release, wait,
    run: () => {
      if (elapsed < 5 * 60_000) return pending();
      if (elapsed < 6 * 60_000) return unsigned();
      return release.run();
    },
  });
  assert.ok(elapsed >= 6 * 60_000);
  elapsed = 0;
  await assert.rejects(verifyPublishedVersion({ ...release, wait, run: pending }), /Timed out/);
  assert.equal(elapsed, 15 * 60_000);
});

test("public verification fails closed on missing proofs, wrong origins and registry errors", async () => {
  const { release, dist } = registryFixture();
  const inspect = patch => verifyPublishedVersion({
    ...release,
    run: npmView(0, JSON.stringify({ ...dist, ...patch })),
    download: async () => assert.fail("Unexpected download"),
  });
  await assert.rejects(inspect({ attestations: undefined }), /Timed out/);
  await assert.rejects(inspect({ tarball: "https://example.invalid/icons.tgz" }), /Unexpected public npm/);
  await assert.rejects(inspect({ integrity: "sha512-other" }), /Immutable npm version conflicts/);
  await assert.rejects(inspect({ attestations: { provenance: { predicateType: "other" } } }), /Unexpected npm provenance/);
  await assert.rejects(verifyPublishedVersion({
    ...release, download: async () => new Response(null, { status: 403 }),
  }), /HTTP 403/);
  assert.throws(() => inspectPublishedVersion({ ...release, expectedIntegrity: "" }), /Missing release/);
  assert.throws(() => inspectPublishedVersion({
    ...release, run: () => ({ error: new Error("missing CLI") }),
  }), /missing CLI/);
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
