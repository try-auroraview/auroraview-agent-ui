import {
  AgentArtifactSurface,
  AgentComposerChips,
  AgentContextMeter,
  AgentEffortPicker,
  AgentOptionPicker,
  AgentPlanCard,
  AgentPreviewTabs,
  AgentPromptQueue,
  AgentReasoningCard,
  AgentSceneOutliner,
  AgentSessionList,
  AgentSourcesCard,
  AgentStreamingCard,
  AgentThemeProvider,
  AgentThread,
  AgentWorkspace,
  type AgentArtifactReviewStatus,
  type AgentComposerChip,
  type AgentComposerCommands,
  type AgentComposerSkills,
  type AgentContextUsage,
  type AgentEffortLevel,
  type AgentMessage,
  type AgentOptionItem,
  type AgentPendingTurn,
  type AgentPlanStatus,
  type AgentPlanStep,
  type AgentPreviewTab,
  type AgentQueuedPrompt,
  type AgentReasoningStep,
  type AgentSceneNode,
  type AgentSessionItem,
  type AgentSourceItem,
  type AgentStreamingStatus,
  type AgentUiConfig,
  type AgentWorkspaceDockPosition,
} from "@auroraview/agent-ui";
import "@auroraview/agent-ui/styles.css";

// Host-owned view models; the library renders these controlled snapshots without transport coupling.
export interface WorkbenchMessageExtensions {
  reasoning?: {
    content?: string;
    steps?: readonly AgentReasoningStep[];
    durationMs?: number;
    tokenCount?: number;
  };
  plan?: {
    title?: string;
    status?: AgentPlanStatus;
    steps: readonly AgentPlanStep[];
  };
  sources?: readonly AgentSourceItem[];
}

export interface WorkbenchActiveStream {
  title: string;
  subtitle?: string;
  status: AgentStreamingStatus;
  text?: string;
  progress?: number;
}

