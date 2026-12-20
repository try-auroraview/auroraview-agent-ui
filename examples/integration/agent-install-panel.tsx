import {
  AgentInstallPanel,
  type AgentInstallAction,
  type AgentInstallTool,
} from "@auroraview/agent-ui";
import "@auroraview/agent-ui/agent-install-panel.css";

const tools: AgentInstallTool[] = [
  {
    id: "native-runtime",
    name: "Native runtime",
    summary: "Use the existing session when the host detects it.",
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
        { source: "vx", state: "available", detail: "Fallback managed runtime" },
      ],
    },
    command: "agent-runtime",
    commandAvailability: "available",
    capabilities: { canRecheck: true, canSelectRuntime: true, canCopyCommand: true },
  },
  {
    id: "vx-tool",
    name: "Managed tool",
    summary: "VX supplies the isolated runtime and its dependencies.",
    status: "missing-dependency",
    dependencies: [
      { id: "node", name: "Node.js", source: "vx", status: "missing" },
      { id: "npm", name: "npm", source: "vx", status: "missing" },
    ],
    installCommand: "vx install managed-tool",
    commandAvailability: "new-terminal",
    environmentNotice: { kind: "new-terminal" },
    capabilities: { canInstall: true, canCopyCommand: true, canRecheck: true },
  },
];

export function AgentInstallPanelExample() {
  function handleAction(action: AgentInstallAction) {
    // The real host validates and performs the effect, then replaces `tools`.
    console.info("tool setup intent", action);
  }

  return <AgentInstallPanel tools={tools} onAction={handleAction} />;
}
