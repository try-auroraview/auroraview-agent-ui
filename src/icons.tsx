"use client";

import { memo, type CSSProperties } from "react";
import {
  AGENT_DCC_CATALOG,
  exactDccKey,
  normalizeDccKey,
  resolveDccMeta,
  type AgentDccCatalogEntry,
  type AgentDccCategory,
} from "./icons-catalog.js";
import {
  AGENT_BRAND_SVGS,
  AGENT_DCC_SVGS,
  AGENT_TOOL_SVGS,
  type AgentBrandIconName,
  type AgentToolIconName,
} from "./icons-data.js";

export {
  AGENT_BRAND_SVGS,
  AGENT_DCC_CATALOG,
  AGENT_DCC_SVGS,
  AGENT_TOOL_SVGS,
  exactDccKey,
  normalizeDccKey,
  resolveDccMeta,
  type AgentBrandIconName,
  type AgentDccCatalogEntry,
  type AgentDccCategory,
  type AgentToolIconName,
};

export interface AgentBrandMarkProps {
  name: AgentBrandIconName;
  size?: number;
  width?: number;
  height?: number;
  title?: string;
  decorative?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** Studio-owned product brand mark & lockup component (DCC Buddy, DCC-MCP, CueMesh, BodyPaint, AuroraView). */
export const AgentBrandMark = /*#__PURE__*/ memo(function AgentBrandMark({
  name, size = 20, width, height, title, decorative = false, className, style,
}: AgentBrandMarkProps) {
  const spec = AGENT_BRAND_SVGS[name];
  const isWide = spec.viewBox.startsWith("0 0 421");
  const resolvedH = height ?? size;
  const resolvedW = width ?? (isWide ? Math.round((resolvedH * 421) / 96) : size);
  return <svg
    className={["av-agent-icon-svg av-agent-brand-mark", className].filter(Boolean).join(" ")}
    viewBox={spec.viewBox}
    width={resolvedW}
    height={resolvedH}
    role={decorative ? undefined : "img"}
    aria-hidden={decorative ? true : undefined}
    aria-label={decorative ? undefined : (title ?? spec.title)}
    style={style}
    dangerouslySetInnerHTML={{ __html: spec.body }}
  />;
});

export interface AgentToolIconProps {
  name: AgentToolIconName;
  size?: number;
  title?: string;
  decorative?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** Precision 1.5px stroke Studio UI, BodyPaint, live viewport, browser, and agent HUD icon. */
export const AgentToolIcon = /*#__PURE__*/ memo(function AgentToolIcon({
  name, size = 16, title, decorative = false, className, style,
}: AgentToolIconProps) {
  const spec = AGENT_TOOL_SVGS[name];
  return <svg
    className={["av-agent-icon-svg av-agent-tool-icon", className].filter(Boolean).join(" ")}
    viewBox={spec.viewBox}
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    role={decorative ? undefined : "img"}
    aria-hidden={decorative ? true : undefined}
    aria-label={decorative ? undefined : (title ?? spec.title)}
    style={style}
    dangerouslySetInnerHTML={{ __html: spec.body }}
  />;
});

export interface AgentDccIconProps {
  /** Any canonical ID, display name, or alias (e.g. `"maya-2025"`, `"SideFX Houdini"`, `"BodyPaint"`). */
  app: string;
  size?: number;
  /** Optional host hook to supply local authorized vendor marks without bundling third-party logos in MIT npm. */
  customLogoResolver?: (canonicalId: string, meta?: AgentDccCatalogEntry) => string | undefined;
  /** Render the bare workflow vector without the subtle tinted badge frame. */
  bare?: boolean;
  decorative?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** Unified 49-app DCC host icon: original MIT workflow vector, optional host custom resolver, and monogram fallback. */
export const AgentDccIcon = /*#__PURE__*/ memo(function AgentDccIcon({
  app, size = 20, customLogoResolver, bare = false, decorative = false, className, style,
}: AgentDccIconProps) {
  const key = normalizeDccKey(app);
  const meta = resolveDccMeta(key);
  const label = meta?.name ?? app;
  const accent = meta?.accent ?? "var(--av-agent-link, #7da2d6)";
  const customUrl = customLogoResolver?.(key, meta);
  const workflow = AGENT_DCC_SVGS[key];
  const radius = Math.max(4, Math.round(size * 0.24));

  if (customUrl) {
    return <span
      className={["av-agent-dcc-icon", className].filter(Boolean).join(" ")}
      data-dcc-id={key}
      title={decorative ? undefined : label}
      style={{ width: size, height: size, borderRadius: radius, ...style }}>
      <img src={customUrl} alt={decorative ? "" : label} width={size} height={size}
        loading="lazy" decoding="async" draggable={false} />
    </span>;
  }

  if (workflow) {
    const inner = <svg
      className="av-agent-icon-svg"
      viewBox={workflow.viewBox}
      width={bare ? size : Math.round(size * 0.72)}
      height={bare ? size : Math.round(size * 0.72)}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: workflow.body }}
    />;
    if (bare) {
      return <span className={["av-agent-dcc-icon", className].filter(Boolean).join(" ")}
        data-dcc-id={key} data-bare="true"
        role={decorative ? undefined : "img"} aria-label={decorative ? undefined : label}
        aria-hidden={decorative ? true : undefined} title={decorative ? undefined : label}
        style={{ width: size, height: size, color: accent, ...style }}>
        {inner}
      </span>;
    }
    return <span
      className={["av-agent-dcc-icon av-agent-dcc-tile", className].filter(Boolean).join(" ")}
      data-dcc-id={key}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? true : undefined}
      title={decorative ? undefined : label}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        "--av-dcc-accent": accent,
        ...style,
      } as CSSProperties}>
      {inner}
    </span>;
  }

  const monogram = meta?.monogram ?? String(app || "DC").slice(0, 2).toUpperCase();
  return <span
    className={["av-agent-dcc-icon av-agent-dcc-tile av-agent-dcc-monogram", className].filter(Boolean).join(" ")}
    data-dcc-id={key}
    role={decorative ? undefined : "img"}
    aria-label={decorative ? undefined : label}
    aria-hidden={decorative ? true : undefined}
    title={decorative ? undefined : label}
    style={{
      width: size,
      height: size,
      borderRadius: radius,
      fontSize: `${Math.max(8, Math.round(size * 0.44))}px`,
      "--av-dcc-accent": accent,
      ...style,
    } as CSSProperties}>
    {monogram}
  </span>;
});
