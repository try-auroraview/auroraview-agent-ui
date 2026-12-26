# `@auroraview/icons`

Single-source-of-truth, zero-bloat MIT icon & brand resource package shared across `@auroraview/agent-ui`, `dcc-mcp-desktop`, `DCC Buddy · 纹理绘画` (`BodyPaint`), DCC host WebViews, and documentation sites.

## Why this architecture

- **Per-icon ESM + `sideEffects: false`**: static imports such as `@auroraview/icons/dcc/maya` or `@auroraview/icons/ui/brush` pull `< 1.2 KB` each.
- **Dynamic lazy loader (`@auroraview/icons/dynamic`)**: runtime-discovered DCC hosts (49-app catalog) load on demand via `import()` with an in-memory cache — zero initial bundle overhead.
- **Multi-target outputs for non-React runtimes**: builds raw optimized `.svg` files (`dist/svg/`), a combined `<symbol>` `dist/sprite.svg`, and `dist/manifest.json` with SHA-256 digests so Rust (`BodyPaint`), Python, Qt, and static docs consume the exact same geometry.
- **Clean MIT boundary**: contains only Studio-owned brand marks (`DCC Buddy`, `DCC-MCP`, `CueMesh`, `BodyPaint`, `AuroraView`), original 1.5px Studio UI/creative tool icons, and original geometric DCC workflow marks + monogram fallback. Third-party commercial or copyleft vendor logos remain outside this MIT package and may be injected by private hosts via `customLogoResolver`.

## Usage

```tsx
// 1. Static tree-shakable React import (< 1 KB)
import { MayaIcon } from "@auroraview/icons/dcc/maya";
import { BrushIcon } from "@auroraview/icons/ui/brush";
import { DccBuddyMark } from "@auroraview/icons/brand/dcc-buddy-mark";

// 2. Runtime lazy loader for dynamically discovered DCC instances
import { DccIcon, ToolIcon, BrandIcon } from "@auroraview/icons/dynamic";

// 3. Zero-React catalog normalization (Node / Rust codegen / Workers)
import { normalizeDccKey, resolveDccMeta, DCC_ICON_CATALOG } from "@auroraview/icons/catalog";
```
