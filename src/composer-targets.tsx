import { Fragment, useMemo, useState, type ComponentProps, type RefObject } from "react";
import { ComposerPrimitive, unstable_useTriggerPopoverRootContext, useAui, type TriggerMatcher } from "@assistant-ui/react";

export interface AgentTarget {
  id: string;
  label: string;
  badge?: string;
  detail?: string;
  keywords?: readonly string[];
  group?: string;
  groupHint?: string;
  title?: string;
}

export interface AgentComposerTargets {
  items: readonly AgentTarget[];
  showButton?: boolean;
  selectedId?: string;
  onSelect: (id?: string) => void;
  label?: string;
  clearLabel?: string;
  emptyLabel?: string;
  unavailableLabel?: string;
}

export interface AgentComposerSkills {
  items: readonly AgentTarget[];
  selectedIds?: readonly string[];
  disabled?: boolean;
  maxSelections?: number;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  label?: string;
  emptyLabel?: string;
  selectionLabel?: string;
  removeLabel?: string;
}

export interface AgentSlashCommand {
  id: string;
  name: string;
  description?: string;
  badge?: string;
  keywords?: readonly string[];
}

export interface AgentComposerCommands {
  items: readonly AgentSlashCommand[];
  disabled?: boolean;
  onSelect: (command: AgentSlashCommand) => void;
  label?: string;
  emptyLabel?: string;
}

type TriggerAdapter = NonNullable<ComponentProps<typeof ComposerPrimitive.TriggerPopover>["adapter"]>;

/** Preserve picker highlight stability when a host republishes unchanged rows alongside new viewport metadata. */
export function usePickerItems(items: readonly AgentTarget[]) {
  const [previous, setPrevious] = useState(items);
  if (
    previous === items ||
    (previous.length === items.length &&
      items.every((item, index) => {
        const last = previous[index];
        return (
          item.id === last.id &&
          item.label === last.label &&
          item.detail === last.detail &&
          item.badge === last.badge &&
          item.group === last.group &&
          item.groupHint === last.groupHint &&
          item.title === last.title &&
          item.keywords?.length === last.keywords?.length &&
          !item.keywords?.some((word, i) => word !== last.keywords?.[i])
        );
      }))
  ) {
    return previous;
  }
  setPrevious(items);
  return items;
}

/** Detect active CJK/IME composition keydown events (including WebView2 keyCode 229). */
export function composingKey(event: Pick<KeyboardEvent, "isComposing" | "keyCode">): boolean {
  return event.isComposing || event.keyCode === 229;
}

/** Bound each target group separately so a long history cannot hide exact DCC instances or files. */
export function matchingTargets<T extends AgentTarget>(items: readonly T[], query: string): T[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);
  const counts = new Map<string | undefined, number>();
  return items.filter(({ id, label, badge, detail, keywords, group }) => {
    const haystack = [id, label, badge, detail, group, ...(keywords ?? [])]
      .join(" ")
      .toLocaleLowerCase();
    if (!words.every((word) => haystack.includes(word))) return false;
    const count = counts.get(group) ?? 0;
    counts.set(group, count + 1);
    return count < (group ? 16 : 12);
  });
}

export const matchTarget: TriggerMatcher = (text, _trigger, cursor) => {
  const before = text.slice(0, cursor);
  const match = /(?:^|\s)@([^@$\r\n]{0,96})$/u.exec(before);
  if (!match) return null;
  const query = match[1];
  return { query, offset: cursor - query.length - 1, endOffset: cursor };
};

export const matchSkill: TriggerMatcher = (text, _trigger, cursor) => {
  const before = text.slice(0, cursor);
  const match = /(?:^|\s)\$([^\s@$]{0,96})$/u.exec(before);
  if (!match) return null;
  const query = match[1];
  return { query, offset: cursor - query.length - 1, endOffset: cursor };
};

export const matchCommand: TriggerMatcher = (text, _trigger, cursor) => {
  const before = text.slice(0, cursor);
  const match = /(?:^|\s)\/([^\s@$/\r\n]{0,64})$/u.exec(before);
  if (!match) return null;
  const query = match[1];
  return { query, offset: cursor - query.length - 1, endOffset: cursor };
};

function insertTrigger(
  input: HTMLTextAreaElement | null,
  char: "@" | "$" | "/",
  matcher: TriggerMatcher,
  setText: (text: string, options?: { origin?: "user" }) => void,
  setCursorPosition: (pos: number) => void,
) {
  if (!input || input.disabled) return;
  const text = input.value;
  const start = input.selectionStart ?? text.length;
  const end = input.selectionEnd ?? text.length;
  const existingTrigger = start === end && matcher(text, char, start);
  const before = text.slice(0, start);
  const after = text.slice(end);
  const prefix = before && !/\s$/u.test(before) ? " " : "";
  const suffix = after && !/^\s/u.test(after) ? " " : "";
  const draft = existingTrigger ? text : `${before}${prefix}${char}${suffix}${after}`;
  const cursor = existingTrigger ? start : before.length + prefix.length + 1;
  setText(draft, { origin: "user" });
  input.focus({ preventScroll: true });
  requestAnimationFrame(() => {
    if (document.activeElement !== input || input.value !== draft) return;
    input.setSelectionRange(cursor, cursor);
    setCursorPosition(cursor);
  });
}

