/** Delegates to the shared real AV-UI-STD v1.0 audit runner (DOM, contrast, touch, axe, interactions). */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const result = spawnSync(
  process.execPath,
  [
    path.join(root, "scripts/ui-acceptance-audit.mjs"),
    "--target", "media-preview",
    "--out", path.join(root, "audit-media-preview"),
    "--profiles", "dcc-dock-narrow,desktop-standard",
    "--themes", "dark,light",
  ],
  { cwd: root, stdio: "inherit" },
);
if (result.error) throw result.error;
process.exit(result.status ?? 1);
