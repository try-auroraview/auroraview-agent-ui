"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export type AgentReminderStatus = "upcoming" | "due" | "snoozed" | "done";

export interface AgentReminderSnoozeOption {
  id: string;
  label: string;
  /** Optional host-defined hint displayed alongside the choice, e.g. "+15m" or "15:00". */
  hint?: string;
  disabled?: boolean;
}

export interface AgentReminderItem {
  id: string;
  title: string;
  detail?: string;
  dueLabel: string;
  status: AgentReminderStatus;
  /** Host-supplied label shown when status is "snoozed", e.g. "Until 15:00". */
  snoozedUntilLabel?: string;
  /** Optional host-supplied status badge text override. */
  statusLabel?: string;
  icon?: ReactNode;
  /** Host-provided snooze choices. Selecting an option only emits it to the host. */
  snoozeOptions?: readonly AgentReminderSnoozeOption[];
  openLabel?: string;
  doneLabel?: string;
  busy?: boolean;
  disabled?: boolean;
}

export interface AgentReminderCardLabels {
  statusUpcoming?: string;
  statusDue?: string;
  statusSnoozed?: string;
  statusDone?: string;
  duePrefix?: string;
  snoozedUntilPrefix?: string;
  done?: string;
  open?: string;
  snooze?: string;
  snoozeMenuLabel?: string;
}

export interface AgentReminderCardProps {
  reminder: AgentReminderItem;
  snoozeOpen?: boolean;
  onSnoozeOpenChange?: (open: boolean) => void;
  onDone?: (reminder: AgentReminderItem) => void;
  onOpen?: (reminder: AgentReminderItem) => void;
  onSnooze?: (reminder: AgentReminderItem, option: AgentReminderSnoozeOption) => void;
  compact?: boolean;
  labels?: AgentReminderCardLabels;
  className?: string;
}

export interface AgentReminderListLabels extends AgentReminderCardLabels {
  regionLabel?: string;
  empty?: string;
}

export interface AgentReminderListProps {
  reminders: readonly AgentReminderItem[];
  onDone?: (reminder: AgentReminderItem) => void;
  onOpen?: (reminder: AgentReminderItem) => void;
  onSnooze?: (reminder: AgentReminderItem, option: AgentReminderSnoozeOption) => void;
  compact?: boolean;
  emptyState?: ReactNode;
  labels?: AgentReminderListLabels;
  className?: string;
}

const DEFAULT_STATUS_LABELS: Record<AgentReminderStatus, string> = {
  upcoming: "Upcoming",
  due: "Due",
  snoozed: "Snoozed",
  done: "Done",
};

function resolveStatusLabel(
  reminder: AgentReminderItem,
  labels?: AgentReminderCardLabels,
): string {
  if (reminder.statusLabel) return reminder.statusLabel;
  switch (reminder.status) {
    case "upcoming":
      return labels?.statusUpcoming ?? DEFAULT_STATUS_LABELS.upcoming;
    case "due":
      return labels?.statusDue ?? DEFAULT_STATUS_LABELS.due;
    case "snoozed":
      return labels?.statusSnoozed ?? DEFAULT_STATUS_LABELS.snoozed;
    case "done":
      return labels?.statusDone ?? DEFAULT_STATUS_LABELS.done;
  }
}

function ClockGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 4.75V8l2.25 1.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CheckGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
      <path d="M3.25 8.25 6.5 11.5l6.25-6.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronGlyph({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 14 14"
      width="11"
      height="11"
      fill="none"
      aria-hidden="true"
      className="av-agent-reminder-chevron"
      data-open={open ? "true" : "false"}
    >
      <path d="M3.25 5.25 7 9l3.75-3.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Controlled reminder card. Storage, due-time evaluation, notifications, and
 * rescheduling remain owned by the host; this component only emits actions and
 * host-provided snooze options.
 */
