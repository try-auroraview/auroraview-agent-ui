"use client";

import { WindowedRows, WINDOWING_THRESHOLD, type WindowedRow } from "./windowed-rows.js";
import { useMemo, useState, type MouseEvent, type ReactNode } from "react";

export type AgentSessionStatus = "idle" | "running" | "attention" | "failed" | "offline";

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
  statusRunning: string;
  statusAttention: string;
  statusFailed: string;
  statusOffline: string;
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
  statusRunning: "Running",
  statusAttention: "Needs attention",
  statusFailed: "Failed",
  statusOffline: "Offline",
};

export interface AgentSessionListProps {
  items: readonly AgentSessionItem[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onCreate?: () => void;
  onPin?: (id: string, pinned: boolean) => void;
  onDelete?: (id: string) => void;
  onContextMenu?: (item: AgentSessionItem, coords: { x: number; y: number }) => void;
  searchable?: boolean;
  compact?: boolean;
  headerActions?: ReactNode;
  footer?: ReactNode;
  formatTime?: (date: Date) => string;
  labels?: Partial<AgentSessionListLabels>;
  className?: string;
}

function sessionMonogram(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) return "?";
  const words = trimmed.split(/\s+/u).filter(Boolean);
  if (words.length >= 2) return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toLocaleUpperCase();
  return trimmed.slice(0, 2).toLocaleUpperCase();
}

function statusLabelFor(status: AgentSessionStatus | undefined, text: AgentSessionListLabels): string | undefined {
  switch (status) {
    case "running":
      return text.statusRunning;
    case "attention":
      return text.statusAttention;
    case "failed":
      return text.statusFailed;
    case "offline":
      return text.statusOffline;
    default:
      return undefined;
  }
}

