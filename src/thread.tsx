"use client";

import { AgentComposerFooter, AgentInputModalityBadge, type AgentInputModality } from "./composer-controls.js";

import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useRef, type ComponentProps, type ComponentType, type ReactNode } from "react";
import {
  ActionBarPrimitive, AssistantRuntimeProvider, ComposerPrimitive,
  MessageNotSentError, MessagePrimitive, ThreadPrimitive, useAui, useAuiState, useExternalStoreRuntime,
  unstable_useComposerInputHistory, unstable_useTriggerPopoverAriaProps,
  type AppendMessage, type ThreadMessageLike,
} from "@assistant-ui/react";
import {
  ComposerCommandButton, ComposerCommandMenu,
  ComposerSkillButton, ComposerSkillMenu, ComposerSkillSelections,
  ComposerTarget, ComposerTargetMenu, ComposerTargetButton,
  type AgentComposerCommands, type AgentComposerSkills, type AgentComposerTargets,
} from "./composer-targets.js";
import {
  mergeAgentActivities,
  parseAgentActivityFences,
  readAgentActivities,
  type AgentActivity,
} from "./activity-model.js";
import { AgentActivityList } from "./activity.js";
import { AgentActivityTrace, resolveSettledActivityPhase } from "./activity-trace.js";
import { AgentActivityIndicator } from "./streaming-cards.js";
import { WindowedRows, WINDOWING_THRESHOLD } from "./windowed-rows.js";
import { CompositionBoundary } from "./input-boundary.js";

export type AgentChatSkin = "minimal" | "studio" | "claude" | "graphite" | "compact-td" | "editorial";
export type AgentChatDecoration = "none" | "constellation";
export type AgentThreadDensity = "compact" | "comfortable" | "spacious";
export type AgentActivityPresentation = "cards" | "trace" | "minimal" | "hidden";
export type AgentMessageFeedback = "up" | "down";

export interface AgentComposerDraft {
  id: string;
  text: string;
  mode?: "replace" | "append";
}

export interface AgentMessageActions {
  onRetry?: (messageId: string) => void;
  onFork?: (messageId: string) => void;
  onEdit?: (messageId: string, content: string) => void;
  onFeedback?: (messageId: string, feedback: AgentMessageFeedback) => void;
  feedbackByMessageId?: Readonly<Record<string, AgentMessageFeedback | undefined>>;
  renderExtra?: (messageId: string) => ReactNode;
}

const Markdown = lazy(() => import("@lobehub/streamdown").then(({ Streamdown }) => ({ default: Streamdown })));

export interface AgentMessage {
  id: string;
  role: string;
  content: string;
  source?: string;
  createdAt?: Date;
  /** Optional input modality provenance (e.g. voice_stt / voice_live ASR metadata). */
  inputModality?: AgentInputModality;
  /** Host-normalized tool, command, or diff activity from this message/run. */
  activities?: readonly AgentActivity[];
}

/** Keep settled messages stable while the running answer changes. Each
 * thread indexes only its own immutable message objects. Old sessions can be
 * collected even if their IDs are reused by a different host. */
function useParsedHistory(messages: readonly AgentMessage[]) {
  const history = useMemo(() => new WeakMap<AgentMessage, ThreadMessageLike>(), []);
  return useMemo(() => messages.flatMap((item): ThreadMessageLike[] => {
    if (item.role !== "user" && item.role !== "assistant") return [];
    const cached = history.get(item);
    if (cached) return [cached];
    const parsed = item.role === "assistant" ? parseAgentActivityFences(item.content) : undefined;
    const hostActivities = parsed ? readAgentActivities(item.activities) : [];
    const activities = parsed ? mergeAgentActivities(hostActivities, parsed.activities) : [];
    const settledPhase = resolveSettledActivityPhase(hostActivities);
    const message: ThreadMessageLike = {
      id: item.id, role: item.role, content: parsed?.content ?? item.content,
      createdAt: item.createdAt, metadata: { custom: { source: item.source, activities, settledPhase, inputModality: item.inputModality } },
    };
    history.set(item, message);
    return [message];
  }), [messages, history]);
}

