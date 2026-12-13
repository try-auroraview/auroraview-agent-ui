"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export interface AgentPreviewTab {
  id: string;
  label: string;
  icon?: ReactNode;
  badge?: string;
  dirty?: boolean;
  closable?: boolean;
  disabled?: boolean;
  content: ReactNode;
}

export interface AgentPreviewTabsLabels {
  tablist: string;
  closeTab: string;
  empty: string;
  dirty: string;
}

const defaultLabels: AgentPreviewTabsLabels = {
  tablist: "Preview tabs",
  closeTab: "Close tab",
  empty: "No preview open",
  dirty: "Unsaved changes",
};

export interface AgentPreviewTabsProps {
  tabs: readonly AgentPreviewTab[];
  activeId?: string;
  defaultActiveId?: string;
  onSelect?: (tabId: string) => void;
  onClose?: (tabId: string) => void;
  /** Keep inactive tab panels mounted so iframes, viewports, and scroll state persist. */
  keepMounted?: boolean;
  actions?: ReactNode;
  emptyState?: ReactNode;
  labels?: Partial<AgentPreviewTabsLabels>;
  className?: string;
}

/** Accessible WAI-ARIA tab container for multi-surface agent previews. */
export function AgentPreviewTabs({
  tabs,
  activeId,
  defaultActiveId,
  onSelect,
  onClose,
  keepMounted = true,
  actions,
  emptyState,
  labels,
  className,
}: AgentPreviewTabsProps) {
  const baseId = useId();
  const text = { ...defaultLabels, ...labels };
  const tabRefs = useRef(new Map<string, HTMLButtonElement | null>());
  const isControlled = activeId !== undefined;
  const [internalActiveId, setInternalActiveId] = useState<string | undefined>(
    defaultActiveId ?? tabs.find((tab) => !tab.disabled)?.id ?? tabs[0]?.id,
  );

  const candidateId = isControlled ? activeId : internalActiveId;
  const resolvedId = tabs.some((tab) => tab.id === candidateId && !tab.disabled)
    ? candidateId
    : tabs.find((tab) => !tab.disabled)?.id;

  function selectTab(tabId: string) {
    if (!isControlled) setInternalActiveId(tabId);
    onSelect?.(tabId);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const enabledIndices = tabs.flatMap((tab, i) => (tab.disabled ? [] : [i]));
    if (!enabledIndices.length) return;
    const pos = enabledIndices.indexOf(index);
    if (pos === -1) return;

    let nextIndex: number | undefined;
    if (event.key === "ArrowRight") nextIndex = enabledIndices[(pos + 1) % enabledIndices.length];
    else if (event.key === "ArrowLeft") nextIndex = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length];
    else if (event.key === "Home") nextIndex = enabledIndices[0];
    else if (event.key === "End") nextIndex = enabledIndices[enabledIndices.length - 1];
    if (nextIndex === undefined) return;

    event.preventDefault();
    const target = tabs[nextIndex];
    selectTab(target.id);
    tabRefs.current.get(target.id)?.focus();
  }

  if (!tabs.length) {
    return (
      <section
        className={["av-agent-preview-tabs", className].filter(Boolean).join(" ")}
        data-empty="true"
      >
        <div className="av-agent-preview-empty">{emptyState ?? text.empty}</div>
      </section>
    );
  }

  return (
    <section className={["av-agent-preview-tabs", className].filter(Boolean).join(" ")}>
      <div className="av-agent-preview-tabs-header">
        <div className="av-agent-preview-tablist" role="tablist" aria-label={text.tablist}>
          {tabs.map((tab, index) => {
            const selected = tab.id === resolvedId;
            const tabDomId = `${baseId}-tab-${tab.id}`;
            const panelDomId = `${baseId}-panel-${tab.id}`;
            return (
              <div
                key={tab.id}
                className="av-agent-preview-tab-wrap"
                data-active={selected ? "true" : "false"}
                data-dirty={tab.dirty ? "true" : "false"}
              >
                <button
                  ref={(node) => {
                    if (node) tabRefs.current.set(tab.id, node);
                    else tabRefs.current.delete(tab.id);
                  }}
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
                  {tab.icon && (
                    <span className="av-agent-preview-tab-icon" aria-hidden="true">
                      {tab.icon}
                    </span>
                  )}
                  <span className="av-agent-preview-tab-label">{tab.label}</span>
                  {tab.dirty && (
                    <span
                      className="av-agent-preview-tab-dirty"
                      title={text.dirty}
                      aria-label={text.dirty}
                      role="img"
                    />
                  )}
                  {tab.badge !== undefined && tab.badge !== "" && (
                    <span className="av-agent-preview-tab-badge">{tab.badge}</span>
                  )}
                </button>
                {tab.closable && onClose && (
                  <button
                    type="button"
                    className="av-agent-preview-tab-close"
                    aria-label={`${text.closeTab} ${tab.label}`}
                    title={text.closeTab}
                    onClick={() => onClose(tab.id)}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {actions && <div className="av-agent-preview-tabs-actions">{actions}</div>}
      </div>

      <div className="av-agent-preview-panels">
        {tabs.map((tab) => {
          const selected = tab.id === resolvedId;
          if (!keepMounted && !selected) return null;
          return (
            <div
              key={tab.id}
              id={`${baseId}-panel-${tab.id}`}
              role="tabpanel"
              aria-labelledby={`${baseId}-tab-${tab.id}`}
              hidden={!selected}
              className="av-agent-preview-panel"
            >
              {tab.content}
            </div>
          );
        })}
      </div>
    </section>
  );
}
