"use client";

import { useMemo, useState, type ReactNode } from "react";

export type AgentSessionStatus = "idle" | "running" | "attention" | "offline";

export interface AgentSessionItem {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  status?: AgentSessionStatus;
  pinned?: boolean;
  unreadCount?: number;
  group?: string;
  updatedAt?: Date;
  avatar?: ReactNode;
}

export interface AgentSessionListLabels {
  heading: string;
  searchPlaceholder: string;
  searchLabel: string;
  newSession: string;
  pinned: string;
  pin: string;
  unpin: string;
  delete: string;
  empty: string;
  noMatches: string;
}

const defaultLabels: AgentSessionListLabels = {
  heading: "Conversations",
  searchPlaceholder: "Filter conversations…",
  searchLabel: "Filter conversations",
  newSession: "New",
  pinned: "Pinned",
  pin: "Pin conversation",
  unpin: "Unpin conversation",
  delete: "Delete conversation",
  empty: "No conversations yet",
  noMatches: "No matching conversations",
};

export interface AgentSessionListProps {
  items: readonly AgentSessionItem[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onCreate?: () => void;
  onPin?: (id: string, pinned: boolean) => void;
  onDelete?: (id: string) => void;
  searchable?: boolean;
  headerActions?: ReactNode;
  footer?: ReactNode;
  formatTime?: (date: Date) => string;
  labels?: Partial<AgentSessionListLabels>;
  className?: string;
}

export function AgentSessionList({
  items,
  selectedId,
  onSelect,
  onCreate,
  onPin,
  onDelete,
  searchable = true,
  headerActions,
  footer,
  formatTime,
  labels,
  className,
}: AgentSessionListProps) {
  const text = { ...defaultLabels, ...labels };
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const words = query.trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);
    if (!words.length) return items;
    return items.filter((item) => {
      const haystack = [item.title, item.subtitle, item.badge, item.group].filter(Boolean).join(" ").toLocaleLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [items, query]);

  const sections = useMemo(() => {
    const pinned = filtered.filter((item) => item.pinned);
    const rest = filtered.filter((item) => !item.pinned);
    const groups: { key: string; label?: string; items: AgentSessionItem[] }[] = [];
    if (pinned.length) groups.push({ key: "__pinned__", label: text.pinned, items: pinned });
    const byGroup = new Map<string, AgentSessionItem[]>();
    for (const item of rest) {
      const key = item.group ?? "";
      const bucket = byGroup.get(key);
      if (bucket) bucket.push(item);
      else byGroup.set(key, [item]);
    }
    for (const [key, groupItems] of byGroup) {
      groups.push({ key: key || "__default__", label: key || undefined, items: groupItems });
    }
    return groups;
  }, [filtered, text.pinned]);

  return <aside className={`av-agent-session-list ${className ?? ""}`} aria-label={text.heading}>
    <div className="av-agent-session-header">
      <h2 className="av-agent-session-heading">{text.heading}</h2>
      <div className="av-agent-session-header-actions">
        {headerActions}
        {onCreate && (
          <button type="button" className="av-agent-secondary av-agent-session-create" onClick={onCreate}>
            {text.newSession}
          </button>
        )}
      </div>
    </div>
    {searchable && (
      <div className="av-agent-session-search">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={text.searchPlaceholder}
          aria-label={text.searchLabel}
        />
      </div>
    )}
    <div className="av-agent-session-scroll">
      {!items.length
        ? <p className="av-agent-session-empty" role="status">{text.empty}</p>
        : !filtered.length
          ? <p className="av-agent-session-empty" role="status">{text.noMatches}</p>
          : sections.map((section) => (
            <div key={section.key} className="av-agent-session-group">
              {section.label && <div className="av-agent-session-group-label">{section.label}</div>}
              <ul className="av-agent-session-items">
                {section.items.map((item) => {
                  const selected = item.id === selectedId;
                  return <li key={item.id} className="av-agent-session-row" data-selected={selected} data-status={item.status ?? "idle"}>
                    <button
                      type="button"
                      className="av-agent-session-button"
                      aria-current={selected ? "true" : undefined}
                      onClick={() => onSelect(item.id)}
                    >
                      {item.avatar && <span className="av-agent-session-avatar">{item.avatar}</span>}
                      <span className="av-agent-session-body">
                        <span className="av-agent-session-title-row">
                          {item.status && item.status !== "idle" && (
                            <span className="av-agent-session-dot" data-status={item.status} aria-hidden="true" />
                          )}
                          <span className="av-agent-session-title" title={item.title}>{item.title}</span>
                          {item.badge && <span className="av-agent-target-badge">{item.badge}</span>}
                          {item.unreadCount !== undefined && item.unreadCount > 0 && (
                            <span className="av-agent-session-unread">{item.unreadCount}</span>
                          )}
                        </span>
                        {(item.subtitle || (formatTime && item.updatedAt)) && (
                          <span className="av-agent-session-meta">
                            {item.subtitle && <span className="av-agent-session-subtitle" title={item.subtitle}>{item.subtitle}</span>}
                            {formatTime && item.updatedAt && !Number.isNaN(item.updatedAt.getTime()) && (
                              <time dateTime={item.updatedAt.toISOString()}>{formatTime(item.updatedAt)}</time>
                            )}
                          </span>
                        )}
                      </span>
                    </button>
                    {(onPin || onDelete) && (
                      <span className="av-agent-session-row-actions">
                        {onPin && (
                          <button
                            type="button"
                            className="av-agent-session-icon-btn"
                            aria-label={`${item.pinned ? text.unpin : text.pin} ${item.title}`}
                            title={item.pinned ? text.unpin : text.pin}
                            onClick={() => onPin(item.id, !item.pinned)}
                          >
                            {item.pinned ? "★" : "☆"}
                          </button>
                        )}
                        {onDelete && (
                          <button
                            type="button"
                            className="av-agent-session-icon-btn"
                            aria-label={`${text.delete} ${item.title}`}
                            title={text.delete}
                            onClick={() => onDelete(item.id)}
                          >
                            ×
                          </button>
                        )}
                      </span>
                    )}
                  </li>;
                })}
              </ul>
            </div>
          ))}
    </div>
    {footer && <div className="av-agent-session-footer">{footer}</div>}
  </aside>;
}
