import type { ReactNode } from "react";
import {
  AgentApprovalCard, AgentAttachmentList, AgentBrowser, AgentBrowserNativeSurface,
  AgentThread, AgentWorkspace,
  type AgentApproval, type AgentApprovalDecision, type AgentAttachment,
  type AgentBrowserProps, type AgentBrowserSurfaceState, type AgentChatDecoration,
  type AgentChatSkin, type AgentComposerTargets, type AgentMessage, type AgentPendingTurn,
  type AgentWorkspacePanel,
} from "@auroraview/agent-ui";
import "@auroraview/agent-ui/styles.css";

// These are example host-store types, not extra library or wire-protocol types.
export type HostApprovalView = {
  approval: AgentApproval;
  originConnectionId: string;
  connected: boolean;
  submitting: boolean;
  error?: string;
} & ({ messageId: string; runId?: never } | { runId: string; messageId?: never });

export interface HostSession {
  id: string;
  connected: boolean;
  messages: readonly AgentMessage[];
  pending?: AgentPendingTurn;
  approvals: readonly HostApprovalView[];
  attachments: Readonly<Record<string, readonly AgentAttachment[]>>;
  targets?: AgentComposerTargets;
}

export interface HostActions {
  send: (request: { sessionId: string; content: string; targetId?: string }) => Promise<void>;
  cancel: (request: { sessionId: string; runId: string }) => Promise<void>;
  // This handler owns the in-flight latch, async error handling, and store updates.
  decide: (request: AgentApprovalDecision & { originConnectionId: string }) => void;
  openAttachment: (request: { sessionId: string; attachmentId: string }) => void;
}

export interface HostWorkspaceProps {
  session: HostSession;
  actions: HostActions;
  history: ReactNode;
  preview?: ReactNode;
  panel: AgentWorkspacePanel;
  onPanelChange: (panel: AgentWorkspacePanel) => void;
  theme: "dark" | "light";
  skin: AgentChatSkin;
  decoration: AgentChatDecoration;
  composerContext?: ReactNode;
  composerControls?: ReactNode;
  composerActions?: ReactNode;
}

export function HostWorkspace({
  session, actions, history, preview, panel, onPanelChange, theme, skin, decoration,
  composerContext, composerControls, composerActions,
}: HostWorkspaceProps) {
  const pending = session.pending;
  function renderApproval(view: HostApprovalView) {
    return <AgentApprovalCard key={`${view.originConnectionId}:${view.approval.id}`}
      approval={view.approval} submitting={view.submitting} error={view.error}
      disabled={!view.connected}
      onDecide={(intent) => actions.decide({ ...intent, originConnectionId: view.originConnectionId })} />;
  }

  return <div data-agent-theme={theme} style={{ display: "flex", height: "100%", minHeight: 0 }}>
    <AgentWorkspace preset="dcc" layoutKey="host.copilot" history={history} preview={preview}
      selectedPanel={panel} onPanelChange={onPanelChange}>
      <AgentThread key={session.id} messages={session.messages} pending={pending}
        enabled={session.connected} targets={session.targets} skin={skin} decoration={decoration}
        activityPresentation="trace" composerContext={composerContext}
        controls={composerControls} composerActions={composerActions}
        onSend={(content) => actions.send({ sessionId: session.id, content, targetId: session.targets?.selectedId })}
        onCancel={pending
          ? () => actions.cancel({ sessionId: session.id, runId: pending.key })
          : undefined}
        status={pending && session.approvals
          .filter((view) => view.runId === pending.key).map(renderApproval)}
        renderAssistantExtension={(messageId) => <>
          {session.approvals.filter((view) => view.messageId === messageId).map(renderApproval)}
          <AgentAttachmentList attachments={session.attachments[messageId] ?? []}
            onOpen={(attachment) => actions.openAttachment({ sessionId: session.id, attachmentId: attachment.id })} />
        </>} />
    </AgentWorkspace>
  </div>;
}

export interface NativeBrowserPanelProps extends Omit<AgentBrowserProps, "renderSurface"> {
  suspended: boolean;
  // The host serializes these updates and rejects stale native-session generations.
  onSurfaceChange: (state: AgentBrowserSurfaceState) => void;
}

export function NativeBrowserPanel({ suspended, onSurfaceChange, ...browser }: NativeBrowserPanelProps) {
  return <AgentBrowser {...browser} renderSurface={({ tab, active }) =>
    <AgentBrowserNativeSurface tab={tab} active={active} suspended={suspended}
      onSurfaceChange={onSurfaceChange} />} />;
}
