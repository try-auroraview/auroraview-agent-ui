// Pack @auroraview/icons and validate the tarball from an isolated consumer outside the checkout.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EXPECTED_PACKAGE = "@auroraview/icons";
const EXPECTED_REPOSITORY = "git+https://github.com/try-auroraview/auroraview-agent-ui.git";
const EXPECTED_DIRECTORY = "packages/icons";
const EXPECTED_REGISTRY = "https://registry.npmjs.org/";

const script = fileURLToPath(import.meta.url);
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const sha256Hex = (bytes) => createHash("sha256").update(bytes).digest("hex");
const sha512Sri = (bytes) => `sha512-${createHash("sha512").update(bytes).digest("base64")}`;

const inside = (parent, child) => {
  const relative = path.relative(parent, child);
  return (
    relative === "" ||
    (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))
  );
};

function runNode(args, cwd, timeout = 60_000) {
  return execFileSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    timeout,
    maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, NODE_PATH: "" },
  });
}

function runNpm(args, cwd) {
  const directory = path.dirname(process.execPath);
  const cli = [
    path.join(directory, "node_modules/npm/bin/npm-cli.js"),
    path.resolve(directory, "../lib/node_modules/npm/bin/npm-cli.js"),
  ].find((file) => existsSync(file));
  assert(cli, "The managed Node distribution must include npm");
  return runNode([cli, ...args], cwd);
}

function tarExecutable() {
  if (process.platform === "win32") {
    const systemTar = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe");
    if (existsSync(systemTar)) return systemTar;
  }
  return "tar";
}

