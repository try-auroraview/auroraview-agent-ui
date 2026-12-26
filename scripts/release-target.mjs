// Route GitHub Release tags to the matching publishable package and guard existing release assets.
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SEMVER_RE = /^(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;

export function resolveReleaseTarget(tag) {
  if (typeof tag !== "string" || !tag.trim()) {
    throw new Error("Release tag must be a non-empty string");
  }
  const trimmed = tag.trim();
  if (trimmed.startsWith("icons-v")) {
    const version = trimmed.slice("icons-v".length);
    if (!SEMVER_RE.test(version)) {
      throw new Error(`Unsupported icons release tag "${trimmed}". Expected icons-vX.Y.Z`);
    }
    return {
      tag: trimmed,
      key: "icons",
      packageName: "@auroraview/icons",
      version,
      manifestPath: "packages/icons/package.json",
      expectedDirectory: "packages/icons",
      checkScript: "scripts/check-icons-package.mjs",
      receiptFile: "icons-package-receipt.json",
      tarballPrefix: "auroraview-icons",
      artifactName: "release-icons-npm-package",
      packageUrl: "https://www.npmjs.com/package/@auroraview/icons",
    };
  }
  if (trimmed.startsWith("v")) {
    const version = trimmed.slice(1);
    if (!SEMVER_RE.test(version)) {
      throw new Error(`Unsupported agent-ui release tag "${trimmed}". Expected vX.Y.Z`);
    }
    return {
      tag: trimmed,
      key: "agent-ui",
      packageName: "@auroraview/agent-ui",
      version,
      manifestPath: "package.json",
      expectedDirectory: "",
      checkScript: "scripts/check-package.mjs",
      receiptFile: "agent-ui-package-receipt.json",
      tarballPrefix: "auroraview-agent-ui",
      artifactName: "release-agent-ui-npm-package",
      packageUrl: "https://www.npmjs.com/package/@auroraview/agent-ui",
    };
  }
  throw new Error(`Unsupported release tag "${trimmed}". Expected vX.Y.Z or icons-vX.Y.Z`);
}

export function planReleaseAssetUploads(existingAssets, localAssets) {
  const byName = new Map((existingAssets ?? []).map((asset) => [asset.name, asset]));
  const toUpload = [];
  const skipped = [];

  for (const local of localAssets) {
    const existing = byName.get(local.name);
    if (!existing) {
      toUpload.push(local);
      continue;
    }
    const expectedDigest = `sha256:${local.sha256}`;
    if (existing.digest && existing.digest === expectedDigest) {
      skipped.push(local.name);
      continue;
    }
    throw new Error(
      `Refusing to overwrite existing immutable release asset "${local.name}" ` +
        `(remote=${existing.digest ?? "unknown"}, local=${expectedDigest})`,
    );
  }

  return { toUpload, skipped };
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const tagIndex = process.argv.indexOf("--tag");
  const tag = tagIndex >= 0 ? process.argv[tagIndex + 1] : process.env.RELEASE_TAG;
  const target = resolveReleaseTarget(tag);
  if (process.env.GITHUB_OUTPUT) {
    const lines = [
      `tag=${target.tag}`,
      `key=${target.key}`,
      `package_name=${target.packageName}`,
      `version=${target.version}`,
      `manifest_path=${target.manifestPath}`,
      `expected_directory=${target.expectedDirectory}`,
      `check_script=${target.checkScript}`,
      `receipt_file=${target.receiptFile}`,
      `tarball_prefix=${target.tarballPrefix}`,
      `artifact_name=${target.artifactName}`,
      `package_url=${target.packageUrl}`,
    ];
    appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`);
  } else {
    console.log(JSON.stringify(target, null, 2));
  }
}
