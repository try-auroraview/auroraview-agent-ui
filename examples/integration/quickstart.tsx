import { AgentThread, AgentWorkspace, type AgentThreadProps } from "@auroraview/agent-ui";
import "@auroraview/agent-ui/styles.css";

export function Chat(props: AgentThreadProps) {
  return <main data-agent-theme="dark" style={{ display: "flex", height: "100dvh" }}>
    <AgentWorkspace preset="desktop" layoutKey="app.chat">
      <AgentThread {...props} />
    </AgentWorkspace>
  </main>;
}
