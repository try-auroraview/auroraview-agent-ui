"use client";

import { useMemo, useState, type ReactNode } from "react";
import { isSafeOnboardingUrl } from "./onboarding.js";

export interface AgentMultiEngineModelOption {
  id: string;
  label: string;
  badge?: string;
}

export interface AgentMultiEngineProviderOption {
  id: string;
  name: string;
  shortLabel: string;
  accentColor?: string;
  icon?: ReactNode;
  installed?: boolean;
  downloadUrl?: string;
  models: readonly AgentMultiEngineModelOption[];
}

export interface AgentMultiEngineEffortOption {
  value: string;
  label: string;
}

export const AGENT_MULTI_ENGINE_DEFAULT_EFFORTS: readonly AgentMultiEngineEffortOption[] = [
  { value: "default", label: "Default" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "xhigh", label: "Max" },
];

export interface AgentMultiEnginePickerLabels {
  searchPlaceholder?: string;
  refreshLabel?: string;
  effortHeader?: string;
  notInstalledHint?: string;
  officialDownload?: string;
  emptyModels?: string;
}

export interface AgentMultiEnginePickerProps {
  providers: readonly AgentMultiEngineProviderOption[];
  selectedProviderId: string;
  selectedModelId: string;
  selectedEffort: string;
  efforts?: readonly AgentMultiEngineEffortOption[];
  onChange: (next: { providerId: string; modelId: string; effort: string }) => void;
  onOpenDownload?: (url: string, provider: AgentMultiEngineProviderOption) => void;
  onRefresh?: () => void;
  labels?: AgentMultiEnginePickerLabels;
  className?: string;
}

/**
 * Responsive 3-column engine selector (Provider Rail | Searchable Models | Reasoning Effort)
 * that stacks smoothly on narrow AuroraView DCC sidebars (340-420px).
 * Missing local runtimes display a safe official download CTA without fragile migration flows.
 */
export function AgentMultiEnginePicker({
  providers,
  selectedProviderId,
  selectedModelId,
  selectedEffort,
  efforts = AGENT_MULTI_ENGINE_DEFAULT_EFFORTS,
  onChange,
  onOpenDownload,
  onRefresh,
  labels,
  className,
}: AgentMultiEnginePickerProps) {
  const [query, setQuery] = useState("");

  const activeProvider = useMemo(
    () => providers.find((p) => p.id === selectedProviderId) ?? providers[0] ?? null,
    [providers, selectedProviderId],
  );

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return (activeProvider?.models ?? []).map((m) => ({
        provider: activeProvider!,
        model: m,
      }));
    }
    const matches: Array<{
      provider: AgentMultiEngineProviderOption;
      model: AgentMultiEngineModelOption;
    }> = [];
    for (const provider of providers) {
      for (const model of provider.models) {
        if (
          model.label.toLowerCase().includes(q) ||
          model.id.toLowerCase().includes(q) ||
          provider.name.toLowerCase().includes(q)
        ) {
          matches.push({ provider, model });
        }
      }
    }
    return matches;
  }, [activeProvider, providers, query]);

  const showDownload =
    Boolean(activeProvider) &&
    activeProvider?.installed === false &&
    isSafeOnboardingUrl(activeProvider.downloadUrl) &&
    Boolean(onOpenDownload);

  return (
    <div
      data-slot="engine-picker"
      className={className ? `av-agent-engine-picker ${className}` : "av-agent-engine-picker"}
    >
      <div className="av-agent-engine-search-row">
        <input
          type="search"
          data-slot="engine-picker-search"
          value={query}
          onChange={(ev) => setQuery(ev.target.value)}
          placeholder={labels?.searchPlaceholder ?? "Search engines and models..."}
          aria-label={labels?.searchPlaceholder ?? "Search engines and models"}
          className="av-agent-engine-search"
        />
        {onRefresh ? (
          <button
            type="button"
            data-slot="engine-picker-refresh"
            onClick={onRefresh}
            aria-label={labels?.refreshLabel ?? "Refresh detected engines"}
            title={labels?.refreshLabel ?? "Refresh detected engines"}
            className="av-agent-engine-refresh"
          >
            ↻
          </button>
        ) : null}
      </div>

      <div className="av-agent-engine-grid">
        {/* Column 1: Provider Rail */}
        <div
          role="tablist"
          aria-label="Engine providers"
          className="av-agent-engine-providers"
        >
          {providers.map((provider) => {
            const active = provider.id === activeProvider?.id;
            return (
              <button
                key={provider.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-provider-id={provider.id}
                data-active={active ? "true" : undefined}
                title={provider.name}
                onClick={() => {
                  const firstModel = provider.models[0]?.id ?? selectedModelId;
                  onChange({
                    providerId: provider.id,
                    modelId: firstModel,
                    effort: selectedEffort,
                  });
                }}
                className="av-agent-engine-provider-btn"
              >
                <span
                  className="av-agent-engine-provider-badge"
                  style={provider.accentColor ? { color: provider.accentColor } : undefined}
                >
                  {provider.icon ?? provider.shortLabel}
                </span>
                {provider.installed ? (
                  <span className="av-agent-engine-installed-dot" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Column 2: Searchable Model List */}
        <div role="listbox" aria-label="Models" className="av-agent-engine-models">
          {showDownload && activeProvider ? (
            <div data-slot="engine-picker-download-banner" className="av-agent-engine-download">
              <span className="av-agent-engine-download-hint">
                {labels?.notInstalledHint ?? `${activeProvider.name} not detected locally`}
              </span>
              <button
                type="button"
                data-slot="engine-picker-download-btn"
                onClick={() => onOpenDownload?.(activeProvider.downloadUrl!, activeProvider)}
                className="av-agent-engine-download-btn"
              >
                {labels?.officialDownload ?? "Official Download ↗"}
              </button>
            </div>
          ) : null}

          {filteredModels.length === 0 ? (
            <div role="status" className="av-agent-engine-empty">
              {labels?.emptyModels ?? "No matching models"}
            </div>
          ) : (
            filteredModels.map(({ provider, model }) => {
              const selected =
                provider.id === selectedProviderId && model.id === selectedModelId;
              return (
                <button
                  key={`${provider.id}:${model.id}`}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-model-id={model.id}
                  data-selected={selected ? "true" : undefined}
                  onClick={() =>
                    onChange({
                      providerId: provider.id,
                      modelId: model.id,
                      effort: selectedEffort,
                    })
                  }
                  className="av-agent-engine-model-row"
                >
                  <span className="av-agent-engine-model-name">{model.label}</span>
                  {selected ? (
                    <span className="av-agent-engine-check" aria-hidden="true">
                      ✓
                    </span>
                  ) : model.badge ? (
                    <span className="av-agent-engine-model-badge">{model.badge}</span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>

        {/* Column 3: Reasoning Effort Column */}
        <div role="listbox" aria-label="Reasoning effort" className="av-agent-engine-efforts">
          <div className="av-agent-engine-efforts-title">
            {labels?.effortHeader ?? "Reasoning Effort"}
          </div>
          {efforts.map((opt) => {
            const selected = opt.value === selectedEffort;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                data-effort={opt.value}
                data-selected={selected ? "true" : undefined}
                onClick={() =>
                  onChange({
                    providerId: activeProvider?.id ?? selectedProviderId,
                    modelId: selectedModelId,
                    effort: opt.value,
                  })
                }
                className="av-agent-engine-effort-row"
              >
                <span>{opt.label}</span>
                {selected ? (
                  <span className="av-agent-engine-check" aria-hidden="true">
                    ✓
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
