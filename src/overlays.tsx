"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useOverlayOcclusion } from "./overlay-context.js";

function joinClass(...parts: (string | false | null | undefined)[]): string {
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

function CloseIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="m3 3 8 8m0-8-8 8" />
    </svg>
  );
}

/** Shared modal lifecycle: focus capture/restore, Escape close, and Tab focus loop. */
export function useModalSurface(
  open: boolean,
  surfaceRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  closeOnEscape: boolean,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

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
        if (event.shiftKey && (document.activeElement === first || document.activeElement === surfaceRef.current)) {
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
  }, [open, closeOnEscape, surfaceRef]);
}

/* -------------------------------------------------------------------------- */
/* 1. AgentDialog                                                             */
/* -------------------------------------------------------------------------- */

export interface AgentDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: "sm" | "md" | "lg";
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  footer?: ReactNode;
  closeLabel?: string;
  className?: string;
  children: ReactNode;
}

export function AgentDialog({
  open,
  onClose,
  title,
  description,
  size = "md",
  closeOnBackdrop = true,
  closeOnEscape = true,
  footer,
  closeLabel = "Close",
  className,
  children,
}: AgentDialogProps) {
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const pointerStartedOnBackdropRef = useRef(true);
  const titleId = useId();
  const descId = useId();

  useOverlayOcclusion(open);
  useModalSurface(open, surfaceRef, onClose, closeOnEscape);

  if (!open) return null;

  return (
    <div
      className="av-agent-overlay-backdrop av-agent-dialog-backdrop"
      data-overlay-backdrop="true"
      onPointerDown={(event) => {
        pointerStartedOnBackdropRef.current = event.target === event.currentTarget;
      }}
      onMouseDown={(event) => {
        pointerStartedOnBackdropRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        const startedOnBackdrop = pointerStartedOnBackdropRef.current;
        pointerStartedOnBackdropRef.current = true;
        if (closeOnBackdrop && startedOnBackdrop && event.target === event.currentTarget) {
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
        className={joinClass("av-agent-dialog", `av-agent-dialog-${size}`, className)}
      >
        <div className="av-agent-overlay-header">
          <div className="av-agent-overlay-heading">
            <h2 id={titleId} className="av-agent-overlay-title">
              {title}
            </h2>
            {description && (
              <p id={descId} className="av-agent-overlay-description">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            className="av-agent-overlay-close"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="av-agent-overlay-body">{children}</div>

        {footer && <div className="av-agent-overlay-footer">{footer}</div>}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentDrawer                                                             */
/* -------------------------------------------------------------------------- */

export interface AgentDrawerProps {
  open: boolean;
  onClose: () => void;
  side?: "left" | "right" | "bottom";
  title: string;
  description?: string;
  width?: string;
  height?: string;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  footer?: ReactNode;
  closeLabel?: string;
  className?: string;
  children: ReactNode;
}

export function AgentDrawer({
  open,
  onClose,
  side = "right",
  title,
  description,
  width,
  height,
  closeOnBackdrop = true,
  closeOnEscape = true,
  footer,
  closeLabel = "Close",
  className,
  children,
}: AgentDrawerProps) {
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const pointerStartedOnBackdropRef = useRef(true);
  const titleId = useId();
  const descId = useId();

  useOverlayOcclusion(open);
  useModalSurface(open, surfaceRef, onClose, closeOnEscape);

  if (!open) return null;

  const drawerStyle: CSSProperties | undefined =
    width || height
      ? ({
          ...(width ? { "--av-agent-drawer-width": width } : {}),
          ...(height ? { "--av-agent-drawer-height": height } : {}),
        } as CSSProperties)
      : undefined;

  return (
    <div
      className="av-agent-overlay-backdrop av-agent-drawer-backdrop"
      data-overlay-backdrop="true"
      data-side={side}
      onPointerDown={(event) => {
        pointerStartedOnBackdropRef.current = event.target === event.currentTarget;
      }}
      onMouseDown={(event) => {
        pointerStartedOnBackdropRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        const startedOnBackdrop = pointerStartedOnBackdropRef.current;
        pointerStartedOnBackdropRef.current = true;
        if (closeOnBackdrop && startedOnBackdrop && event.target === event.currentTarget) {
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
        data-side={side}
        style={drawerStyle}
        className={joinClass("av-agent-drawer", `av-agent-drawer-${side}`, className)}
      >
        <div className="av-agent-overlay-header">
          <div className="av-agent-overlay-heading">
            <h2 id={titleId} className="av-agent-overlay-title">
              {title}
            </h2>
            {description && (
              <p id={descId} className="av-agent-overlay-description">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            className="av-agent-overlay-close"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="av-agent-overlay-body">{children}</div>

        {footer && <div className="av-agent-overlay-footer">{footer}</div>}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentContextMenu                                                        */
/* -------------------------------------------------------------------------- */

export interface AgentContextMenuItem {
  id: string;
  label: string;
  shortcut?: string;
  icon?: ReactNode;
  tone?: "default" | "danger";
  disabled?: boolean;
  separatorBefore?: boolean;
}

export interface AgentContextMenuProps {
  open: boolean;
  x: number;
  y: number;
  items: readonly AgentContextMenuItem[];
  onSelect: (item: AgentContextMenuItem) => void;
  onClose: () => void;
  ariaLabel?: string;
  className?: string;
}

const VIEWPORT_PADDING = 8;

function clampMenuPosition(
  x: number,
  y: number,
  width: number,
  height: number,
): { left: number; top: number } {
  const safeX = Number.isFinite(x) ? x : VIEWPORT_PADDING;
  const safeY = Number.isFinite(y) ? y : VIEWPORT_PADDING;
  const vw = typeof window !== "undefined" && window.innerWidth > 0 ? window.innerWidth : 1024;
  const vh = typeof window !== "undefined" && window.innerHeight > 0 ? window.innerHeight : 768;
  const maxLeft = Math.max(VIEWPORT_PADDING, vw - width - VIEWPORT_PADDING);
  const maxTop = Math.max(VIEWPORT_PADDING, vh - height - VIEWPORT_PADDING);
  return {
    left: Math.min(Math.max(VIEWPORT_PADDING, safeX), maxLeft),
    top: Math.min(Math.max(VIEWPORT_PADDING, safeY), maxTop),
  };
}

function findNextMenuEnabled(
  items: readonly AgentContextMenuItem[],
  start: number,
  direction: 1 | -1,
): number {
  const len = items.length;
  if (len === 0) return -1;
  for (let step = 1; step <= len; step++) {
    const idx = (((start + direction * step) % len) + len) % len;
    if (!items[idx]?.disabled) return idx;
  }
  return -1;
}

export function AgentContextMenu({
  open,
  x,
  y,
  items,
  onSelect,
  onClose,
  ariaLabel = "Context menu",
  className,
}: AgentContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const lastHandledEventRef = useRef<Event | null>(null);
  const estimatedWidth = 220;
  const estimatedHeight = Math.max(44, items.length * 34 + 12);

  const [position, setPosition] = useState(() =>
    clampMenuPosition(x, y, estimatedWidth, estimatedHeight),
  );
  const [activeIndex, setActiveIndex] = useState(-1);

  useOverlayOcclusion(open);

  useEffect(() => {
    if (!open) return;
    const firstEnabled = items.findIndex((item) => !item.disabled);
    setActiveIndex(firstEnabled);
    menuRef.current?.focus?.({ preventScroll: true });
  }, [open, items]);

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const rect = menuRef.current?.getBoundingClientRect?.();
      const width = rect && rect.width > 0 ? rect.width : estimatedWidth;
      const height = rect && rect.height > 0 ? rect.height : estimatedHeight;
      setPosition(clampMenuPosition(x, y, width, height));
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    return () => window.removeEventListener("resize", updatePosition);
  }, [open, x, y, estimatedWidth, estimatedHeight]);

  const commitItem = useCallback(
    (item: AgentContextMenuItem) => {
      if (item.disabled) return;
      onSelect(item);
      onClose();
    },
    [onSelect, onClose],
  );

  const handleNavigationKey = useCallback(
    (key: string, prevent: () => void, stop: () => void) => {
      if (key === "Escape") {
        prevent();
        stop();
        onClose();
        return;
      }
      if (key === "ArrowDown") {
        prevent();
        setActiveIndex((prev) =>
          prev < 0
            ? items.findIndex((item) => !item.disabled)
            : findNextMenuEnabled(items, prev, 1),
        );
      } else if (key === "ArrowUp") {
        prevent();
        setActiveIndex((prev) => {
          if (prev < 0) {
            for (let i = items.length - 1; i >= 0; i--) {
              if (!items[i]?.disabled) return i;
            }
            return -1;
          }
          return findNextMenuEnabled(items, prev, -1);
        });
      } else if (key === "Home") {
        prevent();
        setActiveIndex(items.findIndex((item) => !item.disabled));
      } else if (key === "End") {
        prevent();
        for (let i = items.length - 1; i >= 0; i--) {
          if (!items[i]?.disabled) {
            setActiveIndex(i);
            break;
          }
        }
      } else if (key === "Enter" || key === " ") {
        const activeItem = activeIndex >= 0 ? items[activeIndex] : undefined;
        if (activeItem && !activeItem.disabled) {
          prevent();
          commitItem(activeItem);
        }
      }
    },
    [items, activeIndex, commitItem, onClose],
  );

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: Event) => {
      const target = event.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      onClose();
    };

    const handleDocKeyDown = (event: globalThis.KeyboardEvent) => {
      if (lastHandledEventRef.current === event || event.defaultPrevented) return;
      lastHandledEventRef.current = event;
      handleNavigationKey(
        event.key,
        () => event.preventDefault(),
        () => event.stopPropagation(),
      );
    };

    document.addEventListener("pointerdown", handleOutside, true);
    document.addEventListener("mousedown", handleOutside, true);
    document.addEventListener("keydown", handleDocKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutside, true);
      document.removeEventListener("mousedown", handleOutside, true);
      document.removeEventListener("keydown", handleDocKeyDown);
    };
  }, [open, onClose, handleNavigationKey]);

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    lastHandledEventRef.current = event.nativeEvent;
    handleNavigationKey(
      event.key,
      () => event.preventDefault(),
      () => event.stopPropagation(),
    );
  };

  if (!open) return null;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={ariaLabel}
      tabIndex={-1}
      className={joinClass("av-agent-context-menu", className)}
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      onKeyDown={handleMenuKeyDown}
    >
      {items.map((item, index) => {
        const isHighlighted = index === activeIndex;
        return (
          <div key={item.id} className="av-agent-context-menu-entry">
            {item.separatorBefore && index > 0 && (
              <div role="separator" className="av-agent-context-menu-separator" />
            )}
            <button
              type="button"
              role="menuitem"
              disabled={item.disabled}
              aria-disabled={item.disabled || undefined}
              data-tone={item.tone ?? "default"}
              data-highlighted={isHighlighted ? "true" : undefined}
              className="av-agent-context-menu-item"
              onMouseEnter={() => {
                if (!item.disabled) setActiveIndex(index);
              }}
              onClick={() => commitItem(item)}
            >
              {item.icon && (
                <span className="av-agent-context-menu-icon" aria-hidden="true">
                  {item.icon}
                </span>
              )}
              <span className="av-agent-context-menu-label">{item.label}</span>
              {item.shortcut && (
                <kbd className="av-agent-context-menu-shortcut">{item.shortcut}</kbd>
              )}
            </button>
          </div>
        );
      })}
    </div>
  );
}
