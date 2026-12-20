# AgentInstallPanel

`AgentInstallPanel` is the shared setup surface for multi-agent clients. It is
intended for DCC Buddy's first-start thread and for future clients such as
CueMesh. It stays host-agnostic and can be mounted inside a desktop window,
mobile layout, web page, or DCC dock.

## Import

```tsx
import {
  AgentInstallPanel,
  type AgentInstallAction,
  type AgentInstallTool,
} from "@auroraview/agent-ui/agent-install-panel";
import "@auroraview/agent-ui/agent-install-panel.css";
```

The root package export includes the same component and types. `styles.css`
also imports the panel stylesheet.

## Host-owned state

```tsx
const tools: AgentInstallTool[] = [
  {
    id: "codex",
    name: "Codex",
    status: "installed",
    runtime: {
      selectedSource: "native",
      options: [
        {
          source: "native",
          state: "detected",
          configuration: "preserved",
          authentication: "signed-in",
          commandAvailability: "available",
        },
        { source: "vx", state: "available" },
      ],
    },
    command: "codex",
    commandAvailability: "available",
    capabilities: { canRecheck: true, canCopyCommand: true, canSelectRuntime: true },
  },
  {
    id: "claude-code",
    name: "Claude Code",
    status: "missing-dependency",
    statusDetail: "Node.js and npm are required.",
    dependencies: [
      { id: "node", name: "Node.js", source: "vx", status: "missing" },
      { id: "npm", name: "npm", source: "vx", status: "missing" },
    ],
    installCommand: "vx install claude-code",
    commandAvailability: "new-terminal",
    environmentNotice: {
      kind: "path-not-configured",
      detail: "PATH is unchanged. Open a new terminal after the host installs the dependency.",
    },
    capabilities: {
      canInstall: true,
      canCopyCommand: true,
      canOpenOfficialDownload: true,
      canRecheck: true,
    },
  },
];

export function ToolSetup() {
  function onAction(action: AgentInstallAction) {
    // Route the intent through the trusted host store. Update `tools` with a
    // fresh snapshot after discovery, install, or command verification.
    console.info(action.type, action.toolId);
  }

  return <AgentInstallPanel tools={tools} onAction={onAction} />;
}
```

The panel emits only the action type and tool ID. `open-official-download`
does not expose a URL to the component. The host resolves and authorizes the
official destination. `copy-install-command` lets the host perform clipboard
access with the trusted command it supplied.

The native option should remain selected when the user's existing runtime,
configuration, login, and session binding are usable. An invalid or conflicting
native option stays visible with its state. The host can select VX after an
explicit user action or use VX when native discovery found no runtime. Existing
HOME, CODEX_HOME, CLAUDE_CONFIG_DIR, and equivalent data roots remain owned by
the native runtime. The panel has no action that copies, moves, redirects, or
rewrites them, and it has no action that writes PATH.

## Design source lock

The panel follows Artwork Studio `0.2.0-rc.1` from commit
`29a830a3b32e3745afbcadd706adbb9e85d6ba18` in the supplied Artwork checkout.

The implementation was checked against these source files. Their SHA-256
digests are recorded so a downstream consumer can verify the same design input.

| Source | SHA-256 |
| --- | --- |
| `README.md` | `8eccf122f4645cc92f6100d7028b0c6386e68a5e1eead85608a1ebe7831e2480` |
| `studio/system.json` | `61b17ee077983f508677704f4c7c2b9d21bb7b165eb5ef31b9f7512eafbc52d6` |
| `studio/ui/README.md` | `af7547950ba44119ef2a4a95c30fc68d6cd6df18fae7edb6c9f5711c252827cf` |
| `studio/ui/tokens.css` | `e7608365c29d3410247bbb59c4cf671ce18bda3542c6b9a8ecee434884bc0649` |
| `studio/brand/README.md` | `8a04db19a3d92adbe4cfe5d6483110d2ba9fab3a2e081490bf52005d25ca5081` |

The component uses the semantic light/dark theme values, 4 px layout grid,
44 px interaction targets, 2 px focus ring, reduced-motion token, and the
single-column narrow-panel rule from that lock. Product-specific marks stay in
the host.