export interface StreamingWorkbenchProps {
  appearance?: Partial<AgentUiConfig>;
  dockPosition?: AgentWorkspaceDockPosition;
  onOcclusionChange?: (occluded: boolean, count: number) => void;
  sessions: readonly AgentSessionItem[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  messages: readonly AgentMessage[];
  pending?: AgentPendingTurn;
  activeStream?: WorkbenchActiveStream;
  extensionsByMessageId: Readonly<Record<string, WorkbenchMessageExtensions | undefined>>;
  enabled: boolean;
  onSend: (content: string) => Promise<void>;
  onCancel?: () => Promise<void>;
  skills: AgentComposerSkills;
  commands: AgentComposerCommands;
  queuedPrompts: readonly AgentQueuedPrompt[];
  onSteerPrompt: (item: AgentQueuedPrompt) => void;
  onRemovePrompt: (item: AgentQueuedPrompt) => void;
  contextChips: readonly AgentComposerChip[];
  onRemoveChip: (chip: AgentComposerChip) => void;
  models: readonly AgentOptionItem[];
  selectedModelId: string;
  onSelectModel: (item: AgentOptionItem) => void;
  effort: AgentEffortLevel;
  onChangeEffort: (level: AgentEffortLevel) => void;
  contextUsage: AgentContextUsage;
  onCompactContext: () => void;
  onOpenFile?: (filePath: string) => void;
  onApprovePlan?: (messageId: string) => void;
  onRejectPlan?: (messageId: string) => void;
  onOpenSource?: (source: AgentSourceItem) => void;
  artifact: {
    title: string;
    html: string;
    sourceLanguage?: string;
    reviewStatus?: AgentArtifactReviewStatus;
    onSendFeedback?: (feedback: string) => void;
  };
  sceneNodes: readonly AgentSceneNode[];
  selectedSceneNodeId?: string;
  onSelectSceneNode: (node: AgentSceneNode) => void;
  onMentionSceneNode: (node: AgentSceneNode) => void;
  onToggleSceneNodeVisibility: (node: AgentSceneNode, visible: boolean) => void;
  activePreviewTabId?: string;
  onSelectPreviewTab?: (tabId: string) => void;
}

export function StreamingWorkbench({
  appearance,
  dockPosition,
  onOcclusionChange,
  sessions,
  activeSessionId,
  onSelectSession,
  onCreateSession,
  messages,
  pending,
  activeStream,
  extensionsByMessageId,
  enabled,
  onSend,
  onCancel,
  skills,
  commands,
  queuedPrompts,
  onSteerPrompt,
  onRemovePrompt,
  contextChips,
  onRemoveChip,
  models,
  selectedModelId,
  onSelectModel,
  effort,
  onChangeEffort,
  contextUsage,
  onCompactContext,
  onOpenFile,
  onApprovePlan,
  onRejectPlan,
  onOpenSource,
  artifact,
  sceneNodes,
  selectedSceneNodeId,
  onSelectSceneNode,
  onMentionSceneNode,
  onToggleSceneNodeVisibility,
  activePreviewTabId,
  onSelectPreviewTab,
}: StreamingWorkbenchProps) {
  const previewTabs: AgentPreviewTab[] = [
    {
      id: "artifact",
      label: "Artifact",
      content: (
        <AgentArtifactSurface
          title={artifact.title}
          html={artifact.html}
          sourceLanguage={artifact.sourceLanguage ?? "html"}
          reviewStatus={artifact.reviewStatus}
          onSendFeedback={artifact.onSendFeedback}
        />
      ),
    },
    {
      id: "outliner",
      label: "Scene Outliner",
      badge: String(sceneNodes.length),
      content: (
        <AgentSceneOutliner
          nodes={sceneNodes}
          selectedId={selectedSceneNodeId}
          onSelect={onSelectSceneNode}
          onMentionNode={onMentionSceneNode}
          onToggleVisibility={onToggleSceneNodeVisibility}
        />
      ),
    },
  ];

  const hasComposerTop = queuedPrompts.length > 0 || contextChips.length > 0;

  return (
    <AgentThemeProvider
      as="main"
      config={{ theme: "dark", palette: "cool", skin: "studio", ...appearance }}
      onOcclusionChange={onOcclusionChange}
      style={{ display: "flex", height: "100dvh", minHeight: 0 }}
    >
      <AgentWorkspace
        preset="desktop"
        layoutKey="app.streaming-workbench"
        dockPosition={dockPosition}
        history={
          <AgentSessionList
            items={sessions}
            selectedId={activeSessionId}
            onSelect={onSelectSession}
            onCreate={onCreateSession}
          />
        }
        preview={
          <AgentPreviewTabs
            tabs={previewTabs}
            activeId={activePreviewTabId}
            onSelect={onSelectPreviewTab}
          />
        }
      >
        <AgentThread
          key={activeSessionId}
          messages={messages}
          pending={pending}
          enabled={enabled}
          skin={appearance?.skin ?? "studio"}
          density={appearance?.density}
          activityPresentation="trace"
          skills={skills}
          commands={commands}
          onSend={onSend}
          onCancel={onCancel}
          composerTop={
            hasComposerTop ? (
              <>
                <AgentPromptQueue
                  items={queuedPrompts}
                  onSteer={onSteerPrompt}
                  onRemove={onRemovePrompt}
                />
                <AgentComposerChips chips={contextChips} onRemove={onRemoveChip} />
              </>
            ) : undefined
          }
          controls={
            <>
              <AgentOptionPicker
                items={models}
                selectedId={selectedModelId}
                onSelect={onSelectModel}
                ariaLabel="Model"
              />
              <AgentEffortPicker value={effort} onChange={onChangeEffort} />
              <AgentContextMeter usage={contextUsage} onCompact={onCompactContext} />
            </>
          }
          status={
            activeStream && (
              <AgentStreamingCard
                title={activeStream.title}
                subtitle={activeStream.subtitle}
                status={activeStream.status}
                streamingText={activeStream.text}
                progress={activeStream.progress}
                liveClock
              />
            )
          }
          renderAssistantExtension={(messageId) => {
            const ext = extensionsByMessageId[messageId];
            if (!ext) return null;
            return (
              <>
                {ext.reasoning && (
                  <AgentReasoningCard
                    content={ext.reasoning.content}
                    steps={ext.reasoning.steps}
                    durationMs={ext.reasoning.durationMs}
                    tokenCount={ext.reasoning.tokenCount}
                    onOpenFile={onOpenFile ? (filePath) => onOpenFile(filePath) : undefined}
                  />
                )}
                {ext.plan && (
                  <AgentPlanCard
                    title={ext.plan.title}
                    status={ext.plan.status}
                    steps={ext.plan.steps}
                    onApprovePlan={onApprovePlan ? () => onApprovePlan(messageId) : undefined}
                    onRejectPlan={onRejectPlan ? () => onRejectPlan(messageId) : undefined}
                  />
                )}
                {ext.sources && ext.sources.length > 0 && (
                  <AgentSourcesCard sources={ext.sources} onOpenSource={onOpenSource} />
                )}
              </>
            );
          }}
        />
      </AgentWorkspace>
    </AgentThemeProvider>
  );
}
