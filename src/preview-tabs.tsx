"use client";

import { useId, useState, type KeyboardEvent, type ReactNode } from "react";

export interface AgentPreviewTab {
  id: string;
  label: string;
  badge?: string | number;
  closable?: boolean;
  disabled?: boolean;
  content: ReactNode;
}

export interface AgentPreviewTabsLabels {
  tablist: string;
  closeTab: string;
  empty: string;
}

const defaultLabels: AgentPreviewTabsLabels = {
  tablist: "Preview tabs",
  closeTab: "Close tab",
  empty: "No preview open",
};

export interface AgentPreviewTabsProps {
  tabs: readonly AgentPreviewTab[];
  activeTabId?: string;
  defaultTabId?: string;
  onSelectTab?: (tabId: string) => void;
  onCloseTab?: (tabId: string) => void;
  /** Keep inactive tab content mounted so embedded surfaces retain state. */
  keepMounted?: boolean;
  actions?: ReactNode;
  emptyState?: ReactNode;
  labels?: Partial<AgentPreviewTabsLabels>;
  className?: string;
}

export function AgentPreviewTabs({
  tabs,
  activeTabId,
  defaultTabId,
  onSelectTab,
  onCloseTab,
  keepMounted = true,
  actions,
  emptyState,
  labels,
  className,
}: AgentPreviewTabsProps) {
  const id = useId();
  const text = { ...defaultLabels, ...labels };
  const [internalActiveId, setInternalActiveId] = useState<string | undefined>(defaultTabId ?? tabs[0]?.id);
  const candidateId = activeTabId ?? internalActiveId;
  const resolvedId = tabs.some((tab) => tab.id === candidateId && !tab.disabled)
    ? candidateId
    : tabs.find((tab) => !tab.disabled)?.id;

  function selectTab(tabId: string) {
    setInternalActiveId(tabId);
    onSelectTab?.(tabId);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const enabledIndices = tabs.flatMap((tab, i) => (tab.disabled ? [] : [i]));
    if (!enabledIndices.length) return;
    const pos = enabledIndices.indexOf(index);
    let nextIndex: number | undefined;
    if (event.key === "ArrowRight") nextIndex = enabledIndices[(pos + 1) % enabledIndices.length];
    else if (event.key === "ArrowLeft") nextIndex = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length];
    else if (event.key === "Home") nextIndex = enabledIndices[0];
    else if (event.key === "End") nextIndex = enabledIndices[enabledIndices.length - 1];
    if (nextIndex === undefined) return;
    event.preventDefault();
    const target = tabs[nextIndex];
    selectTab(target.id);
    const button = event.currentTarget.closest('[role="tablist"]')?.querySelector<HTMLButtonElement>(`#${CSS.escape(`${id}-tab-${target.id}`)}`);
    button?.focus();
  }

  if (!tabs.length) {
    return <section className={`av-agent-preview-tabs ${className ?? ""}`} data-empty="true">
      <div className="av-agent-preview-empty">{emptyState ?? text.empty}</div>
    </section>;
  }

  return <section className={`av-agent-preview-tabs ${className ?? ""}`}>
    <div className="av-agent-preview-tabs-header">
      <div className="av-agent-preview-tablist" role="tablist" aria-label={text.tablist}>
        {tabs.map((tab, index) => {
          const selected = tab.id === resolvedId;
          const tabDomId = `${id}-tab-${tab.id}`;
          const panelDomId = `${id}-panel-${tab.id}`;
          return <div key={tab.id} className="av-agent-preview-tab-wrap" data-active={selected}>
            <button
              id={tabDomId}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelDomId}
              tabIndex={selected ? 0 : -1}
              disabled={tab.disabled}
              className="av-agent-preview-tab"
              onClick={() => selectTab(tab.id)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
            >
              <span className="av-agent-preview-tab-label">{tab.label}</span>
              {tab.badge !== undefined && tab.badge !== "" && (
                <span className="av-agent-preview-tab-badge">{tab.badge}</span>
              )}
            </button>
            {tab.closable && onCloseTab && (
              <button
                type="button"
                className="av-agent-preview-tab-close"
                aria-label={`${text.closeTab} ${tab.label}`}
                onClick={() => onCloseTab(tab.id)}
              >
                <span aria-hidden="true">×</span>
              </button>
            )}
          </div>;
        })}
      </div>
      {actions && <div className="av-agent-preview-tabs-actions">{actions}</div>}
    </div>
    <div className="av-agent-preview-panels">
      {tabs.map((tab) => {
        const selected = tab.id === resolvedId;
        if (!keepMounted && !selected) return null;
        return <div
          key={tab.id}
          id={`${id}-panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${tab.id}`}
          hidden={!selected}
          className="av-agent-preview-panel"
        >
          {tab.content}
        </div>;
      })}
    </div>
  </section>;
}
