import { AgentThread, type AgentThreadProps } from "@auroraview/agent-ui";
import "@auroraview/agent-ui/styles.css";

export function SkinnedChat(props: AgentThreadProps) {
  return <div data-agent-theme="dark" style={{ display: "flex", height: "100%" }}>
    <AgentThread {...props} skin="studio" decoration="constellation" />
  </div>;
}
