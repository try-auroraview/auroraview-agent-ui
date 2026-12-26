"use client";

import { memo, useState } from "react";
import { AgentToolIcon } from "./icons.js";

export interface AgentBrowserPickerToggleProps {
  active: boolean;
  onToggle: () => void;
  disabled?: boolean;
  shortcut?: string;
  label?: string;
  className?: string;
}

/** Element annotation / Ask-on-Element toggle for `AgentBrowserToolbar.toolbarStart`. */
export const AgentBrowserPickerToggle = memo(function AgentBrowserPickerToggle({
  active, onToggle, disabled = false, shortcut = "Ctrl+Shift+.", label = "Annotate element", className,
}: AgentBrowserPickerToggleProps) {
  return <button
    type="button"
    className={["av-agent-bext-btn", className].filter(Boolean).join(" ")}
    data-active={active ? "true" : "false"}
    aria-pressed={active}
    disabled={disabled}
    title={`${label} (${shortcut})`}
    aria-label={label}
    onClick={onToggle}>
    <AgentToolIcon name="element-picker" size={14} decorative />
    <span className="av-agent-bext-label">{active ? "Picking…" : label}</span>
  </button>;
});

export interface AgentBrowserAuthStatus {
  signedIn: boolean;
  profilePath: string;
  accountHint?: string;
  cdpPort?: number;
  cdpConnected?: boolean;
}

export interface AgentBrowserAuthPopoverProps {
  status: AgentBrowserAuthStatus;
  onLaunchSharedBrowser?: () => void;
  onClearSession?: () => void;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

/** Persistent profile & shared CDP auth status popover for `AgentBrowserToolbar.toolbarEnd`. */
export function AgentBrowserAuthPopover({
  status, onLaunchSharedBrowser, onClearSession, onOpenChange, className,
}: AgentBrowserAuthPopoverProps) {
  const [open, setOpen] = useState(false);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    onOpenChange?.(next);
  };

  return <div className={["av-agent-bext-anchor", className].filter(Boolean).join(" ")}>
    <button type="button" className="av-agent-bext-btn" data-active={open ? "true" : "false"}
      aria-expanded={open} aria-haspopup="dialog" onClick={toggle} title="Browser auth profile">
      <AgentToolIcon name="profile-lock" size={13} decorative />
      <span className="av-agent-bext-dot" data-ok={status.signedIn ? "true" : "false"} aria-hidden="true" />
    </button>
    {open && (
      <div className="av-agent-bext-popover" role="dialog" aria-label="Browser auth profile">
        <header className="av-agent-bext-pop-head">
          <strong>Browser session profile</strong>
          <span className="av-agent-bext-pill" data-ok={status.signedIn ? "true" : "false"}>
            {status.signedIn ? "Signed in" : "Guest"}
          </span>
        </header>
        <p className="av-agent-bext-meta">{status.profilePath}</p>
        {status.accountHint && <p className="av-agent-bext-note">{status.accountHint}</p>}
        {status.cdpPort !== undefined && (
          <p className="av-agent-bext-note">
            Shared CDP :{status.cdpPort} · {status.cdpConnected ? "Attached" : "Standby"}
          </p>
        )}
        <div className="av-agent-bext-pop-actions">
          {onLaunchSharedBrowser && (
            <button type="button" className="av-agent-bext-btn" data-primary="true" onClick={onLaunchSharedBrowser}>
              Open shared browser
            </button>
          )}
          {onClearSession && (
            <button type="button" className="av-agent-bext-btn" onClick={onClearSession}>
              Clear cookies
            </button>
          )}
        </div>
      </div>
    )}
  </div>;
}

export interface AgentBrowserDownloadItem {
  id: string;
  fileName: string;
  state: "downloading" | "completed" | "failed";
  progress?: number;
  bytesLabel?: string;
}

export interface AgentBrowserDownloadsPopoverProps {
  downloads: readonly AgentBrowserDownloadItem[];
  onOpenFile?: (id: string) => void;
  onRevealFile?: (id: string) => void;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

/** Controlled downloads badge & popover for `AgentBrowserToolbar.toolbarEnd`. */
export function AgentBrowserDownloadsPopover({
  downloads, onOpenFile, onRevealFile, onOpenChange, className,
}: AgentBrowserDownloadsPopoverProps) {
  const [open, setOpen] = useState(false);
  const activeCount = downloads.filter((d) => d.state === "downloading").length;
  const toggle = () => {
    const next = !open;
    setOpen(next);
    onOpenChange?.(next);
  };

  return <div className={["av-agent-bext-anchor", className].filter(Boolean).join(" ")}>
    <button type="button" className="av-agent-bext-btn" data-active={open || activeCount > 0 ? "true" : "false"}
      aria-expanded={open} aria-haspopup="dialog" onClick={toggle} title="Downloads">
      <AgentToolIcon name="downloads" size={13} decorative />
      {downloads.length > 0 && <span className="av-agent-bext-count">{downloads.length}</span>}
    </button>
    {open && (
      <div className="av-agent-bext-popover" role="dialog" aria-label="Browser downloads">
        <header className="av-agent-bext-pop-head">
          <strong>Downloads</strong>
          <span className="av-agent-bext-note">{downloads.length} files</span>
        </header>
        {downloads.length === 0 ? (
          <p className="av-agent-bext-note">No downloads in this session.</p>
        ) : (
          <ul className="av-agent-bext-list">
            {downloads.map((item) => (
              <li key={item.id} className="av-agent-bext-dl-row">
                <div className="av-agent-bext-dl-info">
                  <strong>{item.fileName}</strong>
                  <span>{item.state === "downloading" ? `${item.progress ?? 0}%` : item.bytesLabel ?? item.state}</span>
                </div>
                {item.state === "completed" && (
                  <div className="av-agent-bext-dl-actions">
                    {onOpenFile && <button type="button" className="av-agent-bext-mini" onClick={() => onOpenFile(item.id)}>Open</button>}
                    {onRevealFile && <button type="button" className="av-agent-bext-mini" onClick={() => onRevealFile(item.id)}>Reveal</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    )}
  </div>;
}

export interface AgentBrowserViewportToggleProps {
  attached: boolean;
  onToggle: () => void;
  label?: string;
  className?: string;
}

/** Quick split button pairing the built-in browser with a remote/local DCC live viewport. */
export const AgentBrowserViewportToggle = memo(function AgentBrowserViewportToggle({
  attached, onToggle, label = "DCC Viewport", className,
}: AgentBrowserViewportToggleProps) {
  return <button type="button" className={["av-agent-bext-btn", className].filter(Boolean).join(" ")}
    data-active={attached ? "true" : "false"} aria-pressed={attached} onClick={onToggle} title={label}>
    <AgentToolIcon name="monitor-wall" size={13} decorative />
    <span className="av-agent-bext-label">{label}</span>
  </button>;
});