export function ComposerTargetButton({ inputRef, label = "Choose a target", disabled }: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  label?: string;
  disabled: boolean;
}) {
  const aui = useAui();
  const popovers = unstable_useTriggerPopoverRootContext();

  function openPicker() {
    insertTrigger(
      inputRef.current,
      "@",
      matchTarget,
      (draft, options) => aui.composer.setText(draft, options),
      (cursor) => popovers.getTriggers().get("@")?.resource.setCursorPosition(cursor),
    );
  }

  return <button type="button" className="av-agent-mention-button" aria-label={label} title={label}
    disabled={disabled} onClick={openPicker}>@</button>;
}

export function ComposerSkillButton({ inputRef, label = "Choose a skill", disabled }: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  label?: string;
  disabled: boolean;
}) {
  const aui = useAui();
  const popovers = unstable_useTriggerPopoverRootContext();

  function openPicker() {
    insertTrigger(
      inputRef.current,
      "$",
      matchSkill,
      (draft, options) => aui.composer.setText(draft, options),
      (cursor) => popovers.getTriggers().get("$")?.resource.setCursorPosition(cursor),
    );
  }

  return <button type="button" className="av-agent-mention-button" aria-label={label} title={label}
    disabled={disabled} onClick={openPicker}>$</button>;
}

export function ComposerCommandButton({ inputRef, label = "Run a command", disabled }: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  label?: string;
  disabled: boolean;
}) {
  const aui = useAui();
  const popovers = unstable_useTriggerPopoverRootContext();

  function openPicker() {
    insertTrigger(
      inputRef.current,
      "/",
      matchCommand,
      (draft, options) => aui.composer.setText(draft, options),
      (cursor) => popovers.getTriggers().get("/")?.resource.setCursorPosition(cursor),
    );
  }

  return <button type="button" className="av-agent-mention-button" aria-label={label} title={label}
    disabled={disabled} onClick={openPicker}>/</button>;
}

export function ComposerTarget({ items, selectedId, onSelect, clearLabel, unavailableLabel }: AgentComposerTargets) {
  if (!selectedId) return null;
  const target = items.find(({ id }) => id === selectedId);
  return <div className="av-agent-mention-chip">
    <span aria-hidden="true">@</span>
    <span title={target?.label}>{target?.label ?? unavailableLabel ?? "Target unavailable"}</span>
    {target?.badge && <span className="av-agent-target-badge">{target.badge}</span>}
    {target?.detail && <small title={target.detail}>{target.detail}</small>}
    <button type="button" aria-label={clearLabel ?? "Clear target"} onClick={() => onSelect()}>
      <span aria-hidden="true">×</span>
    </button>
  </div>;
}

export function ComposerSkillSelections({ items, selectedIds, disabled, onRemove, selectionLabel, removeLabel }: AgentComposerSkills) {
  if (!selectedIds?.length) return null;
  const byId = new Map(items.map((item) => [item.id, item]));
  return <div className="av-agent-skill-selections" aria-label={selectionLabel ?? "Selected skills"}>
    {selectedIds.map((id) => {
      const label = byId.get(id)?.label ?? id;
      return <div className="av-agent-mention-chip" key={id}>
        <span aria-hidden="true">$</span><span title={label}>{label}</span>
        <button type="button" disabled={disabled} aria-label={`${removeLabel ?? "Remove"} ${label}`} onClick={() => onRemove(id)}>
          <span aria-hidden="true">×</span>
        </button>
      </div>;
    })}
  </div>;
}

export function ComposerTargetMenu({ items: rows, onSelect, label, emptyLabel }: AgentComposerTargets) {
  const items = usePickerItems(rows);
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const adapter = useMemo<TriggerAdapter>(() => ({
    categories: () => [],
    categoryItems: () => [],
    search(query) {
      return matchingTargets(items, query)
        .map(({ id, label, detail }) => ({ id, type: "target", label, description: detail }));
    },
  }), [items]);

  return <ComposerPrimitive.TriggerPopover char="@" matcher={matchTarget} adapter={adapter}
    aria-label={label ?? "Choose a target"} className="av-agent-mention-menu">
    <ComposerPrimitive.TriggerPopover.Action removeOnExecute onExecute={(item) => onSelect(item.id)} />
    <ComposerPrimitive.TriggerPopoverItems>
      {(matches) => <>
        {matches.length ? matches.map((item, index) => {
          const option = byId.get(item.id);
          const start = !index || byId.get(matches[index - 1].id)?.group !== option?.group;
          return <Fragment key={item.id}>
            {start && <div className="av-agent-mention-heading" aria-hidden="true">
              {option?.group ?? label ?? "Choose a target"}
              {option?.groupHint && <small style={{ marginInlineStart: "0.4rem" }}>{option.groupHint}</small>}
            </div>}
            <ComposerPrimitive.TriggerPopoverItem item={item} title={option?.title}
              aria-label={option?.group ? [option.group, item.label, item.description].filter(Boolean).join(" · ") : undefined}
              className="av-agent-mention-option" onMouseDown={(event) => event.preventDefault()}>
              <div className="av-agent-mention-title">
                <span title={item.label}>{item.label}</span>
                {option?.badge && <span className="av-agent-target-badge">{option.badge}</span>}
              </div>
              {item.description && <small>{item.description}</small>}
            </ComposerPrimitive.TriggerPopoverItem>
          </Fragment>;
        })
        : <p className="av-agent-mention-empty" role="status">{emptyLabel ?? "No matching targets"}</p>}
      </>}
    </ComposerPrimitive.TriggerPopoverItems>
  </ComposerPrimitive.TriggerPopover>;
}

