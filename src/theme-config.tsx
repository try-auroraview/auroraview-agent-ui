"use client";

import {
  createContext,
  useContext,
  useId,
  useMemo,
  type CSSProperties,
  type ReactNode,
} from "react";
import { AgentOverlayProvider } from "./overlay-context.js";

export type AgentColorTheme = "dark" | "light";
export type AgentPalette = "neutral" | "warm" | "cool" | "high-contrast";
export type AgentChatSkin =
  | "minimal"
  | "studio"
  | "claude"
  | "graphite"
  | "compact-td"
  | "editorial";
export type AgentDensity = "compact" | "comfortable" | "spacious";
export type AgentRadius = "sharp" | "medium" | "soft";
export type AgentFontWeight = "440" | "450" | "500";
export type AgentChatDecoration = "none" | "constellation";
export type AgentActivityDisplayMode = "cards" | "trace" | "minimal" | "hidden";
export type AgentDockPosition = "left" | "right" | "bottom" | "floating";

export interface AgentUiConfig {
  theme: AgentColorTheme;
  palette: AgentPalette;
  skin: AgentChatSkin;
  density: AgentDensity;
  radius: AgentRadius;
  weight: AgentFontWeight;
  decoration: AgentChatDecoration;
  activityMode: AgentActivityDisplayMode;
  dock?: AgentDockPosition;
  tokens?: Readonly<Record<string, string>>;
}

export interface AgentSkinPreset {
  id: AgentChatSkin;
  label: string;
  description: string;
  previewAccent: string;
}

export interface AgentPalettePreset {
  id: AgentPalette;
  label: string;
  description: string;
  darkSwatches: [string, string, string];
  lightSwatches: [string, string, string];
}

export const AGENT_DEFAULT_UI_CONFIG: Required<Omit<AgentUiConfig, "tokens" | "dock">> = {
  theme: "dark",
  palette: "neutral",
  skin: "minimal",
  density: "comfortable",
  radius: "medium",
  weight: "450",
  decoration: "none",
  activityMode: "cards",
};

export const AGENT_SKIN_PRESETS: readonly AgentSkinPreset[] = [
  {
    id: "minimal",
    label: "Minimal",
    description: "Codex-style clean stream with calm margins",
    previewAccent: "#7cb4ff",
  },
  {
    id: "studio",
    label: "Studio",
    description: "Antigravity & DCC Buddy double-framed matte",
    previewAccent: "#16b9e6",
  },
  {
    id: "claude",
    label: "Claude",
    description: "Warm spacious editorial column with elevated composer",
    previewAccent: "#d97757",
  },
  {
    id: "graphite",
    label: "Graphite",
    description: "Technical DCC dock with crisp corners",
    previewAccent: "#60a5fa",
  },
  {
    id: "compact-td",
    label: "Compact TD",
    description: "Ultra-dense Channel Box & parameter pane dock",
    previewAccent: "#f59e0b",
  },
  {
    id: "editorial",
    label: "Editorial",
    description: "Long-form report layout with subtle turn rules",
    previewAccent: "#8b5cf6",
  },
];

export const AGENT_PALETTE_PRESETS: readonly AgentPalettePreset[] = [
  {
    id: "neutral",
    label: "Neutral",
    description: "Balanced matte workbench surfaces",
    darkSwatches: ["#18181b", "#202024", "#f0f0f2"],
    lightSwatches: ["#ffffff", "#f4f4f1", "#161615"],
  },
  {
    id: "warm",
    label: "Warm",
    description: "Parchment & charcoal tones with terracotta accent",
    darkSwatches: ["#1c1b18", "#262420", "#d97757"],
    lightSwatches: ["#faf9f5", "#f0eee6", "#c96442"],
  },
  {
    id: "cool",
    label: "Cool",
    description: "Precision slate surfaces with steel blue focus",
    darkSwatches: ["#0f1117", "#171b24", "#60a5fa"],
    lightSwatches: ["#f8fafc", "#eef2f6", "#2563eb"],
  },
  {
    id: "high-contrast",
    label: "High Contrast",
    description: "Maximum legibility with crisp borders and focus rings",
    darkSwatches: ["#09090b", "#141418", "#ffffff"],
    lightSwatches: ["#ffffff", "#f1f1f4", "#000000"],
  },
];

const SAFE_CSS_TOKEN_RE = /^--[a-zA-Z0-9_-]+$/;

function sanitizeCssTokens(
  tokens: Readonly<Record<string, string>> | undefined,
): Record<string, string> | undefined {
  if (!tokens) return undefined;
  let safe: Record<string, string> | undefined;
  for (const [key, value] of Object.entries(tokens)) {
    if (SAFE_CSS_TOKEN_RE.test(key) && typeof value === "string") {
      safe ??= {};
      safe[key] = value;
    }
  }
  return safe;
}

