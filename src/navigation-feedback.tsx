"use client";

import {
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { useOverlayOcclusion } from "./overlay-context.js";
import type { AgentBadgeTone } from "./collapsible.js";

function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.tabIndex >= 0 && !el.hasAttribute("disabled"),
  );
}

/* -------------------------------------------------------------------------- */
/* 1. AgentTabs (WAI-ARIA APG Tablist / Tab / Tabpanel + Mobile Scroll Snap)  */
/* -------------------------------------------------------------------------- */

export interface AgentTabItem {
  id: string;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
  disabled?: boolean;
  content?: ReactNode;
}

export interface AgentTabsProps {
  items: readonly AgentTabItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  variant?: "underline" | "pill" | "segmented";
  orientation?: "horizontal" | "vertical";
  ariaLabel?: string;
  keepMounted?: boolean;
  className?: string;
}

export function AgentTabs({
  items,
  value: controlledValue,
  defaultValue,
  onChange,
  variant = "underline",
  orientation = "horizontal",
  ariaLabel = "Tabs",
  keepMounted = false,
  className,
}: AgentTabsProps) {
  const firstEnabled = items.find((i) => !i.disabled)?.id ?? items[0]?.id ?? "";
  const [uncontrolled, setUncontrolled] = useState(defaultValue ?? firstEnabled);
  const activeId = controlledValue ?? uncontrolled;
  const baseId = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const selectTab = useCallback(
    (id: string) => {
      if (controlledValue === undefined) setUncontrolled(id);
      onChange?.(id);
    },
    [controlledValue, onChange],
  );

  const enabledIndices = useMemo(
    () => items.map((item, idx) => (!item.disabled ? idx : -1)).filter((i) => i >= 0),
    [items],
  );
  const activeIndex = items.findIndex((item) => item.id === activeId && !item.disabled);
  const tabStopIndex = activeIndex >= 0 ? activeIndex : enabledIndices[0];

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (enabledIndices.length === 0) return;
    const pos = enabledIndices.indexOf(idx);
    const nextKey = orientation === "vertical" ? "ArrowDown" : "ArrowRight";
    const prevKey = orientation === "vertical" ? "ArrowUp" : "ArrowLeft";
    let targetPos = -1;
    if (event.key === nextKey) {
      event.preventDefault();
      targetPos = (pos + 1) % enabledIndices.length;
    } else if (event.key === prevKey) {
      event.preventDefault();
      targetPos = (pos - 1 + enabledIndices.length) % enabledIndices.length;
    } else if (event.key === "Home") {
      event.preventDefault();
      targetPos = 0;
    } else if (event.key === "End") {
      event.preventDefault();
      targetPos = enabledIndices.length - 1;
    }
    if (targetPos >= 0) {
      const targetIndex = enabledIndices[targetPos];
      const item = items[targetIndex];
      if (item) {
        selectTab(item.id);
        tabRefs.current[targetIndex]?.focus();
      }
    }
  };

  const hasContent = items.some((item) => item.content !== undefined);

  return (
    <div
      className={cx("av-nav-tabs", className)}
      data-variant={variant}
      data-orientation={orientation}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        aria-orientation={orientation}
        className="av-nav-tablist"
      >
        {items.map((item, idx) => {
          const selected = item.id === activeId;
          const tabId = `${baseId}-tab-${item.id}`;
          const panelId = `${baseId}-panel-${item.id}`;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={hasContent ? panelId : undefined}
              disabled={item.disabled}
              tabIndex={!item.disabled && idx === tabStopIndex ? 0 : -1}
              data-active={selected ? "true" : "false"}
              className="av-nav-tab"
              onClick={() => !item.disabled && selectTab(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              {item.icon && (
                <span className="av-nav-tab-icon" aria-hidden="true">
                  {item.icon}
                </span>
              )}
              <span className="av-nav-tab-label">{item.label}</span>
              {item.badge !== undefined && item.badge !== "" && (
                <span className="av-nav-tab-badge">{item.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      {hasContent && (
        <div className="av-nav-tabpanels">
          {items.map((item) => {
            const selected = item.id === activeId;
            if (!keepMounted && !selected) return null;
            return (
              <div
                key={item.id}
                id={`${baseId}-panel-${item.id}`}
                role="tabpanel"
                aria-labelledby={`${baseId}-tab-${item.id}`}
                hidden={!selected}
                tabIndex={selected ? 0 : -1}
                className="av-nav-tabpanel"
              >
                {item.content}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentAccordion                                                          */
/* -------------------------------------------------------------------------- */

export interface AgentAccordionItem {
  id: string;
  title: ReactNode;
  subtitle?: string;
  icon?: ReactNode;
  badge?: ReactNode;
  disabled?: boolean;
  content: ReactNode;
}

export interface AgentAccordionProps {
  items: readonly AgentAccordionItem[];
  type?: "single" | "multiple";
  defaultOpenIds?: readonly string[];
  openIds?: readonly string[];
  onOpenIdsChange?: (ids: string[]) => void;
  className?: string;
}

export function AgentAccordion({
  items,
  type = "single",
  defaultOpenIds = [],
  openIds: controlledOpenIds,
  onOpenIdsChange,
  className,
}: AgentAccordionProps) {
  const [uncontrolled, setUncontrolled] = useState<string[]>(() => [...defaultOpenIds]);
  const openSet = useMemo(
    () => new Set(controlledOpenIds ?? uncontrolled),
    [controlledOpenIds, uncontrolled],
  );
  const baseId = useId();
  const triggerRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const toggleItem = (id: string) => {
    const next = new Set(openSet);
    if (next.has(id)) {
      next.delete(id);
    } else {
      if (type === "single") next.clear();
      next.add(id);
    }
    const nextArr = Array.from(next);
    if (controlledOpenIds === undefined) setUncontrolled(nextArr);
    onOpenIdsChange?.(nextArr);
  };

  const enabledIndices = useMemo(
    () => items.map((item, idx) => (!item.disabled ? idx : -1)).filter((i) => i >= 0),
    [items],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (enabledIndices.length === 0) return;
    const pos = enabledIndices.indexOf(idx);
    let targetPos = -1;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      targetPos = (pos + 1) % enabledIndices.length;
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      targetPos = (pos - 1 + enabledIndices.length) % enabledIndices.length;
    } else if (event.key === "Home") {
      event.preventDefault();
      targetPos = 0;
    } else if (event.key === "End") {
      event.preventDefault();
      targetPos = enabledIndices.length - 1;
    }
    if (targetPos >= 0) {
      triggerRefs.current[enabledIndices[targetPos]]?.focus();
    }
  };

  return (
    <div className={cx("av-nav-accordion", className)}>
      {items.map((item, idx) => {
        const isOpen = openSet.has(item.id);
        const btnId = `${baseId}-acc-btn-${item.id}`;
        const panelId = `${baseId}-acc-panel-${item.id}`;
        return (
          <div
            key={item.id}
            className="av-nav-accordion-item"
            data-open={isOpen ? "true" : "false"}
          >
            <h3 className="av-nav-accordion-heading">
              <button
                ref={(el) => {
                  triggerRefs.current[idx] = el;
                }}
                id={btnId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                disabled={item.disabled}
                className="av-nav-accordion-trigger"
                onClick={() => !item.disabled && toggleItem(item.id)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
              >
                {item.icon && (
                  <span className="av-nav-accordion-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                )}
                <span className="av-nav-accordion-titles">
                  <span className="av-nav-accordion-title">{item.title}</span>
                  {item.subtitle && (
                    <span className="av-nav-accordion-subtitle">{item.subtitle}</span>
                  )}
                </span>
                {item.badge}
                <svg
                  className="av-nav-accordion-chevron"
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m4 6 4 4 4-4" />
                </svg>
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={btnId}
              hidden={!isOpen}
              className="av-nav-accordion-panel"
            >
              <div className="av-nav-accordion-body">{item.content}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentBreadcrumbs                                                        */
/* -------------------------------------------------------------------------- */

export interface AgentBreadcrumbItem {
  id: string;
  label: string;
  onClick?: () => void;
}

export interface AgentBreadcrumbsProps {
  items: readonly AgentBreadcrumbItem[];
  ariaLabel?: string;
  className?: string;
}

export function AgentBreadcrumbs({
  items,
  ariaLabel = "Breadcrumb",
  className,
}: AgentBreadcrumbsProps) {
  if (items.length === 0) return null;
  return (
    <nav aria-label={ariaLabel} className={cx("av-nav-breadcrumbs", className)}>
      <ol className="av-nav-breadcrumb-list">
        {items.map((item, idx) => {
          const isCurrent = idx === items.length - 1;
          return (
            <li key={item.id} className="av-nav-breadcrumb-item">
              {idx > 0 && (
                <span className="av-nav-breadcrumb-sep" aria-hidden="true">
                  /
                </span>
              )}
              {isCurrent || !item.onClick ? (
                <span
                  aria-current={isCurrent ? "page" : undefined}
                  className="av-nav-breadcrumb-current"
                >
                  {item.label}
                </span>
              ) : (
                <button
                  type="button"
                  className="av-nav-breadcrumb-btn"
                  onClick={item.onClick}
                >
                  {item.label}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. AgentTooltip                                                            */
/* -------------------------------------------------------------------------- */

export interface AgentTooltipProps {
  content: ReactNode;
  placement?: "top" | "bottom" | "left" | "right";
  shortcut?: string;
  className?: string;
  children: ReactNode;
}

export function AgentTooltip({
  content,
  placement = "top",
  shortcut,
  className,
  children,
}: AgentTooltipProps) {
  const [open, setOpen] = useState(false);
  const tipId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const describedChild = isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, {
        "aria-describedby": open
          ? [
              (children.props as Record<string, unknown>)["aria-describedby"],
              tipId,
            ]
              .filter(Boolean)
              .join(" ")
          : (children.props as Record<string, unknown>)["aria-describedby"],
      })
    : children;

  return (
    <span
      className={cx("av-nav-tooltip-wrap", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      aria-describedby={!isValidElement(children) && open ? tipId : undefined}
    >
      {describedChild}
      {open && (
        <span
          id={tipId}
          role="tooltip"
          data-placement={placement}
          className="av-nav-tooltip"
        >
          <span>{content}</span>
          {shortcut && <kbd className="av-ui-kbd">{shortcut}</kbd>}
        </span>
      )}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. AgentPopover (Desktop Floating Popover <-> Mobile Bottom Sheet)         */
/* -------------------------------------------------------------------------- */

export interface AgentPopoverProps {
  trigger: ReactNode;
  children: ReactNode;
  title?: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "end";
  placement?: "top" | "bottom";
  className?: string;
}

export function AgentPopover({
  trigger,
  children,
  title,
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  align = "start",
  placement = "bottom",
  className,
}: AgentPopoverProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const isOpen = controlledOpen ?? uncontrolledOpen;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const panelId = useId();

  useOverlayOcclusion(isOpen);

  const setOpen = useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange],
  );

  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [isOpen, setOpen]);

  const triggerNode = isValidElement(trigger)
    ? cloneElement(trigger as ReactElement<Record<string, unknown>>, {
        "aria-expanded": isOpen,
        "aria-controls": panelId,
        onClick: (event: unknown) => {
          const prev = (trigger.props as Record<string, unknown>).onClick;
          if (typeof prev === "function") prev(event);
          setOpen(!isOpen);
        },
      })
    : (
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          onClick={() => setOpen(!isOpen)}
        >
          {trigger}
        </button>
      );

  return (
    <div
      ref={rootRef}
      className={cx("av-nav-popover", className)}
      data-open={isOpen ? "true" : "false"}
    >
      <div className="av-nav-popover-trigger">{triggerNode}</div>
      {isOpen && (
        <>
          <div
            className="av-nav-mobile-scrim"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
          <div
            id={panelId}
            role="dialog"
            aria-label={title ?? "Popover"}
            data-align={align}
            data-placement={placement}
            className="av-nav-popover-panel"
          >
            {title && (
              <div className="av-nav-popover-head">
                <span className="av-nav-popover-title">{title}</span>
                <button
                  type="button"
                  className="av-nav-popover-close"
                  aria-label="Close"
                  onClick={() => setOpen(false)}
                >
                  ×
                </button>
              </div>
            )}
            <div className="av-nav-popover-body">{children}</div>
          </div>
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. AgentDropdownMenu (WAI-ARIA Menu + Mobile Action Sheet Adaptation)      */
/* -------------------------------------------------------------------------- */

export interface AgentDropdownMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  tone?: "default" | "danger";
  checked?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
  onSelect: () => void;
}

export interface AgentDropdownMenuProps {
  trigger: ReactNode;
  items: readonly AgentDropdownMenuItem[];
  label?: string;
  align?: "start" | "end";
  className?: string;
}

export function AgentDropdownMenu({
  trigger,
  items,
  label = "Menu",
  align = "end",
  className,
}: AgentDropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerWrapRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  useOverlayOcclusion(open);

  const enabledIndices = useMemo(
    () => items.map((item, idx) => (!item.disabled ? idx : -1)).filter((i) => i >= 0),
    [items],
  );
  const enabledIndicesRef = useRef(enabledIndices);
  enabledIndicesRef.current = enabledIndices;

  useEffect(() => {
    if (!open) return;
    const first = enabledIndicesRef.current[0] ?? 0;
    setActiveIndex(first);
    const rafId = requestAnimationFrame(() => itemRefs.current[first]?.focus());

    const onOutside = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerWrapRef.current
          ?.querySelector<HTMLElement>('button, a, [tabindex]:not([tabindex="-1"])')
          ?.focus();
      }
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (enabledIndices.length === 0) return;
    const pos = Math.max(0, enabledIndices.indexOf(activeIndex));
    let targetPos = -1;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      targetPos = (pos + 1) % enabledIndices.length;
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      targetPos = (pos - 1 + enabledIndices.length) % enabledIndices.length;
    } else if (event.key === "Home") {
      event.preventDefault();
      targetPos = 0;
    } else if (event.key === "End") {
      event.preventDefault();
      targetPos = enabledIndices.length - 1;
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const needle = event.key.toLowerCase();
      const match = enabledIndices.find((idx) =>
        items[idx]?.label.toLowerCase().startsWith(needle),
      );
      if (match !== undefined) {
        setActiveIndex(match);
        itemRefs.current[match]?.focus();
      }
    }
    if (targetPos >= 0) {
      const targetIndex = enabledIndices[targetPos];
      setActiveIndex(targetIndex);
      itemRefs.current[targetIndex]?.focus();
    }
  };

  const menuTriggerNode = isValidElement(trigger)
    ? cloneElement(trigger as ReactElement<Record<string, unknown>>, {
        "aria-haspopup": "menu",
        "aria-expanded": open,
        "aria-controls": menuId,
        onClick: (event: unknown) => {
          const prev = (trigger.props as Record<string, unknown>).onClick;
          if (typeof prev === "function") prev(event);
          setOpen((v) => !v);
        },
      })
    : (
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          onClick={() => setOpen((v) => !v)}
        >
          {trigger}
        </button>
      );

  return (
    <div
      ref={rootRef}
      className={cx("av-nav-menu-root", className)}
      data-open={open ? "true" : "false"}
    >
      <div ref={triggerWrapRef} className="av-nav-menu-trigger">{menuTriggerNode}</div>

      {open && (
        <>
          <div
            className="av-nav-mobile-scrim"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
          <div
            id={menuId}
            role="menu"
            aria-label={label}
            data-align={align}
            className="av-nav-menu"
            onKeyDown={handleMenuKeyDown}
          >
            {items.map((item, idx) => {
              const isCheckable = item.checked !== undefined;
              return (
                <div key={item.id} className="av-nav-menu-entry">
                  {item.separatorBefore && (
                    <div role="separator" className="av-nav-menu-sep" />
                  )}
                  <button
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    type="button"
                    role={isCheckable ? "menuitemcheckbox" : "menuitem"}
                    aria-checked={isCheckable ? item.checked : undefined}
                    disabled={item.disabled}
                    data-tone={item.tone ?? "default"}
                    data-active={idx === activeIndex ? "true" : undefined}
                    className="av-nav-menu-item"
                    onMouseEnter={() => !item.disabled && setActiveIndex(idx)}
                    onClick={() => {
                      if (item.disabled) return;
                      item.onSelect();
                      setOpen(false);
                    }}
                  >
                    {item.icon && (
                      <span className="av-nav-menu-icon" aria-hidden="true">
                        {item.icon}
                      </span>
                    )}
                    <span className="av-nav-menu-label">{item.label}</span>
                    {isCheckable && item.checked && (
                      <span className="av-nav-menu-check" aria-hidden="true">
                        ✓
                      </span>
                    )}
                    {item.shortcut && <kbd className="av-ui-kbd">{item.shortcut}</kbd>}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. AgentToastProvider, useAgentToast & AgentToastViewport                  */
/* -------------------------------------------------------------------------- */

export interface AgentToastInput {
  id?: string;
  title: string;
  description?: string;
  tone?: AgentBadgeTone;
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
}

export interface AgentToastRecord extends AgentToastInput {
  id: string;
  tone: AgentBadgeTone;
  durationMs: number;
}

interface AgentToastContextValue {
  toasts: readonly AgentToastRecord[];
  toast: (input: AgentToastInput) => string;
  dismiss: (id: string) => void;
  clearAll: () => void;
}

const AgentToastContext = createContext<AgentToastContextValue>({
  toasts: [],
  toast: () => "",
  dismiss: () => {},
  clearAll: () => {},
});

export function useAgentToast(): AgentToastContextValue {
  return useContext(AgentToastContext);
}

export interface AgentToastProviderProps {
  children: ReactNode;
  maxVisible?: number;
  position?: "bottom-right" | "top-right" | "top-center";
}

export function AgentToastProvider({
  children,
  maxVisible = 4,
  position = "bottom-right",
}: AgentToastProviderProps) {
  const [toasts, setToasts] = useState<AgentToastRecord[]>([]);
  const counterRef = useRef(0);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearAll = useCallback(() => {
    timersRef.current.forEach((timer) => clearTimeout(timer));
    timersRef.current.clear();
    setToasts([]);
  }, []);

  const scheduleDismiss = useCallback(
    (id: string, ms: number) => {
      const existing = timersRef.current.get(id);
      if (existing) {
        clearTimeout(existing);
        timersRef.current.delete(id);
      }
      if (ms <= 0) return;
      const timer = setTimeout(() => dismiss(id), ms);
      timersRef.current.set(id, timer);
    },
    [dismiss],
  );

  const toast = useCallback(
    (input: AgentToastInput): string => {
      const id = input.id ?? `av-toast-${++counterRef.current}`;
      const record: AgentToastRecord = {
        ...input,
        id,
        tone: input.tone ?? "neutral",
        durationMs: input.durationMs ?? 3600,
      };
      setToasts((prev) => {
        const filtered = prev.filter((item) => item.id !== id);
        return [...filtered, record].slice(-maxVisible);
      });
      scheduleDismiss(id, record.durationMs);
      return id;
    },
    [maxVisible, scheduleDismiss],
  );

  useEffect(() => () => clearAll(), [clearAll]);

  const value = useMemo<AgentToastContextValue>(
    () => ({ toasts, toast, dismiss, clearAll }),
    [toasts, toast, dismiss, clearAll],
  );

  return (
    <AgentToastContext.Provider value={value}>
      {children}
      <AgentToastViewport
        toasts={toasts}
        position={position}
        onDismiss={dismiss}
        onPause={(id) => {
          const timer = timersRef.current.get(id);
          if (timer) {
            clearTimeout(timer);
            timersRef.current.delete(id);
          }
        }}
        onResume={(id, ms) => scheduleDismiss(id, Math.min(ms, 2200))}
      />
    </AgentToastContext.Provider>
  );
}

export interface AgentToastViewportProps {
  toasts: readonly AgentToastRecord[];
  position?: "bottom-right" | "top-right" | "top-center";
  onDismiss: (id: string) => void;
  onPause?: (id: string) => void;
  onResume?: (id: string, durationMs: number) => void;
}

export function AgentToastViewport({
  toasts,
  position = "bottom-right",
  onDismiss,
  onPause,
  onResume,
}: AgentToastViewportProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="av-nav-toast-viewport"
      data-position={position}
      aria-label="Notifications"
    >
      {toasts.map((item) => {
        const isAssertive = item.tone === "danger" || item.tone === "warn";
        return (
          <div
            key={item.id}
            role={isAssertive ? "alert" : "status"}
            aria-live={isAssertive ? "assertive" : "polite"}
            data-tone={item.tone}
            className="av-nav-toast"
            onMouseEnter={() => onPause?.(item.id)}
            onMouseLeave={() => onResume?.(item.id, item.durationMs)}
            onFocus={() => onPause?.(item.id)}
            onBlur={() => onResume?.(item.id, item.durationMs)}
          >
            <span className="av-nav-toast-indicator" aria-hidden="true" />
            <div className="av-nav-toast-copy">
              <div className="av-nav-toast-title">{item.title}</div>
              {item.description && (
                <div className="av-nav-toast-desc">{item.description}</div>
              )}
            </div>
            {item.actionLabel && item.onAction && (
              <button
                type="button"
                className="av-nav-toast-action"
                onClick={() => {
                  item.onAction?.();
                  onDismiss(item.id);
                }}
              >
                {item.actionLabel}
              </button>
            )}
            <button
              type="button"
              className="av-nav-toast-close"
              aria-label="Dismiss notification"
              onClick={() => onDismiss(item.id)}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. AgentAlertBanner                                                        */
/* -------------------------------------------------------------------------- */

export interface AgentAlertBannerProps {
  title: string;
  description?: string;
  tone?: "info" | "success" | "warn" | "danger";
  icon?: ReactNode;
  actions?: ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
}

export function AgentAlertBanner({
  title,
  description,
  tone = "info",
  icon,
  actions,
  onDismiss,
  dismissLabel = "Dismiss",
  className,
}: AgentAlertBannerProps) {
  const isUrgent = tone === "danger" || tone === "warn";
  return (
    <div
      role={isUrgent ? "alert" : "status"}
      data-tone={tone}
      className={cx("av-nav-banner", className)}
    >
      {icon && (
        <span className="av-nav-banner-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <div className="av-nav-banner-copy">
        <div className="av-nav-banner-title">{title}</div>
        {description && <div className="av-nav-banner-desc">{description}</div>}
      </div>
      {(actions || onDismiss) && (
        <div className="av-nav-banner-actions">
          {actions}
          {onDismiss && (
            <button
              type="button"
              className="av-nav-banner-dismiss"
              aria-label={dismissLabel}
              onClick={onDismiss}
            >
              ×
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. AgentAdaptiveSheet (Desktop Centered Dialog <-> Mobile Bottom Sheet)    */
/* -------------------------------------------------------------------------- */

export interface AgentAdaptiveSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: "sm" | "md" | "lg" | "xl";
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  swipeToDismiss?: boolean;
  footer?: ReactNode;
  closeLabel?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Industry-standard cross-platform overlay primitive:
 * - Desktop / Tablet (>= 640px): centered modal dialog with size constraint.
 * - Mobile (< 640px): thumb-reachable bottom sheet with grab handle, safe-area
 *   inset padding, and vertical swipe-down-to-dismiss gesture.
 * Enforces WAI-ARIA dialog semantics, Tab focus trapping, focus return,
 * Escape dismissal, and native WebView occlusion signaling.
 */
export function AgentAdaptiveSheet({
  open,
  onClose,
  title,
  description,
  size = "md",
  closeOnBackdrop = true,
  closeOnEscape = true,
  swipeToDismiss = true,
  footer,
  closeLabel = "Close",
  className,
  children,
}: AgentAdaptiveSheetProps) {
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const startedOnBackdropRef = useRef(true);
  const dragStartYRef = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const titleId = useId();
  const descId = useId();

  useOverlayOcclusion(open);

  useEffect(() => {
    if (!open) {
      setDragOffsetY(0);
      return;
    }

    const active = document.activeElement;
    previousFocusRef.current = active instanceof HTMLElement ? active : null;
    const surface = surfaceRef.current;
    if (surface && (!active || !surface.contains(active))) {
      surface.focus?.({ preventScroll: true });
    }

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && closeOnEscape && !event.defaultPrevented) {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key === "Tab" && surfaceRef.current) {
        const focusables = getFocusableElements(surfaceRef.current);
        if (focusables.length === 0) {
          event.preventDefault();
          surfaceRef.current.focus?.({ preventScroll: true });
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (
          event.shiftKey &&
          (document.activeElement === first || document.activeElement === surfaceRef.current)
        ) {
          event.preventDefault();
          last.focus?.({ preventScroll: true });
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus?.({ preventScroll: true });
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected !== false) {
        prev.focus?.({ preventScroll: true });
      }
    };
  }, [open, closeOnEscape]);

  const handleGrabPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!swipeToDismiss) return;
    dragStartYRef.current = event.clientY;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handleGrabPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const delta = Math.max(0, event.clientY - dragStartYRef.current);
    setDragOffsetY(delta);
  };

  const handleGrabPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const delta = Math.max(0, event.clientY - dragStartYRef.current);
    dragStartYRef.current = null;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      // Ignore
    }
    if (delta > 88) {
      setDragOffsetY(0);
      onClose();
    } else {
      setDragOffsetY(0);
    }
  };

  if (!open) return null;

  return (
    <div
      className="av-nav-sheet-backdrop"
      data-overlay-backdrop="true"
      onPointerDown={(e) => {
        startedOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const started = startedOnBackdropRef.current;
        startedOnBackdropRef.current = true;
        if (closeOnBackdrop && started && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={surfaceRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        data-size={size}
        className={cx("av-nav-sheet", className)}
        style={dragOffsetY > 0 ? { transform: `translateY(${dragOffsetY}px)` } : undefined}
      >
        <div
          className="av-nav-sheet-grab-area"
          onPointerDown={handleGrabPointerDown}
          onPointerMove={handleGrabPointerMove}
          onPointerUp={handleGrabPointerUp}
          onPointerCancel={handleGrabPointerUp}
          aria-hidden="true"
        >
          <span className="av-nav-sheet-grab-bar" />
        </div>
        <div className="av-nav-sheet-header">
          <div className="av-nav-sheet-heading">
            <h2 id={titleId} className="av-nav-sheet-title">
              {title}
            </h2>
            {description && (
              <p id={descId} className="av-nav-sheet-desc">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            className="av-nav-sheet-close"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <path d="m3 3 8 8m0-8-8 8" />
            </svg>
          </button>
        </div>
        <div className="av-nav-sheet-body">{children}</div>
        {footer && <div className="av-nav-sheet-footer">{footer}</div>}
      </div>
    </div>
  );
}