export interface AgentPendingTurn {
  key: string;
  input: string;
  text: string;
  source?: string;
  createdAt?: Date;
  /** Activity that belongs to the active run before its assistant message is committed. */
  activities?: readonly AgentActivity[];
}

interface ThreadLabels {
  history: string;
  input: string;
  placeholder: string;
  send: string;
  stop: string;
  waiting: string;
  copy: string;
  latest: string;
  retry?: string;
  fork?: string;
  edit?: string;
  helpful?: string;
  notHelpful?: string;
}

const english: Required<ThreadLabels> = {
  history: "Conversation history",
  input: "Message",
  placeholder: "Describe a task or continue the conversation…",
  send: "Send",
  stop: "Stop",
  waiting: "Waiting for a reply",
  copy: "Copy reply",
  latest: "Jump to latest",
  retry: "Retry",
  fork: "Fork",
  edit: "Edit",
  helpful: "Helpful",
  notHelpful: "Not helpful",
};

export interface AgentThreadReplyProps {
  text: string;
  running: boolean;
  waiting: string;
  copy: string;
  activity: ReactNode;
}

const Presentation = createContext<{
  author?: ReactNode;
  formatTime?: (date: Date) => string;
  renderUserExtension?: (messageId: string) => ReactNode;
  renderAssistantExtension?: (messageId: string) => ReactNode;
  /** Host renderer for projected assistant text and read-only activity. */
  Reply?: ComponentType<AgentThreadReplyProps>;
  activityPresentation?: AgentActivityPresentation;
  messageActions?: AgentMessageActions;
  labels: Required<ThreadLabels>;
}>({ labels: english });

export type AgentComposerBehavior = Pick<
  ComponentProps<typeof ComposerPrimitive.Input>,
  "minRows" | "maxRows" | "enterKeyHint" | "onKeyDown"
>;
/** Alias matching embedded DCC host assistants migrating off local copies. */
export type ComposerBehavior = AgentComposerBehavior;

/** Compute narrow/shallow embedded DCC composer popover bounds while keeping the editor and actions clear. */
export function composerLayout(
  width: number,
  height: number,
  formHeight: number,
  spaceAboveBottom: number,
  editorHeight = 56,
) {
  const size = width < 300 ? "mini" : width < 350 ? "small" : width < 460 ? "medium" : "large";
  const room = Math.max(0, Math.floor(Math.min(height, spaceAboveBottom)) - (height < 130 ? 1 : 6));
  const bottom = Math.min(Math.ceil(formHeight) + 6, Math.max(Math.ceil(editorHeight), room - 128));
  const hint = width < 560 || height < 240 ? "none" : width < 680 ? "send" : "full";
  return { size, hint, height: Math.floor(height), bottom, menuHeight: Math.max(0, room - bottom) } as const;
}

