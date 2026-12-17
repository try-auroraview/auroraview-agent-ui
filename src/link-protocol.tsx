"use client";

import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { useOverlayOcclusion } from "./overlay-context.js";

/* -------------------------------------------------------------------------- */
/* Extensible Action-Link Protocol Registry & Security Policy                 */
/* -------------------------------------------------------------------------- */

const BLOCKED_SCHEMES = new Set(["javascript", "vbscript", "data"]);

export type AgentLinkSafetyTier = "safe" | "confirm" | "blocked";

export type AgentLinkIconKind =
  | "file"
  | "folder"
  | "terminal"
  | "dcc"
  | "app"
  | "issue"
  | "pr"
  | "thread"
  | "skill"
  | "web"
  | "teach"
  | "element"
  | "custom";

export interface ParsedRawUri {
  scheme: string;
  body: string;
  pathPart: string;
  queryString: string;
  hash: string;
  params: Record<string, string>;
}

export interface ParsedAgentActionLink {
  rawUri: string;
  scheme: string;
  label: string;
  iconKind: AgentLinkIconKind;
  safetyTier: AgentLinkSafetyTier;
  target: string;
  params: Readonly<Record<string, string>>;
  /* File-specific metadata */
  filePath?: string;
  basename?: string;
  line?: number;
  endLine?: number;
  column?: number;
  isFolder?: boolean;
  /* Command execution metadata (`cmd://`, `exec://`) */
  command?: string;
  binary?: string;
  args?: readonly string[];
  cwd?: string;
  riskNote?: string;
  /* DCC deep-link metadata (`dcc://`) */
  dccApp?: string;
  dccAction?: string;
  dccTarget?: string;
  /* Internal app navigation (`app://`, `route://`) */
  route?: string;
}

export interface AgentLinkContextAction {
  id: string;
  label: string;
  icon?: ReactNode;
  group?: "primary" | "secondary" | "danger";
  shortcut?: string;
  disabled?: boolean;
  onSelect: (link: ParsedAgentActionLink) => void | Promise<void>;
}

export interface AgentLinkHostCapabilities {
  onOpenFile?: (filePath: string, link: ParsedAgentActionLink) => void | Promise<void>;
  onRevealFile?: (filePath: string, link: ParsedAgentActionLink) => void | Promise<void>;
  onOpenFileExternal?: (filePath: string, link: ParsedAgentActionLink) => void | Promise<void>;
  onSaveFileAs?: (filePath: string, link: ParsedAgentActionLink) => void | Promise<void>;
  onCopyPath?: (filePath: string, link: ParsedAgentActionLink) => void | Promise<void>;
  onCopyFileContent?: (filePath: string, link: ParsedAgentActionLink) => void | Promise<void>;
  onExecuteCommand?: (link: ParsedAgentActionLink) => void | Promise<void>;
  onSendCommandToAgent?: (link: ParsedAgentActionLink) => void | Promise<void>;
  onCopyCommand?: (command: string, link: ParsedAgentActionLink) => void | Promise<void>;
  onOpenWebInApp?: (url: string, label: string, link: ParsedAgentActionLink) => void | Promise<void>;
  onOpenWebExternal?: (url: string, link: ParsedAgentActionLink) => void | Promise<void>;
  onDccAction?: (link: ParsedAgentActionLink) => void | Promise<void>;
  onNavigateApp?: (route: string, params: Readonly<Record<string, string>>, link: ParsedAgentActionLink) => void | Promise<void>;
  onOpenIssue?: (issueKey: string, link: ParsedAgentActionLink) => void | Promise<void>;
  onOpenThread?: (threadId: string, link: ParsedAgentActionLink) => void | Promise<void>;
  onStartTeaching?: (flowId: string, params: Readonly<Record<string, string>>, link: ParsedAgentActionLink) => void | Promise<void>;
  onQuoteToChat?: (link: ParsedAgentActionLink) => void | Promise<void>;
  onCopyUri?: (uri: string, link: ParsedAgentActionLink) => void | Promise<void>;
}

export interface AgentLinkSchemeDefinition {
  scheme: string;
  defaultSafetyTier: AgentLinkSafetyTier;
  iconKind: AgentLinkIconKind;
  parse?: (rawUri: string, label: string, raw: ParsedRawUri) => Partial<ParsedAgentActionLink>;
  buildActions?: (
    link: ParsedAgentActionLink,
    host: AgentLinkHostCapabilities,
  ) => AgentLinkContextAction[];
  /** Custom left-click handler; returning `true` indicates the click was handled. */
  onActivate?: (link: ParsedAgentActionLink, host: AgentLinkHostCapabilities) => boolean | void;
}

export interface AgentLinkProtocolRegistry {
  register: (def: AgentLinkSchemeDefinition) => void;
  unregister: (scheme: string) => void;
  get: (scheme: string) => AgentLinkSchemeDefinition | undefined;
  listSchemes: () => string[];
  parse: (rawUri: string, fallbackLabel?: string) => ParsedAgentActionLink | null;
  getContextActions: (
    link: ParsedAgentActionLink,
    host: AgentLinkHostCapabilities,
  ) => AgentLinkContextAction[];
}

