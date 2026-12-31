// Pack @auroraview/agent-ui and validate the tarball from an isolated consumer outside the checkout.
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

const EXPECTED_PACKAGE = "@auroraview/agent-ui";
const EXPECTED_REPOSITORY = "git+https://github.com/try-auroraview/auroraview-agent-ui.git";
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
  assert.equal(
    metadata.repository?.url,
    EXPECTED_REPOSITORY,
    "package.json repository.url must match the publishing repository",
  );
  assert.equal(
    metadata.publishConfig?.access,
    "public",
    "package.json publishConfig.access must be public",
  );
  assert.equal(
    metadata.publishConfig?.registry,
    EXPECTED_REGISTRY,
    "package.json publishConfig.registry must point to https://registry.npmjs.org/",
  );
}

async function consume() {
  const consumerRoot = realpathSync(path.dirname(script));
  const pkgJsonPath = realpathSync(
    path.join(consumerRoot, "node_modules", "@auroraview", "agent-ui", "package.json"),
  );
  const packageRoot = path.dirname(pkgJsonPath);
  assert(inside(consumerRoot, packageRoot), "Package must be installed inside the consumer");

  const metadata = json(pkgJsonPath);
  assertPublishMetadata(metadata);

  const license = readFileSync(path.join(packageRoot, "LICENSE"), "utf8");
  assert.match(license, /MIT License/, "Installed package LICENSE must declare MIT License");

  const resolvedExports = [];
  for (const [subpath, condition] of Object.entries(metadata.exports || {})) {
    const specifier = metadata.name + (subpath === "." ? "" : subpath.slice(1));
    const targets = typeof condition === "string" ? [condition] : Object.values(condition);
    for (const target of targets) {
      assert.equal(typeof target, "string", `Unsupported export target for ${subpath}`);
      const installed = realpathSync(path.resolve(packageRoot, target));
      assert(inside(packageRoot, installed), `Export target escapes package: ${target}`);
      assert(statSync(installed).isFile(), `Missing exported file: ${target}`);
    }

    const resolvedUrl = import.meta.resolve(specifier);
    const resolvedFile = realpathSync(fileURLToPath(resolvedUrl));
    assert(inside(packageRoot, resolvedFile), `Resolved ${specifier} escapes installed package`);
    if (typeof condition === "object" && condition.import) {
      assert.equal(
        resolvedFile,
        realpathSync(path.resolve(packageRoot, condition.import)),
        `ESM import resolution mismatch for ${specifier}`,
      );
    } else if (typeof condition === "string") {
      assert.equal(
        resolvedFile,
        realpathSync(path.resolve(packageRoot, condition)),
        `Asset export resolution mismatch for ${specifier}`,
      );
    }
    resolvedExports.push({ subpath, specifier });
  }

  // Execute dependency-free ESM entry points without a DOM, React or a development checkout.
  const live = await import("@auroraview/agent-ui/live-workspace-model");
  const a2ui = await import("@auroraview/agent-ui/a2ui-model");
  const icons = await import("@auroraview/agent-ui/icon-pack");
  assert.equal(typeof icons.createAgentHostIconResolver, "function");
  const document = a2ui.normalizeAgentA2UISurface({
    surfaceId: "pane", components: [{ id: "title", type: "Text", props: { text: "Ready" } }],
  });
  assert.equal(document?.protocol, "a2ui.v1");
  const initial = live.createAgentLiveWorkspaceState({ surfaces: [{
    id: "review", title: "Review", sessionId: "consumer", revision: 2,
    nodes: [{ id: "pane", kind: "plugin", pluginType: document.protocol, props: { document } }],
  }] });
  const opened = live.applyAgentLiveWorkspaceEvent(initial, {
    type: "layout.propose", eventId: "open", surfaceId: "review", source: "user", baseRevision: 2,
  });
  assert.equal(live.inspectAgentLiveWorkspace(opened.state).promotedSurfaceId, "review");
  const errorReport = await import("@auroraview/agent-ui/error-report");
  assert.equal(typeof errorReport.redactLocalPaths, "function");
  assert.equal(typeof errorReport.buildGitHubIssueReportUrl, "function");
  const redacted = errorReport.redactLocalPaths("C:\\Users\\alice\\project\\scene.ma");
  assert.equal(redacted, "C:\\Users\\<user>\\project\\scene.ma");
  const reportUrl = errorReport.buildGitHubIssueReportUrl({
    repository: "try-auroraview/auroraview-agent-ui",
    title: "Consumer check",
    summary: "Runtime import ok",
  });
  assert.ok(
    typeof reportUrl === "string" &&
      reportUrl.startsWith("https://github.com/try-auroraview/auroraview-agent-ui/issues/new?"),
    "Unexpected issue report URL from unpacked @auroraview/agent-ui/error-report",
  );

  // Verify unified transcript model + shared fixture execute cleanly from the unpacked package.
  const transcriptModel = await import("@auroraview/agent-ui/transcript-model");
  const transcriptFixture = await import("@auroraview/agent-ui/transcript-fixture");
  const fixture = transcriptFixture.TRANSCRIPT_PROTOCOL_FIXTURE;
  const reduced = transcriptModel.reduceTranscriptBatch(
    transcriptModel.createTranscriptState(fixture.sessionId),
    transcriptFixture.createTranscriptFixtureEvents(true),
    fixture.disabledMarkerCapabilities,
  );
  assert.equal(reduced.appliedCount, fixture.expectedFinalSummary.appliedCount);
  assert.equal(reduced.duplicateCount, fixture.expectedFinalSummary.duplicateCount);
  assert.equal(reduced.staleCount, fixture.expectedFinalSummary.staleCount);
  assert.equal(reduced.lastCursor, fixture.expectedFinalSummary.lastCursor);
  const marker = reduced.blocks.find((block) => block.kind === "marker");
  assert.equal(marker?.historicalReadOnly, true, "Disabled marker capability must stay historical read-only");
  assert.ok(reduced.blocks.some((block) => block.kind === "unsupported"), "Expected visible unsupported fallback block");
  assert.equal(
    transcriptModel.authorizeMcpToolCall({ name: "scene_delete_all" }, fixture.defaultCapabilities).allowed,
    false,
    "Unauthorized MCP tool call must be refused",
  );

  return {
    package: metadata.name,
    version: metadata.version,
    node: process.version,
    exports_count: resolvedExports.length,
    checks: [
      "publish-metadata",
      "mit-license",
      "all-export-targets",
      "esm-subpath-resolution",
      "runtime-import-error-report",
      "runtime-import-transcript-fixture",
      "runtime-import-live-workspace-and-a2ui",
      "runtime-import-icon-pack",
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
  const receiptFile = path.join(output, "agent-ui-package-receipt.json");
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
    const packageRoot = realpathSync(path.resolve(path.dirname(script), ".."));
    const pkg = json(path.join(packageRoot, "package.json"));
    assertPublishMetadata(pkg);
    assert(existsSync(path.join(packageRoot, "dist/index.js")), "Build package first (missing dist/index.js)");
    assert(existsSync(path.join(packageRoot, "dist/index.d.ts")), "Build package first (missing dist/index.d.ts)");

    receipt.stage = "pack";
    receipt.npm = runNpm(["--version"], packageRoot).trim();
    const packedList = JSON.parse(
      runNpm(["pack", "--ignore-scripts", "--json", "--pack-destination", output], packageRoot),
    );
    const packed = packedList[0];
    const expectedFilename = `auroraview-agent-ui-${pkg.version}.tgz`;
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
    const requiredEntries = new Set(["package/package.json", "package/LICENSE"]);
    for (const condition of Object.values(pkg.exports || {})) {
      const targets = typeof condition === "string" ? [condition] : Object.values(condition);
      for (const target of targets) {
        requiredEntries.add(`package/${target.replace(/^\.\//, "")}`);
      }
    }
    for (const required of requiredEntries) {
      assert.ok(entries.has(required), `Missing ${required} in ${packed.filename}`);
    }
    receipt.packed_file_count = entries.size;
    receipt.verified_export_entries = requiredEntries.size;

    receipt.stage = "consumer-setup";
    temporaryRoot = realpathSync(tmpdir());
    consumer = mkdtempSync(path.join(temporaryRoot, "auroraview-agent-ui-consumer-"));
    assert(!inside(packageRoot, realpathSync(consumer)), "Consumer must live outside the repo checkout");

    const extractStaging = path.join(consumer, ".extract");
    mkdirSync(extractStaging, { recursive: true });
    extractTar(bytes, extractStaging);
    const scopeDir = path.join(consumer, "node_modules", "@auroraview");
    mkdirSync(scopeDir, { recursive: true });
    renameSync(path.join(extractStaging, "package"), path.join(scopeDir, "agent-ui"));
    rmSync(extractStaging, { recursive: true, force: true });

    writeFileSync(
      path.join(consumer, "package.json"),
      JSON.stringify({ name: "agent-ui-consumer-check", private: true, type: "module" }),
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
        assert(path.basename(target).startsWith("auroraview-agent-ui-consumer-"));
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