/** Grouped, searchable session list supporting full sidebar and compact rail modes. */
export function AgentSessionList({
  items,
  selectedId,
  onSelect,
  onCreate,
  onPin,
  onDelete,
  onContextMenu,
  searchable = true,
  compact = false,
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
      const haystack = [item.title, item.subtitle, item.badge, item.group]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();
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

  function handleContextMenu(event: MouseEvent<HTMLElement>, item: AgentSessionItem) {
    if (!onContextMenu) return;
    event.preventDefault();
    onContextMenu(item, { x: event.clientX, y: event.clientY });
  }

  function renderSession(item: AgentSessionItem) {
                  const selected = item.id === selectedId;
                  const status = item.status ?? "idle";
                  const statusTitle = statusLabelFor(status, text);
                  const unread = item.unreadCount !== undefined && item.unreadCount > 0 ? item.unreadCount : 0;
                  const unreadDisplay = unread > 99 ? "99+" : String(unread);
                  const tooltip = [item.title, item.subtitle].filter(Boolean).join(" — ");

                  return (
                    <li
                      key={item.id}
                      className="av-agent-session-row"
                      data-session-id={item.id}
                      data-selected={selected ? "true" : "false"}
                      data-status={status}
                      data-pinned={item.pinned ? "true" : "false"}
                      onContextMenu={onContextMenu ? (event) => handleContextMenu(event, item) : undefined}
                    >
                      <button
                        type="button"
                        className="av-agent-session-button"
                        aria-current={selected ? "true" : undefined}
                        aria-label={compact ? item.title : undefined}
                        title={compact ? tooltip : undefined}
                        onClick={() => onSelect(item.id)}
                      >
                        {(item.avatar || compact) && (
                          <span className="av-agent-session-avatar">
                            {item.avatar ?? (
                              <span className="av-agent-session-monogram" aria-hidden="true">
                                {sessionMonogram(item.title)}
                              </span>
                            )}
                            {compact && status !== "idle" && (
                              <span
                                className="av-agent-session-dot av-agent-session-dot-overlay"
                                data-status={status}
                                title={statusTitle}
                                aria-hidden="true"
                              />
                            )}
                          </span>
                        )}
                        {!compact && (
                          <span className="av-agent-session-body">
                            <span className="av-agent-session-title-row">
                              {status !== "idle" && (
                                <span
                                  className="av-agent-session-dot"
                                  data-status={status}
                                  title={statusTitle}
                                  aria-label={statusTitle}
                                  role="img"
                                />
                              )}
                              <span className="av-agent-session-title" title={item.title}>{item.title}</span>
                              {item.badge && <span className="av-agent-target-badge">{item.badge}</span>}
                              {unread > 0 && (
                                <span className="av-agent-session-unread" data-unread={unread}>
                                  {unreadDisplay}
                                </span>
                              )}
                            </span>
                            {(item.subtitle || (formatTime && item.updatedAt)) && (
                              <span className="av-agent-session-meta">
                                {item.subtitle && (
                                  <span className="av-agent-session-subtitle" title={item.subtitle}>
                                    {item.subtitle}
                                  </span>
                                )}
                                {formatTime && item.updatedAt && !Number.isNaN(item.updatedAt.getTime()) && (
                                  <time className="av-agent-session-time" dateTime={item.updatedAt.toISOString()}>
                                    {formatTime(item.updatedAt)}
                                  </time>
                                )}
                              </span>
                            )}
                          </span>
                        )}
                        {compact && unread > 0 && (
                          <span className="av-agent-session-unread av-agent-session-unread-compact" data-unread={unread}>
                            {unreadDisplay}
                          </span>
                        )}
                      </button>

                      {!compact && (onPin || onDelete) && (
                        <span className="av-agent-session-row-actions">
                          {onPin && (
                            <button
                              type="button"
                              className="av-agent-session-icon-btn"
                              aria-label={`${item.pinned ? text.unpin : text.pin} ${item.title}`}
                              aria-pressed={Boolean(item.pinned)}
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
                    </li>
                  );
  }

  const windowRows: WindowedRow[] = sections.flatMap((section) => [
    ...(!compact && section.label ? [{ key: `group:${section.key}`, estimate: 30,
      render: () => <div className="av-agent-session-group-label" data-group-key={section.key}>{section.label}</div> }] : []),
    ...section.items.map((item) => ({ key: `session:${item.id}`, estimate: compact ? 48 : 64, focusable: true,
      render: () => <ul className="av-agent-session-items">{renderSession(item)}</ul> })),
  ]);

  return (
    <aside
      className={["av-agent-session-list", className].filter(Boolean).join(" ")}
      data-compact={compact ? "true" : "false"}
      aria-label={text.heading}
    >
      <div className="av-agent-session-header">
        {!compact && <h2 className="av-agent-session-heading">{text.heading}</h2>}
        <div className="av-agent-session-header-actions">
          {!compact && headerActions}
          {onCreate && (
            <button
              type="button"
              className="av-agent-secondary av-agent-session-create"
              aria-label={compact ? text.newSession : undefined}
              title={compact ? text.newSession : undefined}
              onClick={onCreate}
            >
              {compact ? "+" : text.newSession}
            </button>
          )}
        </div>
      </div>

      {searchable && !compact && (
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

      {filtered.length > WINDOWING_THRESHOLD ? (
        <WindowedRows className="av-agent-session-scroll" rows={windowRows} selectedKey={selectedId ? `session:${selectedId}` : undefined} />
      ) : <div className="av-agent-session-scroll">
        {!items.length ? (
          <p className="av-agent-session-empty" role="status">{text.empty}</p>
        ) : !filtered.length ? (
          <p className="av-agent-session-empty" role="status">{text.noMatches}</p>
        ) : (
          sections.map((section) => (
            <div key={section.key} className="av-agent-session-group" data-group-key={section.key}>
              {!compact && section.label && (
                <div className="av-agent-session-group-label">{section.label}</div>
              )}
              <ul className="av-agent-session-items">
                {section.items.map((item) => {
                  return renderSession(item);
                })}
              </ul>
            </div>
          ))
        )}
      </div>}

      {footer && <div className="av-agent-session-footer">{footer}</div>}
    </aside>
  );
}
