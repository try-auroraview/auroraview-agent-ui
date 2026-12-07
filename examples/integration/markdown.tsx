import {
  AgentMarkdown, type AgentMarkdownLink, type AgentMarkdownMedia,
} from "@auroraview/agent-ui/markdown";
import "@auroraview/agent-ui/styles.css";

// Example host adapters. Navigation and preview policy stay with the host.
export interface MarkdownHostProps {
  content: string;
  openLink: (link: AgentMarkdownLink) => void;
  previewMedia: (media: AgentMarkdownMedia) => void;
}

export function HostMarkdown({ content, openLink, previewMedia }: MarkdownHostProps) {
  return <div data-agent-theme="dark" className="host-markdown">
    <AgentMarkdown content={content} onLink={openLink} onMedia={previewMedia} />
  </div>;
}
