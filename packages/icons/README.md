# @auroraview/icons

The standalone icon package and Agent UI use the same artwork, DCC catalog
and host icon resolution. The standalone package has no runtime dependencies
for the catalog, host pack resolver, raw SVGs, sprite and manifest. The React
entry points require the React peer.

## Install

Use Node.js 22.12 or newer. Install the
[published package](https://www.npmjs.com/package/@auroraview/icons) and
commit the lockfile.

```sh
npm install --save-exact @auroraview/icons
```

For React 19 applications, import individual glyphs by subpath. Use the
`catalog` and `host` modules without React in build tools and native hosts.
The [GitHub release](https://github.com/try-auroraview/auroraview-agent-ui/releases)
for each `icons-v<version>` tag provides the same archive and a SHA-256 checksum.

```tsx
import { MayaIcon } from "@auroraview/icons/dcc/maya";
import { DockLeftIcon } from "@auroraview/icons/ui/dock-left";
import { DccBuddyMark } from "@auroraview/icons/brand/dcc-buddy-mark";
import { DccIcon, ToolIcon, BrandIcon } from "@auroraview/icons/dynamic";
import { exactDccKey, normalizeDccKey, resolveDccMeta } from "@auroraview/icons/catalog";
import { createAgentHostIconResolver } from "@auroraview/icons/host";
```

Individual modules support `size`, `title` and `decorative`. Wide wordmarks keep
their aspect ratio. Use `decorative` next to an equivalent label. Give every
icon-only action a name on the button. Use a text label below 16 px and reserve
at least 192 px for a product wordmark.

## Maintaining the package

Install dependencies at the repository root. Run `npm run build:icons` from
that root or `npm run build` in this package. The build compiles the shared
TypeScript sources and needs no other checkout or network connection.

| Source | Purpose |
| --- | --- |
| `src/icons-data.ts` | Brand vectors, tool strokes and DCC workflow geometry |
| `src/icons-catalog.ts` | Host IDs, exact aliases, version suffixes and display search |
| `src/icon-pack.ts` and `src/host-icon.tsx` | Offline host manifest contract and shared React frame |
| `packages/icons/artwork.lock.json` | Studio revision, source SHA-256 values and expected mark digests |

To verify against an offline checkout from the repository root, run
`node packages/icons/scripts/sync-artwork.mjs <artwork-checkout> --check`.
For an intentional change use `--update <full-commit-id>` in place of
`--check`. Review the lock and vectors together. The DCC Buddy conversation
symbol uses currentColor for its foreground. The desktop tile and organization
mark keep their distinct source artwork.

The manifest describes every asset and its digest. The catalog also covers
hosts represented by a monogram. Use `AgentIconProvider` from the dynamic
entry with a verified private host resolver for authorized local assets.
Third-party vendor logos stay in their host package with its notices. MIT
code licensing conveys no trademark rights or endorsement.
