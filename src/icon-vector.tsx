"use client";

import type { CSSProperties } from "react";
import { AgentHostIcon, iconDescription } from "./host-icon.js";
import { SURFACE_GLYPHS, type AgentSvgSpec } from "./icons-data.js";

interface VectorProps {
  spec: AgentSvgSpec;
  line?: boolean;
  width: number;
  height: number;
  decorative?: boolean;
  title?: string;
  style?: CSSProperties;
  className?: string;
}

/** The caller selects a bundled definition. No surface data becomes SVG markup. */
export function Vector({ spec, line, width, height, decorative, title, style, className }: VectorProps) {
  return <svg viewBox={spec.viewBox} width={width} height={height}
    className={["av-agent-icon-svg", className].filter(Boolean).join(" ")} style={style}
    {...(line && { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" })}
    {...iconDescription(title ?? spec.title, decorative)}
    dangerouslySetInnerHTML={{ __html: spec.body }} />;
}

/** Keep action rows independent of the full tool and DCC inventories. */
export function SurfaceGlyph({ name, size = 16 }: { name: keyof typeof SURFACE_GLYPHS; size?: number }) {
  return <AgentHostIcon kind="ui" name={name} size={size} decorative
    fallback={<Vector spec={SURFACE_GLYPHS[name]} line decorative width={size} height={size} className="av-agent-tool-icon" />} />;
}