export function AgentReminderCard({
  reminder,
  snoozeOpen,
  onSnoozeOpenChange,
  onDone,
  onOpen,
  onSnooze,
  compact = false,
  labels,
  className,
}: AgentReminderCardProps) {
  const titleId = useId();
  const detailId = useId();
  const menuId = useId();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLElement | null>(null);

  const isControlled = snoozeOpen !== undefined;
  const isSnoozeOpen = isControlled ? snoozeOpen : uncontrolledOpen;
  const setMenuOpen = (next: boolean) => {
    if (!isControlled) setUncontrolledOpen(next);
    onSnoozeOpenChange?.(next);
  };

  const snoozeOptions = reminder.snoozeOptions ?? [];
  const isDone = reminder.status === "done";
  const isDisabled = Boolean(reminder.disabled || reminder.busy);
  const canDone = Boolean(onDone) && !isDone;
  const canOpen = Boolean(onOpen);
  const canSnooze = Boolean(onSnooze) && !isDone && snoozeOptions.length > 0;
  const showActions = canDone || canOpen || canSnooze;

  const doneLabel = reminder.doneLabel ?? labels?.done ?? "Done";
  const openLabel = reminder.openLabel ?? labels?.open ?? "Open";
  const snoozeLabel = labels?.snooze ?? "Snooze";
  const statusLabel = resolveStatusLabel(reminder, labels);
  const duePrefix = labels?.duePrefix ?? "Due";
  const snoozedUntilPrefix = labels?.snoozedUntilPrefix ?? "Snoozed until";

  useEffect(() => {
    if (!isSnoozeOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isSnoozeOpen, isControlled]);

  useEffect(() => {
    if (!isSnoozeOpen) return;
    const firstEnabled = menuRef.current?.querySelector<HTMLButtonElement>(
      '[role="menuitem"]:not(:disabled)',
    );
    firstEnabled?.focus();
  }, [isSnoozeOpen]);

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
    );
    if (items.length === 0) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(currentIndex + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      items[items.length - 1]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setMenuOpen(false);
      triggerRef.current?.focus();
    }
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !isSnoozeOpen) {
      event.preventDefault();
      setMenuOpen(true);
    }
  };

  const handleSnoozeSelect = (option: AgentReminderSnoozeOption) => {
    if (isDisabled || option.disabled) return;
    onSnooze?.(reminder, option);
    setMenuOpen(false);
    triggerRef.current?.focus();
  };

  const classes = [
    "av-agent-reminder-card",
    compact ? "av-agent-reminder-card--compact" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <article
      ref={containerRef}
      aria-labelledby={titleId}
      aria-describedby={reminder.detail ? detailId : undefined}
      data-slot="reminder-card"
      data-reminder-id={reminder.id}
      data-status={reminder.status}
      data-compact={compact ? "true" : "false"}
      className={classes}
    >
      <div className="av-agent-reminder-header">
        <div className="av-agent-reminder-heading">
          <span className="av-agent-reminder-icon" aria-hidden="true">
            {reminder.icon ?? (isDone ? <CheckGlyph /> : <ClockGlyph />)}
          </span>
          <h3 id={titleId} className="av-agent-reminder-title">
            {reminder.title}
          </h3>
        </div>
        <span
          className="av-agent-reminder-status"
          data-slot="reminder-status"
          data-status={reminder.status}
        >
          {statusLabel}
        </span>
      </div>

      {reminder.detail ? (
        <p id={detailId} className="av-agent-reminder-detail" data-slot="reminder-detail">
          {reminder.detail}
        </p>
      ) : null}

      <div className="av-agent-reminder-meta">
        <span className="av-agent-reminder-due" data-slot="reminder-due">
          <span className="av-agent-reminder-meta-label">{duePrefix}:</span>{" "}
          <span>{reminder.dueLabel}</span>
        </span>
        {reminder.status === "snoozed" && reminder.snoozedUntilLabel ? (
          <span
            className="av-agent-reminder-snoozed-until"
            data-slot="reminder-snoozed-until"
          >
            <span className="av-agent-reminder-meta-label">{snoozedUntilPrefix}:</span>{" "}
            <span>{reminder.snoozedUntilLabel}</span>
          </span>
        ) : null}
      </div>

      {showActions ? (
        <div className="av-agent-reminder-actions" data-slot="reminder-actions">
          {canDone ? (
            <button
              type="button"
              data-slot="reminder-action-done"
              aria-label={`${doneLabel}: ${reminder.title}`}
              disabled={isDisabled}
              onClick={() => onDone?.(reminder)}
              className="av-agent-reminder-btn av-agent-reminder-btn--primary"
            >
              {doneLabel}
            </button>
          ) : null}

          {canOpen ? (
            <button
              type="button"
              data-slot="reminder-action-open"
              aria-label={`${openLabel}: ${reminder.title}`}
              disabled={isDisabled}
              onClick={() => onOpen?.(reminder)}
              className="av-agent-reminder-btn av-agent-reminder-btn--secondary"
            >
              {openLabel}
            </button>
          ) : null}

          {canSnooze ? (
            <div className="av-agent-reminder-snooze-wrap">
              <button
                ref={triggerRef}
                type="button"
                data-slot="reminder-action-snooze"
                aria-label={`${snoozeLabel}: ${reminder.title}`}
                aria-haspopup="menu"
                aria-expanded={isSnoozeOpen}
                aria-controls={isSnoozeOpen ? menuId : undefined}
                disabled={isDisabled}
                onClick={() => setMenuOpen(!isSnoozeOpen)}
                onKeyDown={handleTriggerKeyDown}
                className="av-agent-reminder-btn av-agent-reminder-btn--secondary av-agent-reminder-snooze-trigger"
              >
                <span>{snoozeLabel}</span>
                <ChevronGlyph open={isSnoozeOpen} />
              </button>

              {isSnoozeOpen ? (
                <div
                  ref={menuRef}
                  id={menuId}
                  role="menu"
                  aria-label={labels?.snoozeMenuLabel ?? `Snooze options for ${reminder.title}`}
                  data-slot="reminder-snooze-menu"
                  className="av-agent-reminder-snooze-menu"
                  onKeyDown={handleMenuKeyDown}
                >
                  {snoozeOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="menuitem"
                      data-slot={`reminder-snooze-option-${option.id}`}
                      data-option-id={option.id}
                      disabled={isDisabled || option.disabled}
                      onClick={() => handleSnoozeSelect(option)}
                      className="av-agent-reminder-snooze-option"
                    >
                      <span className="av-agent-reminder-snooze-option-label">{option.label}</span>
                      {option.hint ? (
                        <span className="av-agent-reminder-snooze-option-hint">{option.hint}</span>
                      ) : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/**
 * Compact vertical list of controlled reminder cards suited for existing side
 * panels, tabs, or drawers without introducing a navigation shell.
 */
export function AgentReminderList({
  reminders,
  onDone,
  onOpen,
  onSnooze,
  compact = true,
  emptyState,
  labels,
  className,
}: AgentReminderListProps) {
  const classes = [
    "av-agent-reminder-list",
    compact ? "av-agent-reminder-list--compact" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  if (reminders.length === 0) {
    return (
      <section
        aria-label={labels?.regionLabel ?? "Reminders"}
        data-slot="reminder-list"
        data-empty="true"
        className={classes}
      >
        {emptyState ?? (
          <p className="av-agent-reminder-empty" data-slot="reminder-empty">
            {labels?.empty ?? "No reminders."}
          </p>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label={labels?.regionLabel ?? "Reminders"}
      data-slot="reminder-list"
      data-empty="false"
      className={classes}
    >
      {reminders.map((reminder) => (
        <AgentReminderCard
          key={reminder.id}
          reminder={reminder}
          compact={compact}
          labels={labels}
          onDone={onDone}
          onOpen={onOpen}
          onSnooze={onSnooze}
        />
      ))}
    </section>
  );
}