export function ComposerSkillMenu({ items, selectedIds, maxSelections, onSelect, label, emptyLabel }: AgentComposerSkills) {
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const adapter = useMemo<TriggerAdapter>(() => ({
    categories: () => [],
    categoryItems: () => [],
    search(query) {
      const words = query.trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);
      if (maxSelections !== undefined && (selectedIds?.length ?? 0) >= maxSelections) return [];
      return items
        .filter(({ id, label, badge, detail, keywords }) => {
          if (selectedIds?.includes(id)) return false;
          const haystack = [id, label, badge, detail, ...(keywords ?? [])].join(" ").toLocaleLowerCase();
          return words.every((word) => haystack.includes(word));
        })
        .slice(0, 12)
        .map(({ id, label, detail }) => ({ id, type: "skill", label, description: detail }));
    },
  }), [items, selectedIds, maxSelections]);

  return <ComposerPrimitive.TriggerPopover char="$" matcher={matchSkill} adapter={adapter}
    aria-label={label ?? "Choose a skill"} className="av-agent-mention-menu">
    <ComposerPrimitive.TriggerPopover.Action removeOnExecute onExecute={(item) => onSelect(item.id)} />
    <ComposerPrimitive.TriggerPopoverItems>
      {(matches) => <>
        <div className="av-agent-mention-heading" aria-hidden="true">{label ?? "Choose a skill"}</div>
        {matches.length ? matches.map((item) => <ComposerPrimitive.TriggerPopoverItem item={item} key={item.id}
          className="av-agent-mention-option" onMouseDown={(event) => event.preventDefault()}>
          <div className="av-agent-mention-title">
            <span title={item.label}>{item.label}</span>
            {byId.get(item.id)?.badge && <span className="av-agent-target-badge">{byId.get(item.id)?.badge}</span>}
          </div>
          {item.description && <small>{item.description}</small>}
        </ComposerPrimitive.TriggerPopoverItem>)
        : <p className="av-agent-mention-empty" role="status">{emptyLabel ?? "No matching skills"}</p>}
      </>}
    </ComposerPrimitive.TriggerPopoverItems>
  </ComposerPrimitive.TriggerPopover>;
}

export function ComposerCommandMenu({ items, onSelect, label, emptyLabel }: AgentComposerCommands) {
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const adapter = useMemo<TriggerAdapter>(() => ({
    categories: () => [],
    categoryItems: () => [],
    search(query) {
      const words = query.trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);
      return items
        .filter(({ id, name, description, badge, keywords }) => {
          const haystack = [id, name, description, badge, ...(keywords ?? [])].join(" ").toLocaleLowerCase();
          return words.every((word) => haystack.includes(word));
        })
        .slice(0, 12)
        .map(({ id, name, description }) => ({
          id,
          type: "command",
          label: name.startsWith("/") ? name : `/${name}`,
          description,
        }));
    },
  }), [items]);

  return <ComposerPrimitive.TriggerPopover char="/" matcher={matchCommand} adapter={adapter}
    aria-label={label ?? "Run a command"} className="av-agent-mention-menu">
    <ComposerPrimitive.TriggerPopover.Action removeOnExecute onExecute={(item) => {
      const command = byId.get(item.id);
      if (command) onSelect(command);
    }} />
    <ComposerPrimitive.TriggerPopoverItems>
      {(matches) => <>
        <div className="av-agent-mention-heading" aria-hidden="true">{label ?? "Run a command"}</div>
        {matches.length ? matches.map((item) => <ComposerPrimitive.TriggerPopoverItem item={item} key={item.id}
          className="av-agent-mention-option" onMouseDown={(event) => event.preventDefault()}>
          <div className="av-agent-mention-title">
            <span title={item.label}>{item.label}</span>
            {byId.get(item.id)?.badge && <span className="av-agent-target-badge">{byId.get(item.id)?.badge}</span>}
          </div>
          {item.description && <small>{item.description}</small>}
        </ComposerPrimitive.TriggerPopoverItem>)
        : <p className="av-agent-mention-empty" role="status">{emptyLabel ?? "No matching commands"}</p>}
      </>}
    </ComposerPrimitive.TriggerPopoverItems>
  </ComposerPrimitive.TriggerPopover>;
}
