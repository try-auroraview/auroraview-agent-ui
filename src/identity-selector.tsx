"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  filterIdentities,
  flattenIdentityGroups,
  groupIdentities,
  identityInitials,
  identityKey,
  isIdentityComposingKey,
  isIdentitySelectable,
  isSafeIdentityAvatarUrl,
  moveActiveIdentityIndex,
  sameIdentity,
  type AgentIdentityAvailability,
  type AgentIdentityKind,
  type AgentIdentityOption,
  type AgentIdentityPresentationMode,
  type AgentIdentityRef,
  type AgentIdentitySelectionError,
  type AgentIdentitySurface,
} from "./identity-selector-model.js";
export {
  AgentTeamActivitySummary,
  type AgentTeamActivityLabels,
  type AgentTeamActivitySummaryProps,
} from "./identity-team-activity.js";

export interface AgentIdentitySelectorLabels {
  selectorLabel?: string;
  searchPlaceholder?: string;
  searchLabel?: string;
  primaryGroup?: string;
  teamGroup?: string;
  botGroup?: string;
  emptyRoster?: string;
  emptySearch?: string;
  createLabel?: string;
  manageLabel?: string;
  profileLabel?: string;
  settingsLabel?: string;
  pendingLabel?: string;
  unavailableLabel?: string;
  disconnectedLabel?: string;
  busyLabel?: string;
  memberCountSuffix?: string;
  closeLabel?: string;
}

export interface AgentIdentityRosterProps {
  items: readonly AgentIdentityOption[];
  selected?: AgentIdentityRef | null;
  pendingSelection?: AgentIdentityRef | null;
  selectionError?: AgentIdentitySelectionError | null;
  onSelect: (identity: AgentIdentityRef) => void;
  onCreate?: () => void;
  onManage?: () => void;
  renderAvatar?: (item: AgentIdentityOption) => ReactNode;
  surface?: AgentIdentitySurface;
  searchable?: boolean;
  autoFocusSearch?: boolean;
  onRequestClose?: () => void;
  labels?: AgentIdentitySelectorLabels;
  className?: string;
}

export interface AgentIdentitySelectorProps {
  items: readonly AgentIdentityOption[];
  selected: AgentIdentityRef;
  pendingSelection?: AgentIdentityRef | null;
  selectionError?: AgentIdentitySelectionError | null;
  onSelect: (identity: AgentIdentityRef) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  mode?: AgentIdentityPresentationMode;
  surface?: Exclude<AgentIdentitySurface, "inline">;
  searchable?: boolean;
  onCreate?: () => void;
  onManage?: () => void;
  onOpenProfile?: (identity: AgentIdentityRef) => void;
  onOpenSettings?: (identity: AgentIdentityRef) => void;
  renderAvatar?: (item: AgentIdentityOption) => ReactNode;
  labels?: AgentIdentitySelectorLabels;
  className?: string;
}

