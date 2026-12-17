"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useOverlayOcclusion } from "./overlay-context.js";

export interface AgentSlashCommandItem {
  id: string;
  /** Canonical command slug without leading slash (e.g. `"status"`, `"fast"`, `"persistent"`). */
  command: string;
  /** Localized display title rendered on the left of the row. */
  title: string;
  /** Single-line concise description rendered beside the title. */
  description: string;
  /** Optional localized/shorthand aliases matched during filtering. */
  aliases?: readonly string[];
  /** Optional icon node rendered before the title. */
  icon?: ReactNode;
  /** Highlights the command row as currently active (e.g. Fast or Persistent enabled). */
  active?: boolean;
  /** Disables selection while remaining visible as context. */
  disabled?: boolean;
}

export interface AgentHighlightSegment {
  text: string;
  matched: boolean;
}

export interface AgentMatchedSlashCommand<T extends AgentSlashCommandItem = AgentSlashCommandItem> {
  item: T;
  score: number;
  titleSegments: AgentHighlightSegment[];
}

/**
 * Splits `text` into unmatched and case-insensitively matched substring segments
 * so slash palettes can highlight matches (e.g. `Persi[st]ent` when querying `/st`).
 */
export function splitSlashHighlightSegments(
  text: string,
  query: string,
): AgentHighlightSegment[] {
  const q = query.trim().toLowerCase();
  if (!q) return [{ text, matched: false }];
  const idx = text.toLowerCase().indexOf(q);
  if (idx < 0) return [{ text, matched: false }];
  const segments: AgentHighlightSegment[] = [];
  if (idx > 0) segments.push({ text: text.slice(0, idx), matched: false });
  segments.push({ text: text.slice(idx, idx + q.length), matched: true });
  if (idx + q.length < text.length) {
    segments.push({ text: text.slice(idx + q.length), matched: false });
  }
  return segments;
}

/**
 * Ranks and filters slash commands by slug prefix, localized title, substring, alias, or description.
 */
export function filterSlashCommands<T extends AgentSlashCommandItem>(
  query: string,
  commands: readonly T[],
): AgentMatchedSlashCommand<T>[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return commands.map((item, idx) => ({
      item,
      score: 100 - idx,
      titleSegments: [{ text: item.title, matched: false }],
    }));
  }

  const results: AgentMatchedSlashCommand<T>[] = [];
  for (let idx = 0; idx < commands.length; idx += 1) {
    const item = commands[idx]!;
    const cmd = item.command.toLowerCase();
    const title = item.title.toLowerCase();
    const desc = item.description.toLowerCase();
    const aliasHit = (item.aliases ?? []).some((a) => a.toLowerCase().includes(q));

    let score = 0;
    if (cmd === q) score = 120;
    else if (cmd.startsWith(q)) score = 100;
    else if (title.startsWith(q)) score = 95;
    else if (cmd.includes(q)) score = 85;
    else if (title.includes(q)) score = 80;
    else if (aliasHit) score = 70;
    else if (desc.includes(q)) score = 50;

    if (score > 0) {
      results.push({
        item,
        score: score - idx * 0.01,
        titleSegments: splitSlashHighlightSegments(item.title, q),
      });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}

/**
 * Resolves a bare slash command string (e.g. `"/status"`, `"/fast"`, `"/persistent"`)
 * against the host's command registry so pressing Enter executes locally instead of posting raw text.
 */
export function matchExactSlashCommand<T extends AgentSlashCommandItem>(
  rawText: string,
  commands: readonly T[],
): T | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith("/") || /\s/.test(trimmed)) return null;
  const slug = trimmed.slice(1).toLowerCase();
  if (!slug) return null;
  for (const item of commands) {
    if (item.disabled) continue;
    if (item.command.toLowerCase() === slug) return item;
    if ((item.aliases ?? []).some((a) => a.toLowerCase() === slug)) return item;
  }
  return null;
}

export interface AgentSlashCommandPaletteProps<
  T extends AgentSlashCommandItem = AgentSlashCommandItem,
> {
  open: boolean;
  query?: string;
  items: readonly AgentMatchedSlashCommand<T>[];
  selectedIndex?: number;
  onSelectedIndexChange?: (index: number) => void;
  onSelect: (item: T) => void;
  onClose?: () => void;
  ariaLabel?: string;
  emptyLabel?: string;
  className?: string;
}

/**
 * Floating Orca-style `/` slash command palette anchored right above a host composer.
 * Renders single-line rows with icon, substring-highlighted title, concise description,
 * active indicator dot, and registers WebView2/native airspace occlusion while open.
 */
export function AgentSlashCommandPalette<
  T extends AgentSlashCommandItem = AgentSlashCommandItem,
>({
  open,
  items,
  selectedIndex,
  onSelectedIndexChange,
  onSelect,
  onClose,
  ariaLabel = "Slash commands",
  emptyLabel,
  className,
}: AgentSlashCommandPaletteProps<T>) {
  const [internalIdx, setInternalIdx] = useState(0);
  const visible = open && (items.length > 0 || Boolean(emptyLabel));

  useOverlayOcclusion(visible);

  useEffect(() => {
    setInternalIdx(0);
  }, [items.length, open]);

  useEffect(() => {
    if (!visible || !onClose) return undefined;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible, onClose]);

  if (!visible) return null;

  const activeIdx =
    items.length > 0 ? ((selectedIndex ?? internalIdx) % items.length + items.length) % items.length : 0;

  const setActiveIdx = (next: number) => {
    setInternalIdx(next);
    onSelectedIndexChange?.(next);
  };

  return (
    <div
      role="listbox"
      aria-label={ariaLabel}
      data-slot="slash-palette"
      className={
        className ? `av-agent-slash-palette ${className}` : "av-agent-slash-palette"
      }
    >
      {items.length === 0 ? (
        <div role="status" className="av-agent-slash-empty">
          {emptyLabel}
        </div>
      ) : (
        items.map(({ item, titleSegments }, idx) => {
          const highlighted = idx === activeIdx;
          return (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={highlighted}
              disabled={item.disabled}
              data-highlighted={highlighted ? "true" : undefined}
              data-active={item.active ? "true" : undefined}
              data-slash-id={item.id}
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => {
                if (!item.disabled) onSelect(item);
              }}
              className="av-agent-slash-row"
            >
              <span className="av-agent-slash-row-main">
                {item.icon ? (
                  <span className="av-agent-slash-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                ) : null}
                <span className="av-agent-slash-title">
                  {titleSegments.map((seg, segIdx) => (
                    <span
                      key={segIdx}
                      className={seg.matched ? "av-agent-slash-match" : undefined}
                    >
                      {seg.text}
                    </span>
                  ))}
                </span>
                <span className="av-agent-slash-desc">{item.description}</span>
              </span>
              {item.active ? (
                <span className="av-agent-slash-active-dot" aria-hidden="true" />
              ) : null}
            </button>
          );
        })
      )}
    </div>
  );
}