export interface AgentThreadProps {
  messages: readonly AgentMessage[];
  pending?: AgentPendingTurn;
  enabled: boolean;
  /** Allow composing a draft while the host temporarily disables sending. */
  inputEnabled?: boolean;
  /** Optional host-controlled textarea rows, enterKeyHint, and keydown handler (e.g. Escape returns focus to DCC viewport). */
  composerBehavior?: AgentComposerBehavior;
  /** Optional host-owned content rendered inside the composer frame above the textarea. */
  composerContent?: ReactNode;
  onPaste?: ComponentProps<typeof ComposerPrimitive.Input>["onPaste"];
  onDrop?: ComponentProps<typeof ComposerPrimitive.Root>["onDrop"];
  sendContent?: ReactNode;
  onSend: (content: string) => Promise<void>;
  onCancel?: () => Promise<void>;
  controls?: ReactNode;
  /** Optional slot directly above the composer frame (e.g. prompt queue or chips). */
  composerTop?: ReactNode;
  /** Host-owned environment/project controls above the input. */
  composerContext?: ReactNode;
  /** Host-owned permission/voice controls beside Send. */
  composerActions?: ReactNode;
  skin?: AgentChatSkin;
  decoration?: AgentChatDecoration;
  density?: AgentThreadDensity;
  activityPresentation?: AgentActivityPresentation;
  targets?: AgentComposerTargets;
  skills?: AgentComposerSkills;
  commands?: AgentComposerCommands;
  draft?: AgentComposerDraft;
  onDraftApplied?: (draft: AgentComposerDraft) => void;
  messageActions?: AgentMessageActions;
  emptyState?: ReactNode;
  assistantIdentity?: ReactNode;
  /** Host-rendered extension placed above user message text (e.g. image gallery or reference). */
  renderUserExtension?: (messageId: string) => ReactNode;
  renderAssistantExtension?: (messageId: string) => ReactNode;
  /** Host renderer for projected assistant text and read-only activity. */
  Reply?: ComponentType<AgentThreadReplyProps>;
  formatTime?: (date: Date) => string;
  status?: ReactNode;
  inputId?: string;
  sendId?: string;
  labels?: Partial<ThreadLabels>;
}

function MessageTime() {
  const created = useAuiState((state) => state.message.createdAt);
  const { formatTime } = useContext(Presentation);
  if (!formatTime || !created || Number.isNaN(created.getTime())) return null;
  return <time dateTime={created.toISOString()}>{formatTime(created)}</time>;
}

function UserMessage() {
  const { messageActions, renderUserExtension, labels } = useContext(Presentation);
  const source = useAuiState((state) => state.message.metadata.custom.source);
  const inputModality = useAuiState((state) => state.message.metadata.custom.inputModality as AgentInputModality | undefined);
  const messageId = useAuiState((state) => state.message.id);
  const text = useAuiState((state) =>
    state.message.content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n"),
  );
  return <MessagePrimitive.Root className="av-agent-user">
    <div className="av-agent-source">
      {typeof source === "string" && <span>{source}</span>}
      <AgentInputModalityBadge modality={inputModality} />
      <MessageTime />
    </div>
    {renderUserExtension?.(messageId)}
    <div className="av-agent-user-text"><MessagePrimitive.Parts /></div>
    {messageActions?.onEdit && (
      <div className="av-agent-user-actions">
        <button
          type="button"
          className="av-agent-secondary av-agent-message-action"
          data-action="edit"
          onClick={() => messageActions.onEdit?.(messageId, text)}
        >
          {labels.edit}
        </button>
      </div>
    )}
  </MessagePrimitive.Root>;
}

function ReplyText({ text }: { text: string }) {
  if (!text) return null;
  return <div className="av-agent-reply">
    <Suspense fallback={<div className="av-agent-user-text">{text}</div>}>
      <Markdown content={text} />
    </Suspense>
  </div>;
}