function listTarEntries(tarballBytes) {
  const out = execFileSync(tarExecutable(), ["-tzf", "-"], {
    input: tarballBytes,
    encoding: "utf8",
    timeout: 30_000,
    maxBuffer: 8 * 1024 * 1024,
  });
  return out
    .split(/\r?\n/)
    .map((line) => line.replace(/^\.\//, "").trim())
    .filter(Boolean);
}

function extractTar(tarballBytes, targetDir) {
  execFileSync(tarExecutable(), ["-xzf", "-", "-C", targetDir], {
    input: tarballBytes,
    timeout: 30_000,
    maxBuffer: 8 * 1024 * 1024,
  });
}

function assertPublishMetadata(metadata) {
  assert.equal(metadata.name, EXPECTED_PACKAGE, "Unexpected package name");
  assert.equal(metadata.license, "MIT", "Unexpected package license");
  assert.equal(metadata.sideEffects, false, "@auroraview/icons must declare sideEffects: false");
  assert.equal(
    metadata.repository?.url,
    EXPECTED_REPOSITORY,
    "packages/icons/package.json repository.url must match the publishing repository",
  );
  assert.equal(
    metadata.repository?.directory,
    EXPECTED_DIRECTORY,
    "packages/icons/package.json repository.directory must be packages/icons",
  );
  assert.equal(
    metadata.publishConfig?.access,
    "public",
    "packages/icons/package.json publishConfig.access must be public",
  );
  assert.equal(
    metadata.publishConfig?.registry,
    EXPECTED_REGISTRY,
    "packages/icons/package.json publishConfig.registry must point to https://registry.npmjs.org/",
  );
}

function resolveInstalledSpecifier(packageRoot, specifier, expectedRelativePath) {
  const resolvedUrl = import.meta.resolve(specifier);
  const resolvedFile = realpathSync(fileURLToPath(resolvedUrl));
  assert(inside(packageRoot, resolvedFile), `Resolved ${specifier} escapes installed package`);
  assert.equal(
    resolvedFile,
    realpathSync(path.resolve(packageRoot, expectedRelativePath)),
    `Resolution mismatch for ${specifier}`,
  );
  assert(statSync(resolvedFile).isFile(), `Missing resolved target for ${specifier}`);
}

async function consume() {
  const consumerRoot = realpathSync(path.dirname(script));
  const pkgJsonPath = realpathSync(
    path.join(consumerRoot, "node_modules", "@auroraview", "icons", "package.json"),
  );
  const packageRoot = path.dirname(pkgJsonPath);
  assert(inside(consumerRoot, packageRoot), "Package must be installed inside the consumer");

  const metadata = json(pkgJsonPath);
  assertPublishMetadata(metadata);

  const license = readFileSync(path.join(packageRoot, "LICENSE"), "utf8");
  assert.match(license, /MIT License/, "Installed package LICENSE must declare MIT License");

  const manifestPath = path.join(packageRoot, "dist", "manifest.json");
  const manifest = json(manifestPath);
  assert.equal(manifest.schema, "auroraview.icons/v1");
  assert.equal(manifest.license, "MIT");

  let resolvedCount = 0;
  for (const [subpath, condition] of Object.entries(metadata.exports || {})) {
    if (subpath.includes("*")) continue;
    const specifier = metadata.name + (subpath === "." ? "" : subpath.slice(1));
    const targets = typeof condition === "string" ? [condition] : Object.values(condition);
    for (const target of targets) {
      const installed = realpathSync(path.resolve(packageRoot, target));
      assert(inside(packageRoot, installed), `Export target escapes package: ${target}`);
      assert(statSync(installed).isFile(), `Missing exported file: ${target}`);
    }
    const runtimeTarget = typeof condition === "string" ? condition : condition.import;
    resolveInstalledSpecifier(packageRoot, specifier, runtimeTarget);
    resolvedCount += 1;
  }

  // Verify every wildcard icon export and SVG digest declared in manifest.json.
  let verifiedSvgs = 0;
  for (const group of ["brand", "ui", "dcc"]) {
    for (const entry of manifest[group] || []) {
      resolveInstalledSpecifier(packageRoot, `${metadata.name}/${group}/${entry.id}`, `./dist/${group}/${entry.id}.js`);
      const dtsPath = realpathSync(path.resolve(packageRoot, `./dist/${group}/${entry.id}.d.ts`));
      assert(inside(packageRoot, dtsPath) && statSync(dtsPath).isFile(), `Missing types for ${group}/${entry.id}`);
      resolveInstalledSpecifier(packageRoot, `${metadata.name}/svg/${group}/${entry.id}.svg`, `./dist/${entry.svgPath}`);
      const svgBytes = readFileSync(path.resolve(packageRoot, `./dist/${entry.svgPath}`));
      assert.equal(sha256Hex(svgBytes), entry.sha256, `SVG SHA-256 mismatch for ${entry.svgPath}`);
      verifiedSvgs += 1;
      resolvedCount += 2;
    }
  }

  // Verify zero-React runtime import from the unpacked package.
  const catalog = await import("@auroraview/icons/catalog");
  const { createAgentHostIconResolver } = await import("@auroraview/icons/host");
  assert.equal(typeof createAgentHostIconResolver, "function");
  assert.deepEqual(manifest.catalog, catalog.DCC_ICON_CATALOG);
  const artwork = json(path.join(packageRoot, "artwork.lock.json"));
  assert.equal(manifest.artwork.revision, artwork.revision);
  assert.equal(catalog.DCC_ICON_CATALOG.length, manifest.counts.dccCatalog);
  assert.equal(catalog.exactDccKey("maya-2025"), "maya");
  assert.equal(catalog.normalizeDccKey("BodyPaint"), "body-paint");
  assert.equal(catalog.resolveDccMeta("body-paint")?.monogram, "BP");

  return {
    package: metadata.name,
    version: metadata.version,
    node: process.version,
    exports_count: resolvedCount,
    verified_svgs: verifiedSvgs,
    checks: [
      "publish-metadata",
      "mit-license",
      "static-exports",
      "wildcard-icon-exports",
      "manifest-svg-sha256",
      "runtime-import-catalog",
      "runtime-import-host-resolver",
      "artwork-revision",
    ],
  };
}

function packAndVerify() {
  const outputIndex = process.argv.indexOf("--output");
  const requestedOutput = path.resolve(
    outputIndex >= 0 && process.argv[outputIndex + 1]
      ? process.argv[outputIndex + 1]
      : "package-artifacts",
  );
  mkdirSync(requestedOutput, { recursive: true });
  // Compare the tarball and output folder in the same physical path space (Windows junctions).
  const output = realpathSync(requestedOutput);
  const receiptFile = path.join(output, "icons-package-receipt.json");
  const receipt = {
    generated_utc: new Date().toISOString(),
    status: "failed",
    stage: "initializing",
    node: process.version,
    offline_unpack: true,
  };
  writeFileSync(receiptFile, `${JSON.stringify(receipt, null, 2)}\n`);

  let failure;
  let temporaryRoot;
  let consumer;
  try {
    receipt.stage = "metadata-check";
    const repoRoot = realpathSync(path.resolve(path.dirname(script), ".."));
    const packageRoot = realpathSync(path.join(repoRoot, "packages", "icons"));
    const pkg = json(path.join(packageRoot, "package.json"));
    assertPublishMetadata(pkg);
    assert(existsSync(path.join(packageRoot, "dist/index.js")), "Build @auroraview/icons first (missing dist/index.js)");
    assert(existsSync(path.join(packageRoot, "dist/manifest.json")), "Build @auroraview/icons first (missing dist/manifest.json)");

    receipt.stage = "pack";
    receipt.npm = runNpm(["--version"], packageRoot).trim();
    const packedList = JSON.parse(
      runNpm(["pack", "--ignore-scripts", "--json", "--pack-destination", output], packageRoot),
    );
    const packed = packedList[0];
    const expectedFilename = `auroraview-icons-${pkg.version}.tgz`;
    assert.equal(packed.filename, expectedFilename, `Unexpected tarball name: ${packed.filename}`);
    const tarball = path.join(output, packed.filename);
    assert(inside(output, realpathSync(tarball)), "Tarball escapes output directory");

    const bytes = readFileSync(tarball);
    const sha256 = sha256Hex(bytes);
    const integrity = sha512Sri(bytes);
    assert.equal(integrity, packed.integrity, "Computed SHA-512 integrity differs from npm pack");

    const checksumFile = `${tarball}.sha256`;
    writeFileSync(checksumFile, `${sha256}  ${packed.filename}\n`);

    receipt.tarball = {
      filename: packed.filename,
      size: statSync(tarball).size,
      sha256,
      integrity,
      shasum: packed.shasum,
      checksum_file: `${packed.filename}.sha256`,
    };

    receipt.stage = "tarball-contract";
    const entries = new Set(listTarEntries(bytes));
    const manifest = json(path.join(packageRoot, "dist/manifest.json"));
    const requiredEntries = new Set([
      "package/package.json",
      "package/LICENSE",
      "package/README.md",
      "package/dist/sprite.svg",
      "package/dist/manifest.json",
    ]);
    for (const [subpath, condition] of Object.entries(pkg.exports || {})) {
      if (subpath.includes("*")) continue;
      const targets = typeof condition === "string" ? [condition] : Object.values(condition);
      for (const target of targets) {
        requiredEntries.add(`package/${target.replace(/^\.\//, "")}`);
      }
    }
    for (const group of ["brand", "ui", "dcc"]) {
      for (const entry of manifest[group] || []) {
        requiredEntries.add(`package/dist/${group}/${entry.id}.js`);
        requiredEntries.add(`package/dist/${group}/${entry.id}.d.ts`);
        requiredEntries.add(`package/dist/${entry.svgPath}`);
      }
    }
    for (const required of requiredEntries) {
      assert.ok(entries.has(required), `Missing ${required} in ${packed.filename}`);
    }
    receipt.packed_file_count = entries.size;
    receipt.verified_export_entries = requiredEntries.size;

    receipt.stage = "consumer-setup";
    temporaryRoot = realpathSync(tmpdir());
    consumer = mkdtempSync(path.join(temporaryRoot, "auroraview-icons-consumer-"));
    assert(!inside(repoRoot, realpathSync(consumer)), "Consumer must live outside the repo checkout");

    const extractStaging = path.join(consumer, ".extract");
    mkdirSync(extractStaging, { recursive: true });
    extractTar(bytes, extractStaging);
    const scopeDir = path.join(consumer, "node_modules", "@auroraview");
    mkdirSync(scopeDir, { recursive: true });
    renameSync(path.join(extractStaging, "package"), path.join(scopeDir, "icons"));
    rmSync(extractStaging, { recursive: true, force: true });

    writeFileSync(
      path.join(consumer, "package.json"),
      JSON.stringify({ name: "icons-consumer-check", private: true, type: "module" }),
    );
    copyFileSync(script, path.join(consumer, "consumer.mjs"));

    receipt.stage = "consumer-check";
    receipt.consumer = JSON.parse(runNode(["consumer.mjs", "--consumer"], consumer, 30_000));
  } catch (error) {
    failure = error;
    receipt.error = error.message;
  } finally {
    if (consumer) {
      try {
        const target = realpathSync(consumer);
        assert(inside(temporaryRoot, target) && target !== temporaryRoot);
        assert(path.basename(target).startsWith("auroraview-icons-consumer-"));
        rmSync(target, { recursive: true, force: true });
        receipt.consumer_removed = !existsSync(target);
        assert(receipt.consumer_removed, "Consumer cleanup did not complete");
      } catch (error) {
        if (!failure) receipt.stage = "cleanup";
        failure ??= error;
        receipt.cleanup_error = error.message;
        receipt.consumer_removed = false;
      }
    }
    receipt.status = failure ? "failed" : "passed";
    if (!failure) receipt.stage = "complete";
    try {
      writeFileSync(receiptFile, `${JSON.stringify(receipt, null, 2)}\n`);
    } catch (error) {
      failure ??= error;
    }
  }

  console.log(JSON.stringify(receipt, null, 2));
  if (failure) throw failure;
}

if (process.argv.includes("--consumer")) {
  console.log(JSON.stringify(await consume()));
} else {
  packAndVerify();
}
