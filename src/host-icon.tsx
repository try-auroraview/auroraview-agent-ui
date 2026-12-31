"use client";

import { createContext, useContext, useState, type CSSProperties, type ReactNode } from "react";
import { normalizeDccKey, resolveDccMeta, type AgentDccCatalogEntry } from "./icons-catalog.js";
import type { AgentHostIconKind, AgentHostIconResolver, AgentHostIconSource } from "./icon-pack.js";

const IconContext = /*#__PURE__*/ createContext<AgentHostIconResolver | undefined>(undefined);

export interface AgentIconProviderProps {
  resolve: AgentHostIconResolver;
  children: ReactNode;
}

export function AgentIconProvider({ resolve, children }: AgentIconProviderProps) {
  return <IconContext value={resolve}>{children}</IconContext>;
}

export function iconDescription(label: string, decorative?: boolean) {
  return decorative ? { "aria-hidden": true } : { role: "img", "aria-label": label, title: label };
}

export interface AgentHostIconProps {
  kind: AgentHostIconKind;
  name: string;
  size?: number;
  decorative?: boolean;
  className?: string;
  style?: CSSProperties;
  fallback?: ReactNode;
}

function useHostIcon(kind: AgentHostIconKind, name: string, override?: AgentHostIconSource) {
  const resolve = useContext(IconContext);
  const [failed, setFailed] = useState<string>();
  const mark = override ?? resolve?.(kind, name);
  return { mark: mark?.src === failed ? undefined : mark, setFailed };
}

function HostLogo({ mark, size, decorative, className, style, onError, dccId }: {
  mark: AgentHostIconSource;
  size: number;
  decorative?: boolean;
  className?: string;
  style?: CSSProperties;
  onError: () => void;
  dccId?: string;
}) {
  return <span className={["av-agent-dcc-icon", className].filter(Boolean).join(" ")}
    data-dcc-id={dccId} {...iconDescription(mark.label, decorative)}
    style={{ display: "inline-flex", boxSizing: "border-box", flexShrink: 0, overflow: "hidden",
      width: Math.round(size * (mark.aspectRatio ?? 1)), height: size, borderRadius: mark.aspectRatio ? 0 : Math.round(size * 0.24),
      padding: mark.pad ? Math.max(1, Math.round(size * 0.11)) : undefined, backgroundColor: mark.tileBg, ...style }}>
    <img src={mark.src} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} width={size} height={size} decoding="async" draggable={false} onError={onError} />
  </span>;
}

/** Application, provider or product identity from a host-owned pack. */
export function AgentHostIcon({ kind, name, size = 20, fallback, ...props }: AgentHostIconProps) {
  const { mark, setFailed } = useHostIcon(kind, name);
  if (mark?.monochrome) {
    // External SVGs used as images do not inherit the surrounding text color.
    const mask = "url(" + JSON.stringify(mark.src) + ") center / contain no-repeat";
    return <span className={props.className} {...iconDescription(mark.label, props.decorative)}
      style={{ display: "inline-block", flexShrink: 0, width: size, height: size,
        backgroundColor: "currentColor", mask, WebkitMask: mask, ...props.style }} />;
  }
  return mark ? <HostLogo {...props} size={size} mark={mark} onError={() => setFailed(mark.src)} />
    : <>{fallback ?? <span aria-hidden={props.decorative || undefined}>{name}</span>}</>;
}

export interface AgentDccIconProps {
  app: string;
  size?: number;
  /** An explicit host override takes precedence over a scoped provider. */
  customLogoResolver?: (canonicalId: string, meta?: AgentDccCatalogEntry) => string | undefined;
  bare?: boolean;
  decorative?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function useDccIcon({ app, customLogoResolver }: AgentDccIconProps) {
  const key = normalizeDccKey(app);
  const meta = resolveDccMeta(key);
  const label = meta?.name ?? (app || "DCC");
  const src = customLogoResolver?.(key, meta);
  const host = useHostIcon("dcc", app, src ? { src, label } : undefined);
  return { ...host, key, meta, label };
}

/** Same sizing, naming, failure fallback and host priority for eager and lazy clients. */
export function DccIconFrame({ identity, children, app, size = 20, bare, decorative, className, style }: AgentDccIconProps & {
  identity: ReturnType<typeof useDccIcon>;
  children?: ReactNode;
}) {
  const { key, label, meta, mark, setFailed } = identity;
  if (mark) return <HostLogo mark={mark} dccId={key} size={size} decorative={decorative}
    className={className} style={style} onError={() => setFailed(mark.src)} />;
  const accent = meta?.accent ?? "var(--av-agent-link, #7da2d6)";
  const tile = !bare || !children;
  return <span className={["av-agent-dcc-icon", tile && "av-agent-dcc-tile",
    !children && "av-agent-dcc-monogram", className].filter(Boolean).join(" ")}
    data-dcc-id={key} data-bare={!tile || undefined} {...iconDescription(label, decorative)}
    style={{
      display: "inline-grid", placeItems: "center", boxSizing: "border-box", flexShrink: 0,
      width: size, height: size, color: accent, "--av-dcc-accent": accent,
      borderRadius: tile ? Math.max(4, Math.round(size * 0.24)) : undefined,
      background: tile ? "color-mix(in srgb, currentColor 13%, transparent)" : undefined,
      border: tile ? "1px solid color-mix(in srgb, currentColor 28%, transparent)" : undefined,
      fontSize: !children ? Math.max(8, Math.round(size * 0.44)) : undefined, ...style,
    } as CSSProperties}>
    {children ?? meta?.monogram ?? String(app || "DC").slice(0, 2).toUpperCase()}
  </span>;
}