function AssistantMessage() {
  const {
    author, formatTime, renderAssistantExtension, Reply, activityPresentation, messageActions, labels,
  } = useContext(Presentation);
  const messageId = useAuiState((state) => state.message.id);
  const running = useAuiState((state) => state.message.status?.type === "running");
  const text = useAuiState((state) =>
    state.message.content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n"),
  );
  const hasText = text.length > 0;
  const activityValue = useAuiState((state) => state.message.metadata.custom.activities);
  const activities = useMemo(() => readAgentActivities(activityValue), [activityValue]);
  const phaseValue = useAuiState((state) => state.message.metadata.custom.activePhase);
  const activePhase = phaseValue === "executing" || phaseValue === "files" ? phaseValue : null;
  const settledValue = useAuiState((state) => state.message.metadata.custom.settledPhase);
  const settledPhase = settledValue === "error" || settledValue === "cancelled" || settledValue === "paused" ? settledValue : "done";
  const feedback = messageActions?.feedbackByMessageId?.[messageId];
  const activity = activityPresentation === "hidden" ? null
    : activityPresentation === "trace"
      ? <AgentActivityTrace activities={activities} running={running} streaming={running && hasText} activePhase={activePhase} settledPhase={settledPhase} traceLabels={{ thinking: labels.waiting }} formatTime={formatTime} />
      : activityPresentation === "minimal"
        ? (activities.length > 0 || running) && (
          <div className="av-agent-activity-minimal" data-activity-presentation="minimal">
            <AgentActivityTrace activities={activities} running={running} streaming={running && hasText} activePhase={activePhase} settledPhase={settledPhase} defaultExpanded={false} traceLabels={{ thinking: labels.waiting }} formatTime={formatTime} />
          </div>
        )
        : <AgentActivityList activities={activities} formatTime={formatTime} />;

  return <MessagePrimitive.Root className="av-agent-assistant">
    {author && <div className="av-agent-source">{author}<MessageTime /></div>}
    {Reply ? (
      <Reply text={text} running={running} waiting={labels.waiting} copy={labels.copy} activity={activity} />
    ) : <>
    {running && !hasText && activityPresentation !== "trace" && activityPresentation !== "minimal" &&
      <p role="status" className="av-agent-source"><AgentActivityIndicator phase="thinking" /> {labels.waiting}</p>}
    <MessagePrimitive.Parts components={{ Text: ReplyText }} />
    {activity}
    <ActionBarPrimitive.Root hideWhenRunning className="av-agent-action-bar">
      <ActionBarPrimitive.Copy asChild>
        <button type="button" className="av-agent-secondary">{labels.copy}</button>
      </ActionBarPrimitive.Copy>
      {messageActions?.onRetry && (
        <button
          type="button"
          className="av-agent-secondary av-agent-message-action"
          data-action="retry"
          onClick={() => messageActions.onRetry?.(messageId)}
        >
          {labels.retry}
        </button>
      )}
      {messageActions?.onFork && (
        <button
          type="button"
          className="av-agent-secondary av-agent-message-action"
          data-action="fork"
          onClick={() => messageActions.onFork?.(messageId)}
        >
          {labels.fork}
        </button>
      )}
      {messageActions?.onFeedback && (
        <>
          <button
            type="button"
            className="av-agent-secondary av-agent-message-action"
            data-action="feedback-up"
            aria-label={labels.helpful}
            title={labels.helpful}
            aria-pressed={feedback === "up"}
            data-selected={feedback === "up"}
            onClick={() => messageActions.onFeedback?.(messageId, "up")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M7 10v12" />
              <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
            </svg>
          </button>
          <button
            type="button"
            className="av-agent-secondary av-agent-message-action"
            data-action="feedback-down"
            aria-label={labels.notHelpful}
            title={labels.notHelpful}
            aria-pressed={feedback === "down"}
            data-selected={feedback === "down"}
            onClick={() => messageActions.onFeedback?.(messageId, "down")}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M17 14V2" />
              <path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z" />
            </svg>
          </button>
        </>
      )}
      {messageActions?.renderExtra?.(messageId)}
    </ActionBarPrimitive.Root>
    </>}
    {!running && renderAssistantExtension?.(messageId)}
  </MessagePrimitive.Root>;
}

const threadComponents = {
  UserMessage,
  AssistantMessage,
};

function ConversationMessages({ content, status, emptyState, historyLabel }: {
  content: readonly ThreadMessageLike[];
  status?: ReactNode;
  emptyState?: ReactNode;
  historyLabel: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const windowed = content.length > WINDOWING_THRESHOLD;
  const rows = useMemo(() => content.map((message, index) => ({
    key: message.id ?? String(index), estimate: 160,
    render: () => <ThreadPrimitive.MessageByIndex index={index} components={threadComponents} />,
  })), [content]);
  return <ThreadPrimitive.Viewport ref={scrollRef} className="av-agent-viewport" aria-label={historyLabel} autoScroll={!windowed}>
    <div className="av-agent-messages">
      {!content.length && emptyState && <div className="av-agent-empty">{emptyState}</div>}
      {windowed ? <WindowedRows rows={rows} scrollRef={scrollRef} followBottom gap="1.15rem" />
        : <ThreadPrimitive.Messages components={threadComponents} />}
      {status}
    </div>
  </ThreadPrimitive.Viewport>;
}

const identity = (message: ThreadMessageLike) => message;

function ThreadInput(props: ComponentProps<typeof ComposerPrimitive.Input>) {
  const history = unstable_useComposerInputHistory();
  const boundary = useRef<CompositionBoundary | null>(null);
  if (!boundary.current) boundary.current = new CompositionBoundary();

  return (
    <ComposerPrimitive.Input
      minRows={2}
      maxRows={7}
      {...props}
      {...history}
      onCompositionStart={(event) => {
        boundary.current?.start();
        props.onCompositionStart?.(event);
      }}
      onCompositionEnd={(event) => {
        boundary.current?.finish(event.nativeEvent.timeStamp);
        props.onCompositionEnd?.(event);
      }}
      onBlur={(event) => {
        boundary.current?.reset();
        props.onBlur?.(event);
      }}
      onKeyDown={(event) => {
        const state = boundary.current?.key(event.nativeEvent);
        if (state === "committed") {
          event.preventDefault();
          return;
        }
        if (state === "candidate") {
          props.onKeyDown?.(event);
          return;
        }
        props.onKeyDown?.(event);
        if (!event.defaultPrevented) history.onKeyDown?.(event);
      }}
    />
  );
}

function ThreadSend({ id, label, enabled, children }: { id?: string; label: string; enabled: boolean; children?: ReactNode }) {
  const choosingTarget = !!unstable_useTriggerPopoverAriaProps()["aria-controls"];
  return <ComposerPrimitive.Send id={id} className="av-agent-send" aria-label={label} title={label}
    disabled={!enabled || choosingTarget}>
    {children ?? <span aria-hidden="true">↑</span>}
  </ComposerPrimitive.Send>;
}

function ComposerDraftBridge({ draft, onApplied }: {
  draft?: AgentComposerDraft;
  onApplied?: (draft: AgentComposerDraft) => void;
}) {
  const { composer } = useAui();
  const appliedId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!draft || appliedId.current === draft.id) return;
    appliedId.current = draft.id;
    const current = composer.getState().text;
    const next = draft.mode === "replace" || !current.trim()
      ? draft.text
      : `${current}\n\n${draft.text}`;
    composer.setText(next);
    onApplied?.(draft);
  }, [composer, draft, onApplied]);
  return null;
}