function mergeAgentUiConfig(
  base: AgentUiConfig,
  overrides?: Partial<AgentUiConfig>,
): AgentUiConfig {
  if (!overrides) return base;
  const baseTokens = sanitizeCssTokens(base.tokens);
  const overrideTokens = sanitizeCssTokens(overrides.tokens);
  const mergedTokens =
    baseTokens || overrideTokens
      ? { ...(baseTokens ?? {}), ...(overrideTokens ?? {}) }
      : undefined;
  const dock = overrides.dock !== undefined ? overrides.dock : base.dock;

  return {
    theme: overrides.theme ?? base.theme,
    palette: overrides.palette ?? base.palette,
    skin: overrides.skin ?? base.skin,
    density: overrides.density ?? base.density,
    radius: overrides.radius ?? base.radius,
    weight: overrides.weight ?? base.weight,
    decoration: overrides.decoration ?? base.decoration,
    activityMode: overrides.activityMode ?? base.activityMode,
    ...(dock !== undefined ? { dock } : {}),
    ...(mergedTokens ? { tokens: mergedTokens } : {}),
  };
}

const AgentUiConfigContext = createContext<AgentUiConfig>(AGENT_DEFAULT_UI_CONFIG);

export function useAgentUiConfig(): AgentUiConfig {
  return useContext(AgentUiConfigContext);
}