function safeDecode(input: string): string {
  try {
    return decodeURIComponent(input);
  } catch {
    return input;
  }
}

function splitRawUri(rawUri: string): ParsedRawUri | null {
  const trimmed = rawUri.trim();
  const match = trimmed.match(/^([a-z][a-z0-9+.-]*):(.*)$/i);
  if (!match) return null;
  const scheme = match[1]!.toLowerCase();
  let rest = match[2] || "";
  if (rest.startsWith("//")) rest = rest.slice(2);

  let hash = "";
  const hashIdx = rest.indexOf("#");
  if (hashIdx >= 0) {
    hash = rest.slice(hashIdx + 1);
    rest = rest.slice(0, hashIdx);
  }

  let queryString = "";
  const qIdx = rest.indexOf("?");
  if (qIdx >= 0) {
    queryString = rest.slice(qIdx + 1);
    rest = rest.slice(0, qIdx);
  }

  const params: Record<string, string> = {};
  if (queryString) {
    const sp = new URLSearchParams(queryString);
    sp.forEach((v, k) => {
      params[k] = v;
    });
  }

  return { scheme, body: rest, pathPart: rest, queryString, hash, params };
}

function parseFilePathParts(rawPath: string, hash: string): {
  filePath: string;
  basename: string;
  line?: number;
  endLine?: number;
  column?: number;
  isFolder: boolean;
} {
  let body = safeDecode(rawPath).replace(/^localhost\//i, "/");
  if (/^\/+[a-zA-Z]:[/\\]/.test(body)) {
    body = body.replace(/^\/+/, "");
  }
  let line: number | undefined;
  let endLine: number | undefined;
  let column: number | undefined;

  if (hash) {
    const hMatch = hash.match(/^L?(\d+)(?:C(\d+))?(?:-L?(\d+))?$/i);
    if (hMatch) {
      line = Number.parseInt(hMatch[1]!, 10);
      if (hMatch[2]) column = Number.parseInt(hMatch[2]!, 10);
      if (hMatch[3]) endLine = Number.parseInt(hMatch[3]!, 10);
    }
  }

  const colonAnchor = body.match(/^([a-zA-Z]:[/\\].+?|[^:]+):(\d+)(?::(\d+)|-(\d+))?$/);
  if (colonAnchor && colonAnchor[1]!.length >= 2) {
    body = colonAnchor[1]!;
    line = Number.parseInt(colonAnchor[2]!, 10);
    if (colonAnchor[3]) column = Number.parseInt(colonAnchor[3]!, 10);
    if (colonAnchor[4]) endLine = Number.parseInt(colonAnchor[4]!, 10);
  }

  const filePath = body.replace(/\\/g, "/").trim();
  const trimmed = filePath.replace(/\/+$/, "");
  const basename = trimmed.split("/").pop() || filePath;
  const isFolder = filePath.endsWith("/") || (!basename.includes(".") && !line);
  return { filePath, basename, line, endLine, column, isFolder };
}

function buildBuiltinSchemes(): AgentLinkSchemeDefinition[] {
  const fileBuildActions = (
    link: ParsedAgentActionLink,
    host: AgentLinkHostCapabilities,
  ): AgentLinkContextAction[] => {
    const fp = link.filePath || link.target;
    const actions: AgentLinkContextAction[] = [];
    if (host.onOpenFile) {
      actions.push({
        id: "open-file",
        label: "Open file",
        group: "primary",
        onSelect: () => host.onOpenFile!(fp, link),
      });
    }
    if (host.onRevealFile) {
      actions.push({
        id: "reveal-file",
        label: "Reveal in File Explorer",
        group: "primary",
        onSelect: () => host.onRevealFile!(fp, link),
      });
    }
    if (host.onOpenFileExternal) {
      actions.push({
        id: "open-with",
        label: "Open with default app",
        group: "primary",
        onSelect: () => host.onOpenFileExternal!(fp, link),
      });
    }
    if (host.onSaveFileAs) {
      actions.push({
        id: "save-as",
        label: "Save as…",
        group: "secondary",
        onSelect: () => host.onSaveFileAs!(fp, link),
      });
    }
    if (host.onCopyPath) {
      actions.push({
        id: "copy-path",
        label: "Copy path",
        group: "secondary",
        onSelect: () => host.onCopyPath!(fp, link),
      });
    }
    if (host.onCopyFileContent) {
      actions.push({
        id: "copy-content",
        label: "Copy file contents",
        group: "secondary",
        onSelect: () => host.onCopyFileContent!(fp, link),
      });
    }
    if (host.onQuoteToChat) {
      actions.push({
        id: "quote-file",
        label: "Quote in chat",
        group: "secondary",
        onSelect: () => host.onQuoteToChat!(link),
      });
    }
    return actions;
  };

  const cmdDef = (scheme: string): AgentLinkSchemeDefinition => ({
    scheme,
    defaultSafetyTier: "confirm",
    iconKind: "terminal",
    parse(_rawUri, label, raw) {
      const bin = raw.params.bin?.trim() || "";
      const rawArgs = raw.params.args?.trim() || "";
      const args = rawArgs ? rawArgs.split(/\s+/).filter(Boolean) : [];
      const explicitCmd = raw.params.cmd?.trim() || raw.params.command?.trim() || "";
      const pathCmd =
        !explicitCmd && !bin && raw.pathPart && raw.pathPart !== "run" && raw.pathPart !== "shell"
          ? safeDecode(raw.pathPart)
          : "";
      const command =
        explicitCmd ||
        (bin ? [bin, ...args].join(" ") : "") ||
        pathCmd;
      const cwd = raw.params.cwd?.trim() || undefined;
      const riskNote = raw.params.risk?.trim() || undefined;
      const title = raw.params.title?.trim() || label || command || `${scheme}://`;
      return {
        label: title,
        target: command,
        command,
        binary: bin || command.split(/\s+/)[0] || undefined,
        args,
        cwd,
        riskNote,
        // Never allow untrusted URI query params to downgrade command confirmation safety.
        safetyTier: "confirm",
      };
    },
    buildActions(link, host) {
      const actions: AgentLinkContextAction[] = [];
      if (host.onExecuteCommand) {
        actions.push({
          id: "run-command",
          label: "Preview & run command",
          group: "primary",
          onSelect: () => host.onExecuteCommand!(link),
        });
      }
      if (host.onSendCommandToAgent) {
        actions.push({
          id: "ask-agent-run",
          label: "Ask Agent to run",
          group: "primary",
          onSelect: () => host.onSendCommandToAgent!(link),
        });
      }
      if (host.onCopyCommand && link.command) {
        actions.push({
          id: "copy-command",
          label: "Copy command",
          group: "secondary",
          onSelect: () => host.onCopyCommand!(link.command!, link),
        });
      }
      if (host.onCopyUri) {
        actions.push({
          id: "copy-uri",
          label: "Copy action URI",
          group: "secondary",
          onSelect: () => host.onCopyUri!(link.rawUri, link),
        });
      }
      return actions;
    },
  });

  return [
    {
      scheme: "file",
      defaultSafetyTier: "safe",
      iconKind: "file",
      parse(_rawUri, label, raw) {
        const parsed = parseFilePathParts(raw.pathPart, raw.hash);
        return {
          ...parsed,
          iconKind: parsed.isFolder ? "folder" : "file",
          target: parsed.filePath,
          label: label || parsed.basename,
        };
      },
      buildActions: fileBuildActions,
    },
    {
      scheme: "vscode",
      defaultSafetyTier: "safe",
      iconKind: "file",
      parse(_rawUri, label, raw) {
        const cleaned = raw.pathPart.replace(/^file\//i, "");
        const parsed = parseFilePathParts(cleaned, raw.hash);
        return {
          ...parsed,
          iconKind: parsed.isFolder ? "folder" : "file",
          target: parsed.filePath,
          label: label || parsed.basename,
        };
      },
      buildActions: fileBuildActions,
    },
    {
      scheme: "cursor",
      defaultSafetyTier: "safe",
      iconKind: "file",
      parse(_rawUri, label, raw) {
        const cleaned = raw.pathPart.replace(/^file\//i, "");
        const parsed = parseFilePathParts(cleaned, raw.hash);
        return {
          ...parsed,
          iconKind: parsed.isFolder ? "folder" : "file",
          target: parsed.filePath,
          label: label || parsed.basename,
        };
      },
      buildActions: fileBuildActions,
    },
    cmdDef("cmd"),
    cmdDef("exec"),
    {
      scheme: "dcc",
      defaultSafetyTier: "safe",
      iconKind: "dcc",
      parse(_rawUri, label, raw) {
        const segs = raw.pathPart.split("/").filter(Boolean);
        const dccApp = (segs[0] || "dcc").toLowerCase();
        const dccAction = (segs[1] || "select").toLowerCase();
        const dccTarget = safeDecode(segs.slice(2).join("/") || segs[1] || "");
        const mutating = dccAction === "exec" || dccAction === "script" || dccAction === "run";
        return {
          dccApp,
          dccAction,
          dccTarget,
          target: dccTarget || dccApp,
          label: label || dccTarget || `${dccApp}:${dccAction}`,
          safetyTier: mutating ? "confirm" : "safe",
        };
      },
      buildActions(link, host) {
        const actions: AgentLinkContextAction[] = [];
        if (host.onDccAction) {
          actions.push({
            id: "dcc-activate",
            label: `Focus in ${(link.dccApp || "DCC").toUpperCase()}`,
            group: "primary",
            onSelect: () => host.onDccAction!(link),
          });
        }
        if (host.onQuoteToChat) {
          actions.push({
            id: "quote-dcc",
            label: "Quote in chat",
            group: "secondary",
            onSelect: () => host.onQuoteToChat!(link),
          });
        }
        if (host.onCopyUri) {
          actions.push({
            id: "copy-dcc-uri",
            label: "Copy dcc:// link",
            group: "secondary",
            onSelect: () => host.onCopyUri!(link.rawUri, link),
          });
        }
        return actions;
      },
    },
    {
      scheme: "app",
      defaultSafetyTier: "safe",
      iconKind: "app",
      parse(_rawUri, label, raw) {
        const route = safeDecode(raw.pathPart).replace(/^\/+/, "");
        return { route, target: route, label: label || route || "App" };
      },
      buildActions(link, host) {
        const actions: AgentLinkContextAction[] = [];
        if (host.onNavigateApp && link.route) {
          actions.push({
            id: "nav-app",
            label: "Open view",
            group: "primary",
            onSelect: () => host.onNavigateApp!(link.route!, link.params, link),
          });
        }
        if (host.onCopyUri) {
          actions.push({
            id: "copy-app-uri",
            label: "Copy route link",
            group: "secondary",
            onSelect: () => host.onCopyUri!(link.rawUri, link),
          });
        }
        return actions;
      },
    },
    {
      scheme: "teach",
      defaultSafetyTier: "safe",
      iconKind: "teach",
      parse(_rawUri, label, raw) {
        const flowId = safeDecode(raw.pathPart).replace(/^\/+/, "");
        return {
          target: flowId,
          label: label || raw.params.title || flowId || "Teaching guide",
        };
      },
      buildActions(link, host) {
        const actions: AgentLinkContextAction[] = [];
        if (host.onStartTeaching) {
          actions.push({
            id: "start-teaching",
            label: "Start guided walkthrough",
            group: "primary",
            onSelect: () => host.onStartTeaching!(link.target, link.params, link),
          });
        }
        if (host.onQuoteToChat) {
          actions.push({
            id: "quote-teaching",
            label: "Quote in chat",
            group: "secondary",
            onSelect: () => host.onQuoteToChat!(link),
          });
        }
        if (host.onCopyUri) {
          actions.push({
            id: "copy-teaching-uri",
            label: "Copy teach:// link",
            group: "secondary",
            onSelect: () => host.onCopyUri!(link.rawUri, link),
          });
        }
        return actions;
      },
    },
    {
      scheme: "issue",
      defaultSafetyTier: "safe",
      iconKind: "issue",
      parse(_rawUri, label, raw) {
        const key = safeDecode(raw.pathPart).replace(/^\/+/, "");
        return { target: key, label: label || key };
      },
      buildActions(link, host) {
        const actions: AgentLinkContextAction[] = [];
        if (host.onOpenIssue) {
          actions.push({
            id: "open-issue",
            label: `Open ${link.target}`,
            group: "primary",
            onSelect: () => host.onOpenIssue!(link.target, link),
          });
        }
        if (host.onCopyUri) {
          actions.push({
            id: "copy-issue",
            label: "Copy issue key",
            group: "secondary",
            onSelect: () => host.onCopyUri!(link.target, link),
          });
        }
        return actions;
      },
    },
    {
      scheme: "pr",
      defaultSafetyTier: "safe",
      iconKind: "pr",
      parse(_rawUri, label, raw) {
        const target = safeDecode(raw.pathPart).replace(/^\/+/, "");
        return { target, label: label || `PR ${target}` };
      },
      buildActions(link, host) {
        const actions: AgentLinkContextAction[] = [];
        if (host.onOpenIssue) {
          actions.push({
            id: "open-pr",
            label: "Inspect PR",
            group: "primary",
            onSelect: () => host.onOpenIssue!(link.target, link),
          });
        }
        if (host.onCopyUri) {
          actions.push({
            id: "copy-pr",
            label: "Copy PR link",
            group: "secondary",
            onSelect: () => host.onCopyUri!(link.rawUri, link),
          });
        }
        return actions;
      },
    },
    {
      scheme: "thread",
      defaultSafetyTier: "safe",
      iconKind: "thread",
      parse(_rawUri, label, raw) {
        const id = safeDecode(raw.pathPart).replace(/^\/+/, "");
        return { target: id, label: label || raw.params.label || id };
      },
      buildActions(link, host) {
        const actions: AgentLinkContextAction[] = [];
        if (host.onOpenThread) {
          actions.push({
            id: "open-thread",
            label: "Jump to thread",
            group: "primary",
            onSelect: () => host.onOpenThread!(link.target, link),
          });
        }
        if (host.onCopyUri) {
          actions.push({
            id: "copy-thread",
            label: "Copy thread URI",
            group: "secondary",
            onSelect: () => host.onCopyUri!(link.rawUri, link),
          });
        }
        return actions;
      },
    },
    {
      scheme: "https",
      defaultSafetyTier: "safe",
      iconKind: "web",
      parse(rawUri, label) {
        return { target: rawUri, label: label || rawUri };
      },
      buildActions(link, host) {
        const actions: AgentLinkContextAction[] = [];
        if (host.onOpenWebInApp) {
          actions.push({
            id: "open-browser-pane",
            label: "Open in built-in browser",
            group: "primary",
            onSelect: () => host.onOpenWebInApp!(link.rawUri, link.label, link),
          });
        }
        if (host.onOpenWebExternal) {
          actions.push({
            id: "open-browser-external",
            label: "Open in system browser",
            group: "primary",
            onSelect: () => host.onOpenWebExternal!(link.rawUri, link),
          });
        }
        if (host.onQuoteToChat) {
          actions.push({
            id: "quote-web",
            label: "Quote in chat",
            group: "secondary",
            onSelect: () => host.onQuoteToChat!(link),
          });
        }
        if (host.onCopyUri) {
          actions.push({
            id: "copy-web-url",
            label: "Copy URL",
            group: "secondary",
            onSelect: () => host.onCopyUri!(link.rawUri, link),
          });
        }
        return actions;
      },
    },
    {
      scheme: "http",
      defaultSafetyTier: "safe",
      iconKind: "web",
      parse(rawUri, label) {
        return { target: rawUri, label: label || rawUri };
      },
      buildActions(link, host) {
        const actions: AgentLinkContextAction[] = [];
        if (host.onOpenWebInApp) {
          actions.push({
            id: "open-browser-pane",
            label: "Open in built-in browser",
            group: "primary",
            onSelect: () => host.onOpenWebInApp!(link.rawUri, link.label, link),
          });
        }
        if (host.onOpenWebExternal) {
          actions.push({
            id: "open-browser-external",
            label: "Open in system browser",
            group: "primary",
            onSelect: () => host.onOpenWebExternal!(link.rawUri, link),
          });
        }
        if (host.onCopyUri) {
          actions.push({
            id: "copy-web-url",
            label: "Copy URL",
            group: "secondary",
            onSelect: () => host.onCopyUri!(link.rawUri, link),
          });
        }
        return actions;
      },
    },
  ];
}

/**
 * Create an extensible hyperlink protocol registry.
 * Hosts and plugins can call `.register(...)` to support any custom URI scheme
 * (e.g., `studio://`, `shotgrid://`, `rez://`, `jira://`) with typed icons,
 * safety tiers, and context-menu actions.
 */
export function createAgentLinkRegistry(
  customSchemes: readonly AgentLinkSchemeDefinition[] = [],
): AgentLinkProtocolRegistry {
  const map = new Map<string, AgentLinkSchemeDefinition>();
  for (const def of buildBuiltinSchemes()) {
    map.set(def.scheme, def);
  }

  const register = (def: AgentLinkSchemeDefinition) => {
    const scheme = def.scheme.trim().toLowerCase();
    if (!scheme || !/^[a-z][a-z0-9+.-]*$/.test(scheme)) {
      throw new Error(`Invalid link protocol scheme: ${def.scheme}`);
    }
    if (BLOCKED_SCHEMES.has(scheme)) {
      throw new Error(`Refusing to register blocked executable scheme: ${scheme}`);
    }
    map.set(scheme, { ...def, scheme });
  };

  for (const custom of customSchemes) {
    register(custom);
  }

  return {
    register,
    unregister(scheme: string) {
      map.delete(scheme.trim().toLowerCase());
    },
    get(scheme: string) {
      return map.get(scheme.trim().toLowerCase());
    },
    listSchemes() {
      return [...map.keys()].sort();
    },
    parse(rawUri: string, fallbackLabel = ""): ParsedAgentActionLink | null {
      const trimmed = (rawUri || "").trim();
      if (!trimmed) return null;

      // Windows absolute path (`C:\...` or `C:/...`) -> normalize into `file` link.
      if (/^[a-zA-Z]:[/\\]/.test(trimmed)) {
        const parsed = parseFilePathParts(trimmed, "");
        return {
          rawUri: trimmed,
          scheme: "file",
          label: fallbackLabel || parsed.basename,
          iconKind: parsed.isFolder ? "folder" : "file",
          safetyTier: "safe",
          target: parsed.filePath,
          params: {},
          ...parsed,
        };
      }

      const raw = splitRawUri(trimmed);
      if (!raw) return null;
      if (BLOCKED_SCHEMES.has(raw.scheme)) {
        return {
          rawUri: trimmed,
          scheme: raw.scheme,
          label: fallbackLabel || trimmed,
          iconKind: "custom",
          safetyTier: "blocked",
          target: "",
          params: {},
        };
      }

      const def = map.get(raw.scheme);
      if (!def) return null;
      const base: ParsedAgentActionLink = {
        rawUri: trimmed,
        scheme: def.scheme,
        label: fallbackLabel || raw.pathPart || trimmed,
        iconKind: def.iconKind,
        safetyTier: def.defaultSafetyTier,
        target: safeDecode(raw.pathPart),
        params: raw.params,
      };
      const extra = def.parse ? def.parse(trimmed, fallbackLabel, raw) : {};
      return { ...base, ...extra };
    },
    getContextActions(link: ParsedAgentActionLink, host: AgentLinkHostCapabilities) {
      if (link.safetyTier === "blocked") return [];
      const def = map.get(link.scheme);
      if (def?.buildActions) {
        return def.buildActions(link, host);
      }
      const fallback: AgentLinkContextAction[] = [];
      if (host.onCopyUri) {
        fallback.push({
          id: "copy-uri",
          label: "Copy link",
          group: "secondary",
          onSelect: () => host.onCopyUri!(link.rawUri, link),
        });
      }
      return fallback;
    },
  };
}

export const DEFAULT_AGENT_LINK_REGISTRY = createAgentLinkRegistry();

/** Build a canonical `cmd://run?...` URI for safe preview-and-confirm CLI actions in Markdown. */
export function buildCommandLinkUri(opts: {
  command?: string;
  bin?: string;
  args?: readonly string[];
  cwd?: string;
  title?: string;
  riskNote?: string;
}): string {
  const params = new URLSearchParams();
  if (opts.command?.trim()) params.set("cmd", opts.command.trim());
  if (opts.bin?.trim()) params.set("bin", opts.bin.trim());
  if (opts.args && opts.args.length > 0) params.set("args", opts.args.join(" "));
  if (opts.cwd?.trim()) params.set("cwd", opts.cwd.trim());
  if (opts.title?.trim()) params.set("title", opts.title.trim());
  if (opts.riskNote?.trim()) params.set("risk", opts.riskNote.trim());
  return `cmd://run?${params.toString()}`;
}

/** Build a canonical `app://<route>?...` deep-link URI for in-app navigation. */
export function buildAppRouteUri(route: string, params?: Record<string, string>): string {
  const cleanRoute = route.replace(/^\/+/, "").trim();
  const qs = params ? new URLSearchParams(params).toString() : "";
  return qs ? `app://${cleanRoute}?${qs}` : `app://${cleanRoute}`;
}

/** Drop-in URL sanitizer permitting registered safe/confirm schemes while hard-blocking script schemes. */
export function safeAgentLinkUrlTransform(
  url: string,
  registry: AgentLinkProtocolRegistry = DEFAULT_AGENT_LINK_REGISTRY,
): string {
  const trimmed = (url || "").trim();
  if (!trimmed) return "";
  if (/^(?:javascript|vbscript):/i.test(trimmed)) return "";
  if (/^data:image\//i.test(trimmed)) return trimmed;
  if (/^data:/i.test(trimmed)) return "";
  if (/^[a-zA-Z]:[/\\]/.test(trimmed)) return trimmed;
  const schemeMatch = trimmed.match(/^([a-z][a-z0-9+.-]*):/i);
  if (schemeMatch) {
    const scheme = schemeMatch[1]!.toLowerCase();
    if (scheme === "mailto" || registry.get(scheme)) return trimmed;
    return "";
  }
  return trimmed;
}

/* -------------------------------------------------------------------------- */
/* Crisp Built-in Protocol Glyph                                              */
/* -------------------------------------------------------------------------- */

export function AgentLinkGlyph({ kind, size = 12 }: { kind: AgentLinkIconKind; size?: number }) {
  switch (kind) {
    case "folder":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 7V5a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
        </svg>
      );
    case "terminal":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="4 17 10 11 4 5" />
          <line x1="12" y1="19" x2="20" y2="19" />
        </svg>
      );
    case "dcc":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" />
          <path d="M3 7l9 5 9-5M12 12v10" />
        </svg>
      );
    case "issue":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
        </svg>
      );
    case "pr":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="18" cy="18" r="3" />
          <circle cx="6" cy="6" r="3" />
          <path d="M13 6h3a2 2 0 0 1 2 2v7M6 9v12" />
        </svg>
      );
    case "thread":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case "app":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "web":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </svg>
      );
    case "teach":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
          <path d="M6 12v5c3 3 9 3 12 0v-5" />
        </svg>
      );
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
          <path d="M14 2v6h6" />
        </svg>
      );
  }
}

