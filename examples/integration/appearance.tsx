import {
  AgentThemeProvider,
  AgentThread,
  type AgentThreadProps,
  type AgentUiConfig,
} from "@auroraview/agent-ui";
import "@auroraview/agent-ui/styles.css";

export interface SkinnedChatProps extends AgentThreadProps {
  appearance?: Partial<AgentUiConfig>;
  onOcclusionChange?: (occluded: boolean, count: number) => void;
}

const defaultAppearance: Partial<AgentUiConfig> = {
  theme: "dark",
  palette: "warm",
  skin: "claude",
  density: "comfortable",
  radius: "medium",
};

export function SkinnedChat({ appearance, onOcclusionChange, ...thread }: SkinnedChatProps) {
  const config = { ...defaultAppearance, ...appearance };
  return (
    <AgentThemeProvider
      config={config}
      onOcclusionChange={onOcclusionChange}
      style={{ display: "flex", height: "100%", minHeight: 0 }}
    >
      <AgentThread
        {...thread}
        skin={thread.skin ?? config.skin}
        density={thread.density ?? config.density}
        decoration={thread.decoration ?? config.decoration}
      />
    </AgentThemeProvider>
  );
}
