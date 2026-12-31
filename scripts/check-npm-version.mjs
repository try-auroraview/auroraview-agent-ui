import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const registry = "https://registry.npmjs.org";
// Back off for 30 seconds, then poll twice a minute for the remaining 14.5 minutes.
const verificationDelaysSeconds = [0, 2, 4, 8, 16, ...Array(29).fill(30)];

function runNpm(command, args) {
  // Windows ships npm.cmd. Run its JS entry point without a shell.
  const options = { encoding: "utf8", windowsHide: true, timeout: 25_000 };
  if (process.platform === "win32") {
    const cli = join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js");
    return spawnSync(process.execPath, [cli, ...args], options);
  }
  return spawnSync(command, args, options);
}

export function inspectPublishedVersion({
  packageName,
  version,
  expectedIntegrity,
  run = runNpm,
}) {
  assert(packageName && version && expectedIntegrity, "Missing release metadata");
  const result = run("npm", [
    "view",
    `${packageName}@${version}`,
    "dist",
    "--json",
    "--prefer-online",
    "--fetch-retries=1",
    "--fetch-timeout=10000",
    "--registry",
    registry,
  ]);
  if (result.error) throw result.error;
  const stdout = (result.stdout ?? "").trim();
  const stderr = (result.stderr ?? "").trim();

  if (result.status === 0) {
    if (!stdout) throw new Error("npm view returned no package metadata");
    let dist;
    try {
      dist = JSON.parse(stdout);
    } catch (error) {
      throw new Error(`npm view returned invalid JSON: ${error.message}`);
    }
    if (dist.integrity !== expectedIntegrity) {
      throw new Error("Immutable npm version conflicts with the verified archive");
    }
    return { result: "skipped", dist, message: `Version ${version} already published with matching archive integrity.` };
  }

  let errorCode;
  try {
    errorCode = JSON.parse(stdout)?.error?.code;
  } catch {
    // npm may return non-JSON output for transport and registry failures.
  }
  if (errorCode === "E404") {
    return { result: "publish", message: `Version ${version} is not published yet.` };
  }

  const details = [stdout, stderr].filter(Boolean).join("\n");
  throw new Error(`npm view failed with exit code ${result.status}:\n${details}`);
}

/** Read back the public archive on both initial publication and idempotent retries. */
export async function verifyPublishedVersion({ download = fetch, wait = delay, ...release }) {
  const { packageName, version, expectedIntegrity } = release;
  const spec = `${packageName}@${version}`;
  const filename = `${packageName.split("/").at(-1)}-${version}.tgz`;
  const url = `${registry}/${packageName}/-/${filename}`;
  // Registry metadata, attestations and CDN bytes can become visible at different times.
  for (const seconds of verificationDelaysSeconds) {
    if (seconds) await wait(seconds * 1000);
    const { dist } = inspectPublishedVersion(release);
    if (!dist) continue;
    assert.equal(dist.tarball, url, "Unexpected public npm tarball URL");
    const predicate = dist.attestations?.provenance?.predicateType;
    if (!predicate) continue;
    assert.match(predicate, /^https:\/\/slsa\.dev\/provenance\//, "Unexpected npm provenance type");

    const response = await download(url, { redirect: "error", signal: AbortSignal.timeout(20_000) });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 404 || response.status === 429 || response.status >= 500) continue;
      throw new Error(`Cannot download ${spec} from npm (HTTP ${response.status})`);
    }
    const hash = createHash("sha512");
    for await (const chunk of response.body) hash.update(chunk);
    assert.equal(`sha512-${hash.digest("base64")}`, expectedIntegrity, "Downloaded npm archive differs from the verified release");
    return `Verified public archive for ${spec}. npm reports provenance ${predicate}.`;
  }
  throw new Error(`Timed out waiting for the public npm archive and provenance for ${spec}`);
}

async function main() {
  const release = {
    packageName: process.env.PACKAGE_NAME || "@auroraview/agent-ui",
    version: process.env.PACKAGE_VERSION,
    expectedIntegrity: process.env.VERIFIED_INTEGRITY,
  };
  if (process.argv.includes("--verify-published")) {
    console.log(await verifyPublishedVersion(release));
    return;
  }
  const outcome = inspectPublishedVersion(release);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `result=${outcome.result}\nmessage=${outcome.message}\n`,
    );
  } else {
    console.log(outcome.message);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) await main();
