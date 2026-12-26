import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function inspectPublishedVersion({
  packageName,
  version,
  expectedIntegrity,
  run = (command, args) => spawnSync(command, args, { encoding: "utf8" }),
}) {
  const result = run("npm", [
    "view",
    `${packageName}@${version}`,
    "dist",
    "--json",
    "--registry",
    "https://registry.npmjs.org",
  ]);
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
    return { result: "skipped", message: `Version ${version} already published with matching archive integrity.` };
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

if (resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  const outcome = inspectPublishedVersion({
    packageName: process.env.PACKAGE_NAME || "@auroraview/agent-ui",
    version: process.env.PACKAGE_VERSION,
    expectedIntegrity: process.env.VERIFIED_INTEGRITY,
  });
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `result=${outcome.result}\nmessage=${outcome.message}\n`,
    );
  } else {
    console.log(outcome.message);
  }
}
