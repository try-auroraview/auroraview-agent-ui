"use client";

import { memo, type CSSProperties } from "react";
import { DccIconFrame, useDccIcon, type AgentDccIconProps } from "./host-icon.js";
import { Vector } from "./icon-vector.js";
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

export { AgentIconProvider, AgentHostIcon, type AgentHostIconProps, type AgentIconProviderProps } from "./host-icon.js";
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

export const AgentBrandMark = /*#__PURE__*/ memo(function AgentBrandMark({
  name, size = 20, width, height = size, className = "", ...props
}: AgentBrandMarkProps) {
  const spec = AGENT_BRAND_SVGS[name];
  const [, , w, h] = spec.viewBox.split(" ").map(Number);
  return <Vector {...props} spec={spec} width={width ?? Math.round(height * w / h)} height={height}
    className={"av-agent-brand-mark " + className} />;
});

export interface AgentToolIconProps extends Omit<AgentBrandMarkProps, "name" | "width" | "height"> {
  name: AgentToolIconName;
}

export const AgentToolIcon = /*#__PURE__*/ memo(function AgentToolIcon({
  name, size = 16, className = "", ...props
}: AgentToolIconProps) {
  return <Vector {...props} spec={AGENT_TOOL_SVGS[name]} line width={size} height={size}
    className={"av-agent-tool-icon " + className} />;
});

export type { AgentDccIconProps };

export const AgentDccIcon = /*#__PURE__*/ memo(function AgentDccIcon(props: AgentDccIconProps) {
  const identity = useDccIcon(props);
  const spec = Object.hasOwn(AGENT_DCC_SVGS, identity.key) ? AGENT_DCC_SVGS[identity.key] : undefined;
  const size = props.size ?? 20;
  const inner = props.bare ? size : Math.round(size * 0.72);
  return <DccIconFrame {...props} identity={identity}>
    {spec && <Vector spec={spec} line decorative width={inner} height={inner} />}
  </DccIconFrame>;
});