export function AgentThread({
  messages, pending, enabled, inputEnabled = enabled, composerBehavior, composerContent,
  onPaste, onDrop, sendContent, onSend, onCancel, controls, targets, skills, commands,
  draft, onDraftApplied, messageActions, emptyState, assistantIdentity, formatTime,
  renderUserExtension, renderAssistantExtension, Reply,
  status, inputId, sendId, labels, composerTop, composerContext, composerActions,
  skin = "minimal", decoration = "none", density, activityPresentation = "cards",
}: AgentThreadProps) {
  const text: Required<ThreadLabels> = { ...english, ...labels };
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const history = useParsedHistory(messages);
  const pendingContent = useMemo(() => {
    if (!pending) return [];
    const parsed = parseAgentActivityFences(pending.text);
    const hostActivities = readAgentActivities(pending.activities);
    const live = hostActivities[hostActivities.map((activity) => activity.status).lastIndexOf("running")];
    const activePhase = live ? live.kind === "diff" ? "files" : "executing" : null;
    const activities = mergeAgentActivities(hostActivities, parsed.activities);
    return [
      { id: pending.key + "-user", role: "user" as const, content: pending.input,
        createdAt: pending.createdAt,
        metadata: { custom: { source: pending.source } } },
      { id: pending.key + "-assistant", role: "assistant" as const, content: parsed.content,
        createdAt: pending.createdAt, status: { type: "running" as const },
        metadata: { custom: { activities, activePhase } } },
    ] satisfies ThreadMessageLike[];
  }, [pending]);
  const content = useMemo<ThreadMessageLike[]>(
    () => pendingContent.length ? [...history, ...pendingContent] : history,
    [history, pendingContent],
  );
  const runtime = useExternalStoreRuntime({
    messages: content,
    convertMessage: identity,
    isRunning: !!pending,
    onNew: async (message: AppendMessage) => {
      const input = message.content.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n").trim();
      if (!input) return;
      if (!enabled || pending) throw new MessageNotSentError();
      await onSend(input);
    },
    onCancel,
  });

  return <Presentation.Provider value={{
    author: assistantIdentity,
    formatTime,
    renderUserExtension,
    renderAssistantExtension,
    Reply,
    activityPresentation,
    messageActions,
    labels: text,
  }}>
    <AssistantRuntimeProvider runtime={runtime}>
    <ThreadPrimitive.Root
      className="av-agent-thread"
      data-agent-skin={skin}
      data-agent-decoration={decoration}
      data-agent-density={density}
    >
      <ConversationMessages content={content} status={status} emptyState={emptyState} historyLabel={text.history} />
      <div className="av-agent-composer-wrap">
        <ThreadPrimitive.ScrollToBottom asChild>
          <button className="av-agent-secondary av-agent-latest" type="button">{text.latest}</button>
        </ThreadPrimitive.ScrollToBottom>
        {composerTop && <div className="av-agent-composer-top">{composerTop}</div>}
        <ComposerPrimitive.TriggerPopoverRoot>
          <div className="av-agent-composer-shell">
          {composerContext && <div className="av-agent-composer-context">{composerContext}</div>}
          <ComposerPrimitive.Root className="av-agent-composer" onDrop={onDrop}>
            <ComposerDraftBridge draft={draft} onApplied={onDraftApplied} />
            {composerContent}
            {targets && <ComposerTarget {...targets} />}
            {skills && <ComposerSkillSelections {...skills} />}
            <ThreadInput {...composerBehavior} ref={inputRef} id={inputId} aria-label={text.input} placeholder={text.placeholder}
              disabled={!inputEnabled && !pending} autoComplete="off" addAttachmentOnPaste={false} onPaste={onPaste} />
            {targets && <ComposerTargetMenu {...targets} />}
            {skills && !skills.disabled && <ComposerSkillMenu {...skills} />}
            {commands && !commands.disabled && <ComposerCommandMenu {...commands} />}
            <AgentComposerFooter controls={<>
                {targets && targets.showButton !== false && <ComposerTargetButton inputRef={inputRef} label={targets.label} disabled={!inputEnabled} />}
                {skills && <ComposerSkillButton inputRef={inputRef} label={skills.label} disabled={!inputEnabled || Boolean(skills.disabled)} />}
                {commands && <ComposerCommandButton inputRef={inputRef} label={commands.label} disabled={!inputEnabled || Boolean(commands.disabled)} />}
                {controls}
            </>}>
              {composerActions}
              {pending
                ? <ComposerPrimitive.Cancel className="av-agent-send" aria-label={text.stop} title={text.stop} disabled={!onCancel}>
                  <span aria-hidden="true">■</span>
                </ComposerPrimitive.Cancel>
                : <ThreadSend id={sendId} label={text.send} enabled={enabled}>{sendContent}</ThreadSend>}
            </AgentComposerFooter>
          </ComposerPrimitive.Root>
          </div>
        </ComposerPrimitive.TriggerPopoverRoot>
      </div>
    </ThreadPrimitive.Root>
    </AssistantRuntimeProvider>
  </Presentation.Provider>;
}