/* -------------------------------------------------------------------------- */
/* 1. AgentActionLinkMenu (Native-Style Grouped Right-Click Menu)             */
/* -------------------------------------------------------------------------- */

export interface AgentActionLinkMenuProps {
  open: boolean;
  x: number;
  y: number;
  link: ParsedAgentActionLink | null;
  actions: readonly AgentLinkContextAction[];
  onClose: () => void;
}

export function AgentActionLinkMenu({
  open,
  x,
  y,
  link,
  actions,
  onClose,
}: AgentActionLinkMenuProps) {
  useOverlayOcclusion(open && Boolean(link) && actions.length > 0);

  const [highlight, setHighlight] = useState(0);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setHighlight(0);
  }, [open, link?.rawUri]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown" && actions.length > 0) {
        e.preventDefault();
        setHighlight((i) => (i + 1) % actions.length);
      } else if (e.key === "ArrowUp" && actions.length > 0) {
        e.preventDefault();
        setHighlight((i) => (i - 1 + actions.length) % actions.length);
      } else if (e.key === "Enter" && link && actions[highlight] && !actions[highlight]!.disabled) {
        e.preventDefault();
        void actions[highlight]!.onSelect(link);
        onClose();
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, actions, highlight, link, onClose]);

  if (!open || !link || actions.length === 0) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const left = Math.max(8, Math.min(x, vw - 236));
  const top = Math.max(8, Math.min(y, vh - Math.min(340, actions.length * 34 + 32)));

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={link.label}
      data-testid="agent-action-link-menu"
      className="av-agent-link-menu"
      style={{ left, top }}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {actions.map((act, idx) => {
        const prevGroup = idx > 0 ? actions[idx - 1]!.group ?? "primary" : null;
        const currGroup = act.group ?? "primary";
        const showDivider = prevGroup !== null && prevGroup !== currGroup;
        return (
          <Fragment key={act.id}>
            {showDivider && <div role="separator" className="av-agent-link-menu-sep" />}
            <button
              type="button"
              role="menuitem"
              data-action-id={act.id}
              data-tone={act.group === "danger" ? "danger" : undefined}
              data-highlighted={idx === highlight ? "true" : undefined}
              disabled={act.disabled}
              className="av-agent-link-menu-item"
              onMouseEnter={() => setHighlight(idx)}
              onClick={() => {
                void act.onSelect(link);
                onClose();
              }}
            >
              {act.icon && (
                <span className="av-agent-link-menu-icon" aria-hidden="true">
                  {act.icon}
                </span>
              )}
              <span className="av-agent-link-menu-label">{act.label}</span>
              {act.shortcut && <span className="av-agent-link-menu-kbd">{act.shortcut}</span>}
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentCommandConfirmDialog (Guarded Confirmation for `cmd://` Links)     */
/* -------------------------------------------------------------------------- */

export interface AgentCommandConfirmDialogLabels {
  title: string;
  subtitle: string;
  cwdLabel: string;
  copyCommand: string;
  copied: string;
  askAgent: string;
  cancel: string;
  confirmRun: string;
}

const DEFAULT_CMD_LABELS: AgentCommandConfirmDialogLabels = {
  title: "Confirm Command Execution",
  subtitle: "Review the exact command before running it on this workstation.",
  cwdLabel: "Working directory",
  copyCommand: "Copy",
  copied: "Copied",
  askAgent: "Ask Agent",
  cancel: "Cancel",
  confirmRun: "Run Command",
};

export interface AgentCommandConfirmDialogProps {
  link: ParsedAgentActionLink | null;
  onConfirm: (link: ParsedAgentActionLink) => void | Promise<void>;
  onAskAgent?: (link: ParsedAgentActionLink) => void | Promise<void>;
  onCopy?: (command: string) => void;
  onClose: () => void;
  labels?: Partial<AgentCommandConfirmDialogLabels>;
}

export function AgentCommandConfirmDialog({
  link,
  onConfirm,
  onAskAgent,
  onCopy,
  onClose,
  labels: overrides,
}: AgentCommandConfirmDialogProps) {
  useOverlayOcclusion(Boolean(link));
  const L = { ...DEFAULT_CMD_LABELS, ...overrides };
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [link?.rawUri]);

  useEffect(() => {
    if (!link) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [link, onClose]);

  if (!link) return null;
  const cmdText = link.command || link.target || link.rawUri;

  return (
    <div
      className="av-agent-cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={L.title}
      data-testid="agent-command-confirm-dialog"
      onClick={onClose}
    >
      <div className="av-agent-cmd-modal" onClick={(e) => e.stopPropagation()}>
        <header className="av-agent-cmd-head">
          <div className="av-agent-cmd-title-row">
            <span className="av-agent-cmd-badge-icon" aria-hidden="true">
              <AgentLinkGlyph kind={link.iconKind} size={15} />
            </span>
            <div>
              <h3>{link.label || L.title}</h3>
              <p>{L.subtitle}</p>
            </div>
          </div>
          <span className="av-agent-cmd-tier">{link.scheme}://</span>
        </header>

        <pre className="av-agent-cmd-code" data-testid="agent-command-preview">
          {cmdText}
        </pre>

        {(link.cwd || link.riskNote) && (
          <div className="av-agent-cmd-meta">
            {link.cwd && (
              <span>
                {L.cwdLabel}: <code>{link.cwd}</code>
              </span>
            )}
            {link.riskNote && <span className="av-agent-cmd-risk">{link.riskNote}</span>}
          </div>
        )}

        <footer className="av-agent-cmd-foot">
          <button
            type="button"
            className="av-agent-cmd-btn"
            onClick={() => {
              onCopy?.(cmdText);
              setCopied(true);
            }}
          >
            {copied ? L.copied : L.copyCommand}
          </button>

          <div className="av-agent-cmd-foot-right">
            <button type="button" className="av-agent-cmd-btn" data-ghost="true" onClick={onClose}>
              {L.cancel}
            </button>
            {onAskAgent && (
              <button
                type="button"
                className="av-agent-cmd-btn"
                data-testid="btn-cmd-ask-agent"
                onClick={() => {
                  void onAskAgent(link);
                  onClose();
                }}
              >
                {L.askAgent}
              </button>
            )}
            <button
              type="button"
              className="av-agent-cmd-btn"
              data-primary="true"
              data-testid="btn-cmd-confirm-run"
              onClick={() => {
                void onConfirm(link);
                onClose();
              }}
            >
              {L.confirmRun}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentActionLinkChip (Inline Protocol Pill + Left/Right Click Wiring)    */
/* -------------------------------------------------------------------------- */

export interface AgentActionLinkChipProps {
  uri: string;
  label?: string;
  registry?: AgentLinkProtocolRegistry;
  host?: AgentLinkHostCapabilities;
  /** Override to handle `confirm`-tier links externally; otherwise opens built-in confirm dialog. */
  onRequestConfirm?: (link: ParsedAgentActionLink) => void;
  /** Optional custom context-menu trigger if the host renders a single shared menu instance. */
  onOpenContextMenu?: (e: ReactMouseEvent, link: ParsedAgentActionLink, actions: AgentLinkContextAction[]) => void;
  className?: string;
}

export function AgentActionLinkChip({
  uri,
  label,
  registry = DEFAULT_AGENT_LINK_REGISTRY,
  host = {},
  onRequestConfirm,
  onOpenContextMenu,
  className,
}: AgentActionLinkChipProps) {
  const parsed = registry.parse(uri, label);
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [confirming, setConfirming] = useState<ParsedAgentActionLink | null>(null);

  if (!parsed || parsed.safetyTier === "blocked") {
    return <span className="av-agent-link-blocked">{label || uri}</span>;
  }

  const actions = registry.getContextActions(parsed, host);

  const handlePrimaryActivate = () => {
    if (parsed.safetyTier === "confirm") {
      if (onRequestConfirm) {
        onRequestConfirm(parsed);
      } else {
        setConfirming(parsed);
      }
      return;
    }

    const def = registry.get(parsed.scheme);
    if (def?.onActivate?.(parsed, host)) return;

    if (parsed.scheme === "file" || parsed.scheme === "vscode" || parsed.scheme === "cursor") {
      void host.onOpenFile?.(parsed.filePath || parsed.target, parsed);
    } else if (parsed.scheme === "dcc") {
      void host.onDccAction?.(parsed);
    } else if (parsed.scheme === "app" && parsed.route) {
      void host.onNavigateApp?.(parsed.route, parsed.params, parsed);
    } else if (parsed.scheme === "issue" || parsed.scheme === "pr") {
      void host.onOpenIssue?.(parsed.target, parsed);
    } else if (parsed.scheme === "thread") {
      void host.onOpenThread?.(parsed.target, parsed);
    } else if (parsed.scheme === "teach") {
      void host.onStartTeaching?.(parsed.target, parsed.params, parsed);
    } else if (parsed.scheme === "https" || parsed.scheme === "http") {
      if (host.onOpenWebInApp) void host.onOpenWebInApp(parsed.rawUri, parsed.label, parsed);
      else void host.onOpenWebExternal?.(parsed.rawUri, parsed);
    } else if (actions[0]) {
      void actions[0].onSelect(parsed);
    }
  };

  const handleContextMenu = (e: ReactMouseEvent) => {
    if (actions.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    if (onOpenContextMenu) {
      onOpenContextMenu(e, parsed, actions);
    } else {
      setMenuPos({ x: e.clientX, y: e.clientY });
    }
  };

  const lineBadge = parsed.line
    ? parsed.endLine
      ? `L${parsed.line}-${parsed.endLine}`
      : parsed.column
        ? `:${parsed.line}:${parsed.column}`
        : `:${parsed.line}`
    : null;

  return (
    <>
      <button
        type="button"
        data-testid={`agent-action-link-${parsed.scheme}`}
        data-scheme={parsed.scheme}
        data-safety={parsed.safetyTier}
        className={`av-agent-link-chip${className ? ` ${className}` : ""}`}
        title={parsed.command ? `${parsed.command} (confirm before run)` : parsed.target || parsed.rawUri}
        onClick={handlePrimaryActivate}
        onContextMenu={handleContextMenu}
      >
        <span className="av-agent-link-chip-icon" aria-hidden="true">
          <AgentLinkGlyph kind={parsed.iconKind} size={12} />
        </span>
        <span className="av-agent-link-chip-text">{parsed.label}</span>
        {lineBadge && <span className="av-agent-link-chip-meta">{lineBadge}</span>}
        {parsed.safetyTier === "confirm" && (
          <span className="av-agent-link-chip-meta" aria-hidden="true">
            ↵
          </span>
        )}
      </button>

      {menuPos && (
        <AgentActionLinkMenu
          open
          x={menuPos.x}
          y={menuPos.y}
          link={parsed}
          actions={actions}
          onClose={() => setMenuPos(null)}
        />
      )}

      {confirming && (
        <AgentCommandConfirmDialog
          link={confirming}
          onConfirm={(lnk) => host.onExecuteCommand?.(lnk)}
          onAskAgent={host.onSendCommandToAgent}
          onCopy={(cmd) => host.onCopyCommand?.(cmd, confirming)}
          onClose={() => setConfirming(null)}
        />
      )}
    </>
  );
}