function IdentityAvatar({
  item,
  size = "sm",
  renderAvatar,
}: {
  item: AgentIdentityOption;
  size?: "sm" | "md";
  renderAvatar?: (item: AgentIdentityOption) => ReactNode;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const avatarSrc = isSafeIdentityAvatarUrl(item.avatar) && item.avatar ? item.avatar.trim() : null;
  if (renderAvatar) return <span className={`av-id-avatar av-id-avatar--${size}`} aria-hidden="true">{renderAvatar(item)}</span>;
  if (avatarSrc && failedSrc !== avatarSrc) {
    return (
      <span className={`av-id-avatar av-id-avatar--${size}`} aria-hidden="true">
        <img src={avatarSrc} alt="" referrerPolicy="no-referrer" onError={() => setFailedSrc(avatarSrc)} />
      </span>
    );
  }
  return (
    <span className={`av-id-avatar av-id-avatar--${size} av-id-avatar--${item.kind}`} aria-hidden="true" style={item.accentColor ? { borderColor: item.accentColor } : undefined}>
      {item.kind === "team" ? (
        <svg viewBox="0 0 16 16" width="12" height="12" fill="none">
          <circle cx="6" cy="5.5" r="2.2" stroke="currentColor" strokeWidth="1.35" />
          <path d="M2.2 12.2c.4-1.9 1.9-3 3.8-3s3.4 1.1 3.8 3" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          <circle cx="11.2" cy="6.2" r="1.7" stroke="currentColor" strokeWidth="1.2" />
          <path d="M11 9.5c1.5.1 2.7 1 3 2.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      ) : (
        <span className="av-id-avatar-initials">{identityInitials(item.name)}</span>
      )}
    </span>
  );
}

function StatusDot({ availability, pending }: { availability?: AgentIdentityAvailability; pending?: boolean }) {
  return <span className="av-id-status-dot" data-state={pending ? "pending" : availability ?? "available"} aria-hidden="true" />;
}

function availabilityText(
  item: AgentIdentityOption,
  labels?: AgentIdentitySelectorLabels,
): string | undefined {
  if (item.availabilityReason?.trim()) return item.availabilityReason.trim();
  if (item.availability === "unavailable") return labels?.unavailableLabel ?? "Unavailable";
  if (item.availability === "disconnected") return labels?.disconnectedLabel ?? "Disconnected";
  if (item.availability === "busy") return labels?.busyLabel ?? "Busy";
  return undefined;
}

/**
 * Reusable identity roster content shared between popover/sheet pickers
 * (embedded DCC sidebars) and wide inline Desktop sidebars.
 */
export function AgentIdentityRoster({
  items,
  selected,
  pendingSelection,
  selectionError,
  onSelect,
  onCreate,
  onManage,
  renderAvatar,
  surface = "popover",
  searchable = true,
  autoFocusSearch = false,
  onRequestClose,
  labels,
  className,
}: AgentIdentityRosterProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);
  const listboxId = useId();
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement | null>(null);
  const listboxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!autoFocusSearch) return;
    if (searchable) searchRef.current?.focus({ preventScroll: true });
    else listboxRef.current?.focus({ preventScroll: true });
  }, [autoFocusSearch, searchable]);

  const filtered = useMemo(() => filterIdentities(items, query), [items, query]);
  const groups = useMemo(
    () =>
      groupIdentities(filtered, {
        primary: labels?.primaryGroup,
        team: labels?.teamGroup,
        bot: labels?.botGroup,
      }),
    [filtered, labels?.primaryGroup, labels?.teamGroup, labels?.botGroup],
  );
  const flatItems = useMemo(() => flattenIdentityGroups(groups), [groups]);
  const resolvedIndex = activeIndex >= 0 && activeIndex < flatItems.length ? activeIndex : -1;
  const activeOption = resolvedIndex >= 0 ? flatItems[resolvedIndex] : undefined;

  const commitSelect = (item: AgentIdentityOption) => {
    if (!isIdentitySelectable(item)) return;
    onSelect({ id: item.id, kind: item.kind });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (isIdentityComposingKey(event.nativeEvent)) return;
    if (event.key === "Escape" && onRequestClose) {
      event.preventDefault();
      event.stopPropagation();
      onRequestClose();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex(moveActiveIdentityIndex(flatItems, resolvedIndex, "next"));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(moveActiveIdentityIndex(flatItems, resolvedIndex, "prev"));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(moveActiveIdentityIndex(flatItems, resolvedIndex, "first"));
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(moveActiveIdentityIndex(flatItems, resolvedIndex, "last"));
    } else if (event.key === "Enter" && activeOption) {
      event.preventDefault();
      commitSelect(activeOption);
    }
  };

  const groupIndexOffsets = new Map<AgentIdentityKind, number>();
  let runningOffset = 0;
  for (const group of groups) {
    groupIndexOffsets.set(group.kind, runningOffset);
    runningOffset += group.items.length;
  }

  return (
    <div
      data-slot="identity-roster"
      data-surface={surface}
      className={className ? `av-id-roster ${className}` : "av-id-roster"}
      onKeyDown={handleKeyDown}
    >
      {searchable ? (
        <div className="av-id-search-row">
          <input
            ref={searchRef} id={searchId} type="search" role="combobox" aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={activeOption ? `${listboxId}-${identityKey(activeOption)}` : undefined}
            aria-label={labels?.searchLabel ?? "Search agents and teams"}
            placeholder={labels?.searchPlaceholder ?? "Search assistants, teams, bots..."}
            data-slot="identity-search" value={query}
            onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }}
            className="av-id-search"
          />
        </div>
      ) : null}

      {selectionError ? (
        <div role="alert" data-slot="identity-selection-error" className="av-id-error">
          {selectionError.message}
        </div>
      ) : null}

      <div
        ref={listboxRef} id={listboxId} role="listbox" tabIndex={-1}
        aria-label={labels?.selectorLabel ?? "Conversation recipients"} className="av-id-listbox"
      >
        {flatItems.length === 0 ? (
          <p role="status" data-slot="identity-empty" className="av-id-empty">
            {items.length === 0
              ? (labels?.emptyRoster ?? "No authorized agents or teams available.")
              : (labels?.emptySearch ?? "No matching agents or teams.")}
          </p>
        ) : (
          groups.map((group) => {
            const offset = groupIndexOffsets.get(group.kind) ?? 0;
            const groupLabelId = `${listboxId}-group-${group.kind}`;
            return (
              <div key={group.kind} role="group" aria-labelledby={groupLabelId} data-slot="identity-group" data-group-kind={group.kind} className="av-id-group">
                <div id={groupLabelId} className="av-id-group-heading">{group.label}</div>
                {group.items.map((item, localIdx) => {
                  const flatIdx = offset + localIdx;
                  const ref: AgentIdentityRef = { id: item.id, kind: item.kind };
                  const isSelected = sameIdentity(selected, ref);
                  const isPending = sameIdentity(pendingSelection, ref);
                  const isFailed = sameIdentity(selectionError?.target, ref);
                  const selectable = isIdentitySelectable(item);
                  const reason = availabilityText(item, labels);
                  return (
                    <button
                      key={identityKey(ref)} id={`${listboxId}-${identityKey(ref)}`}
                      type="button" role="option" aria-selected={isSelected}
                      aria-disabled={!selectable || undefined} aria-busy={isPending || undefined}
                      data-slot="identity-option" data-identity-id={item.id} data-identity-kind={item.kind}
                      data-selected={isSelected ? "true" : undefined} data-pending={isPending ? "true" : undefined}
                      data-failed={isFailed ? "true" : undefined} data-focused={flatIdx === resolvedIndex ? "true" : undefined}
                      disabled={!selectable} onMouseEnter={() => setActiveIndex(flatIdx)}
                      onClick={() => commitSelect(item)} className="av-id-option"
                    >
                      <IdentityAvatar item={item} size="sm" renderAvatar={renderAvatar} />
                      <span className="av-id-option-body">
                        <span className="av-id-option-title-row">
                          <span className="av-id-option-name" title={item.name}>{item.name}</span>
                          {typeof item.memberCount === "number" ? (
                            <span className="av-id-member-count">{item.memberCount} {labels?.memberCountSuffix ?? "members"}</span>
                          ) : null}
                        </span>
                        {item.roleLabel || item.description || reason ? (
                          <span className="av-id-option-meta">
                            {[item.roleLabel, item.description, reason].filter(Boolean).join(" · ")}
                          </span>
                        ) : null}
                      </span>
                      <span className="av-id-option-trailing">
                        {isPending ? (
                          <span className="av-id-pending-pill" data-slot="identity-pending-badge">{labels?.pendingLabel ?? "Switching..."}</span>
                        ) : (
                          <StatusDot availability={item.availability} />
                        )}
                        {isSelected ? <span className="av-id-check" aria-hidden="true">✓</span> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })
        )}
      </div>

      {onCreate || onManage ? (
        <div className="av-id-footer" data-slot="identity-footer">
          {onCreate ? (
            <button type="button" data-slot="identity-create" className="av-id-footer-btn" onClick={onCreate}>
              {labels?.createLabel ?? "+ New"}
            </button>
          ) : null}
          {onManage ? (
            <button type="button" data-slot="identity-manage" className="av-id-footer-btn" onClick={onManage}>
              {labels?.manageLabel ?? "Manage"}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Compact controlled header identity selector supporting Desktop popovers
 * and narrow embedded DCC sheets without adding a third permanent rail.
 */
export function AgentIdentitySelector({
  items,
  selected,
  pendingSelection,
  selectionError,
  onSelect,
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  mode = "minimal",
  surface = "popover",
  searchable = true,
  onCreate,
  onManage,
  onOpenProfile,
  onOpenSettings,
  renderAvatar,
  labels,
  className,
}: AgentIdentitySelectorProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const isControlled = controlledOpen !== undefined;
  const isOpen = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = useCallback((next: boolean) => {
    if (!isControlled) setUncontrolledOpen(next);
    onOpenChange?.(next);
  }, [isControlled, onOpenChange]);
  const closePanel = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
  }, [setOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (event: Event) => {
      const target = event.target as Node | null;
      if (target && rootRef.current?.contains(target)) return;
      closePanel(false);
    };
    const handleDocKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || isIdentityComposingKey(event)) return;
      const target = event.target as Node | null;
      if (target && rootRef.current?.contains(target)) return;
      event.preventDefault();
      closePanel(true);
    };
    document.addEventListener("pointerdown", handleOutside, true);
    document.addEventListener("mousedown", handleOutside, true);
    document.addEventListener("keydown", handleDocKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutside, true);
      document.removeEventListener("mousedown", handleOutside, true);
      document.removeEventListener("keydown", handleDocKeyDown);
    };
  }, [isOpen, closePanel]);
  const activeItem =
    items.find((item) => sameIdentity(item, selected)) ?? {
      id: selected.id,
      kind: selected.kind,
      name: labels?.selectorLabel ?? "Primary Assistant",
      availability: "available" as const,
    };
  const isPending = Boolean(pendingSelection);

  return (
    <div
      ref={rootRef} data-slot="identity-selector" data-mode={mode} data-surface={surface}
      data-open={isOpen ? "true" : "false"} className={className ? `av-id-selector ${className}` : "av-id-selector"}
      onKeyDown={(event) => {
        if (!isOpen || event.key !== "Escape" || event.defaultPrevented || isIdentityComposingKey(event.nativeEvent)) return;
        event.preventDefault();
        event.stopPropagation();
        closePanel(true);
      }}
    >
      <div className="av-id-trigger-row">
        <button
          ref={triggerRef} type="button" data-slot="identity-trigger" aria-haspopup="listbox"
          aria-expanded={isOpen} aria-controls={panelId} aria-busy={isPending || undefined}
          onClick={() => setOpen(!isOpen)} className="av-id-trigger"
        >
          <IdentityAvatar item={activeItem} size="sm" renderAvatar={renderAvatar} />
          <span className="av-id-trigger-name" title={activeItem.name}>{activeItem.name}</span>
          <StatusDot availability={activeItem.availability} pending={isPending} />
          <span className="av-id-chevron" aria-hidden="true" data-open={isOpen ? "true" : "false"}>
            <svg viewBox="0 0 12 12" width="11" height="11" fill="none">
              <path d="M3 4.5 6 7.5 9 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
        {onOpenProfile ? (
          <button
            type="button" data-slot="identity-profile-action" className="av-id-icon-btn"
            aria-label={labels?.profileLabel ?? "Identity profile"}
            title={labels?.profileLabel ?? "Identity profile"}
            onClick={() => onOpenProfile(selected)}
          >
            <svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
              <circle cx="8" cy="5.5" r="2.5" stroke="currentColor" strokeWidth="1.35" />
              <path d="M3 13c.5-2.5 2.4-3.8 5-3.8s4.5 1.3 5 3.8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
            </svg>
          </button>
        ) : null}
        {onOpenSettings ? (
          <button
            type="button" data-slot="identity-settings-action" className="av-id-icon-btn"
            aria-label={labels?.settingsLabel ?? "Identity settings"}
            title={labels?.settingsLabel ?? "Identity settings"}
            onClick={() => onOpenSettings(selected)}
          >
            <svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="2.1" stroke="currentColor" strokeWidth="1.35" />
              <path d="M8 2.2v1.6M8 12.2v1.6M2.2 8h1.6M12.2 8h1.6" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
            </svg>
          </button>
        ) : null}
      </div>
      <span className="av-id-sr-only" aria-live="polite">
        {isPending ? (labels?.pendingLabel ?? "Switching...") : selectionError ? selectionError.message : ""}
      </span>
      {isOpen ? (
        <div id={panelId} data-slot="identity-panel" data-surface={surface} className={`av-id-panel av-id-panel--${surface}`}>
          {surface === "sheet" ? (
            <div className="av-id-sheet-header">
              <span className="av-id-sheet-title">{labels?.selectorLabel ?? "Select recipient"}</span>
              <button type="button" aria-label={labels?.closeLabel ?? "Close"} className="av-id-icon-btn" onClick={() => setOpen(false)}>×</button>
            </div>
          ) : null}
          <AgentIdentityRoster
            items={items} selected={selected} pendingSelection={pendingSelection}
            selectionError={selectionError} onSelect={onSelect} onCreate={onCreate}
            onManage={onManage} renderAvatar={renderAvatar} surface={surface}
            searchable={searchable} autoFocusSearch onRequestClose={() => closePanel(true)} labels={labels}
          />
        </div>
      ) : null}
    </div>
  );
}
