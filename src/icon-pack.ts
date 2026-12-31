import { exactDccKey } from "./icons-catalog.js";

export const AGENT_HOST_ICON_SCHEMA = "auroraview.host-icons/v1" as const;
export type AgentHostIconKind = "dcc" | "agent" | "brand" | "provider" | "ui";
interface HostIconStyle {
  aspectRatio?: number;
  monochrome?: boolean;
  pad?: boolean;
  tileBg?: string;
}

export interface AgentHostIconAsset extends HostIconStyle {
  kind: AgentHostIconKind;
  id: string;
  label: string;
  aliases?: readonly string[];
  /** Relative to the verified pack root. This is never derived from a UI label. */
  file: string;
  sha256: string;
}
export interface AgentHostIconPack {
  schema: typeof AGENT_HOST_ICON_SCHEMA;
  version: string;
  icons: readonly AgentHostIconAsset[];
}
export interface AgentHostIconSource extends HostIconStyle {
  src: string;
  label: string;
}
export type AgentHostIconResolver = (kind: AgentHostIconKind, id: string) => AgentHostIconSource | undefined;

function token(kind: AgentHostIconKind, value: string) {
  return kind + ":" + value.trim().toLowerCase().replace(/[ _]+/g, "-");
}

/** Map verified, locally bundled marks to host-approved URLs. No filesystem or network access. */
export function createAgentHostIconResolver(
  pack: AgentHostIconPack, urlFor: (asset: AgentHostIconAsset) => string | undefined,
): AgentHostIconResolver {
  if (pack.schema !== AGENT_HOST_ICON_SCHEMA || !pack.version?.trim() || !Array.isArray(pack.icons)) {
    throw new TypeError("Unsupported host icon pack");
  }
  const entries = new Map<string, AgentHostIconAsset>();
  for (const asset of pack.icons) {
    if (!["dcc", "agent", "brand", "provider", "ui"].includes(asset.kind) || !asset.id?.trim() || !asset.label?.trim()
      || (asset.aspectRatio !== undefined && (!(asset.aspectRatio > 0) || !Number.isFinite(asset.aspectRatio)))
      || !/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:svg|webp|png|jpe?g)$/i.test(asset.file)
      || !/^[a-f0-9]{64}$/i.test(asset.sha256)) throw new TypeError("Invalid host icon descriptor");
    for (const alias of [asset.id, ...asset.aliases ?? []]) {
      const key = token(asset.kind, alias);
      if (!alias.trim() || (entries.has(key) && entries.get(key) !== asset)) {
        throw new TypeError("Ambiguous host icon key: " + key);
      }
      entries.set(key, asset);
    }
  }
  return (kind, id) => {
    const clean = id.trim().replace(/^@+/, "").replace(/^dcc-target:/i, "").replace(/^local-/i, "");
    const base = clean.replace(/[-_\s]+\d+(?:\.\d+)*$/, "");
    const entry = entries.get(token(kind, clean)) ?? entries.get(token(kind, base))
      ?? (kind === "dcc" ? entries.get(token(kind, exactDccKey(clean) ?? "")) : undefined);
    if (!entry) return;
    const src = urlFor(entry);
    const { label, pad, tileBg, aspectRatio, monochrome } = entry;
    return src ? { src, label, pad, tileBg, aspectRatio, monochrome } : undefined;
  };
}