export interface AgentThemeProviderProps {
  config?: Partial<AgentUiConfig>;
  onOcclusionChange?: (occluded: boolean, count: number) => void;
  as?: "div" | "section" | "main";
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

export function AgentThemeProvider({
  config,
  onOcclusionChange,
  as = "div",
  className,
  style,
  children,
}: AgentThemeProviderProps) {
  const parent = useContext(AgentUiConfigContext);
  const resolved = useMemo(() => mergeAgentUiConfig(parent, config), [parent, config]);

  const mergedStyle = useMemo<CSSProperties | undefined>(() => {
    const safeTokens = sanitizeCssTokens(resolved.tokens);
    if (!safeTokens && !style) return undefined;
    return { ...(safeTokens ?? {}), ...(style ?? {}) } as CSSProperties;
  }, [resolved.tokens, style]);

  const Element = as;
  const content = onOcclusionChange ? (
    <AgentOverlayProvider onOcclusionChange={onOcclusionChange}>{children}</AgentOverlayProvider>
  ) : (
    children
  );

  return (
    <AgentUiConfigContext.Provider value={resolved}>
      <Element
        className={className ? `av-agent-theme-root ${className}` : "av-agent-theme-root"}
        style={mergedStyle}
        data-agent-theme={resolved.theme}
        data-agent-palette={resolved.palette}
        data-agent-skin={resolved.skin}
        data-agent-density={resolved.density}
        data-agent-radius={resolved.radius}
        data-agent-weight={resolved.weight}
        data-agent-decoration={resolved.decoration}
        data-agent-activity-mode={resolved.activityMode}
        data-dcc-dock={resolved.dock}
      >
        {content}
      </Element>
    </AgentUiConfigContext.Provider>
  );
}

export interface AgentAppearancePanelLabels {
  heading: string;
  reset: string;
  theme: string;
  themeDark: string;
  themeLight: string;
  palette: string;
  skin: string;
  density: string;
  densityCompact: string;
  densityComfortable: string;
  densitySpacious: string;
  radius: string;
  radiusSharp: string;
  radiusMedium: string;
  radiusSoft: string;
  activityMode: string;
  activityCards: string;
  activityTrace: string;
  activityMinimal: string;
  activityHidden: string;
  decoration: string;
  decorationNone: string;
  decorationConstellation: string;
}

const DEFAULT_APPEARANCE_LABELS: AgentAppearancePanelLabels = {
  heading: "Appearance",
  reset: "Reset",
  theme: "Theme",
  themeDark: "Dark",
  themeLight: "Light",
  palette: "Palette",
  skin: "Skin",
  density: "Density",
  densityCompact: "Compact",
  densityComfortable: "Comfortable",
  densitySpacious: "Spacious",
  radius: "Corner Radius",
  radiusSharp: "Sharp",
  radiusMedium: "Medium",
  radiusSoft: "Soft",
  activityMode: "Activity View",
  activityCards: "Cards",
  activityTrace: "Trace",
  activityMinimal: "Minimal",
  activityHidden: "Hidden",
  decoration: "Decoration",
  decorationNone: "None",
  decorationConstellation: "Constellation",
};

export interface AgentAppearancePanelProps {
  value: Partial<AgentUiConfig>;
  onChange: (patch: Partial<AgentUiConfig>) => void;
  onReset?: () => void;
  showActivityMode?: boolean;
  showDecoration?: boolean;
  labels?: Partial<AgentAppearancePanelLabels>;
  className?: string;
}

export function AgentAppearancePanel({
  value,
  onChange,
  onReset,
  showActivityMode = true,
  showDecoration = true,
  labels,
  className,
}: AgentAppearancePanelProps) {
  const headingId = useId();
  const contextConfig = useAgentUiConfig();
  const resolved = useMemo(() => mergeAgentUiConfig(contextConfig, value), [contextConfig, value]);
  const text = useMemo(() => ({ ...DEFAULT_APPEARANCE_LABELS, ...labels }), [labels]);

  const themeOptions: readonly { id: AgentColorTheme; label: string }[] = [
    { id: "dark", label: text.themeDark },
    { id: "light", label: text.themeLight },
  ];

  const densityOptions: readonly { id: AgentDensity; label: string }[] = [
    { id: "compact", label: text.densityCompact },
    { id: "comfortable", label: text.densityComfortable },
    { id: "spacious", label: text.densitySpacious },
  ];

  const radiusOptions: readonly { id: AgentRadius; label: string }[] = [
    { id: "sharp", label: text.radiusSharp },
    { id: "medium", label: text.radiusMedium },
    { id: "soft", label: text.radiusSoft },
  ];

  const activityOptions: readonly { id: AgentActivityDisplayMode; label: string }[] = [
    { id: "cards", label: text.activityCards },
    { id: "trace", label: text.activityTrace },
    { id: "minimal", label: text.activityMinimal },
    { id: "hidden", label: text.activityHidden },
  ];

  const decorationOptions: readonly { id: AgentChatDecoration; label: string }[] = [
    { id: "none", label: text.decorationNone },
    { id: "constellation", label: text.decorationConstellation },
  ];

  return (
    <section
      className={
        className ? `av-agent-appearance-panel ${className}` : "av-agent-appearance-panel"
      }
      aria-labelledby={headingId}
    >
      <div className="av-agent-appearance-header">
        <h3 id={headingId} className="av-agent-appearance-title">
          {text.heading}
        </h3>
        {onReset && (
          <button
            type="button"
            className="av-agent-appearance-reset"
            onClick={onReset}
          >
            {text.reset}
          </button>
        )}
      </div>

      <fieldset className="av-agent-appearance-group" data-group="theme">
        <legend className="av-agent-appearance-legend">{text.theme}</legend>
        <div className="av-agent-appearance-segmented">
          {themeOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              className="av-agent-appearance-segment"
              data-option={option.id}
              aria-pressed={resolved.theme === option.id}
              onClick={() => onChange({ theme: option.id })}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="av-agent-appearance-group" data-group="palette">
        <legend className="av-agent-appearance-legend">{text.palette}</legend>
        <div className="av-agent-appearance-palettes">
          {AGENT_PALETTE_PRESETS.map((preset) => {
            const swatches =
              resolved.theme === "light" ? preset.lightSwatches : preset.darkSwatches;
            return (
              <button
                key={preset.id}
                type="button"
                className="av-agent-appearance-palette"
                data-option={preset.id}
                aria-pressed={resolved.palette === preset.id}
                onClick={() => onChange({ palette: preset.id })}
              >
                <span className="av-agent-appearance-swatches" aria-hidden="true">
                  {swatches.map((color, index) => (
                    <span
                      key={index}
                      className="av-agent-appearance-swatch"
                      data-swatch-index={index}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </span>
                <span className="av-agent-appearance-palette-meta">
                  <strong>{preset.label}</strong>
                  <small>{preset.description}</small>
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="av-agent-appearance-group" data-group="skin">
        <legend className="av-agent-appearance-legend">{text.skin}</legend>
        <div className="av-agent-appearance-skins">
          {AGENT_SKIN_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="av-agent-appearance-skin-card"
              data-option={preset.id}
              aria-pressed={resolved.skin === preset.id}
              onClick={() => onChange({ skin: preset.id })}
            >
              <span className="av-agent-appearance-skin-head">
                <strong>{preset.label}</strong>
                <span
                  className="av-agent-appearance-skin-accent"
                  style={{ backgroundColor: preset.previewAccent }}
                  aria-hidden="true"
                />
              </span>
              <small>{preset.description}</small>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="av-agent-appearance-group" data-group="density">
        <legend className="av-agent-appearance-legend">{text.density}</legend>
        <div className="av-agent-appearance-segmented">
          {densityOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              className="av-agent-appearance-segment"
              data-option={option.id}
              aria-pressed={resolved.density === option.id}
              onClick={() => onChange({ density: option.id })}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="av-agent-appearance-group" data-group="radius">
        <legend className="av-agent-appearance-legend">{text.radius}</legend>
        <div className="av-agent-appearance-segmented">
          {radiusOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              className="av-agent-appearance-segment"
              data-option={option.id}
              aria-pressed={resolved.radius === option.id}
              onClick={() => onChange({ radius: option.id })}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      {showActivityMode && (
        <fieldset className="av-agent-appearance-group" data-group="activityMode">
          <legend className="av-agent-appearance-legend">{text.activityMode}</legend>
          <div className="av-agent-appearance-segmented">
            {activityOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                className="av-agent-appearance-segment"
                data-option={option.id}
                aria-pressed={resolved.activityMode === option.id}
                onClick={() => onChange({ activityMode: option.id })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {showDecoration && (
        <fieldset className="av-agent-appearance-group" data-group="decoration">
          <legend className="av-agent-appearance-legend">{text.decoration}</legend>
          <div className="av-agent-appearance-segmented">
            {decorationOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                className="av-agent-appearance-segment"
                data-option={option.id}
                aria-pressed={resolved.decoration === option.id}
                onClick={() => onChange({ decoration: option.id })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </section>
  );
}
