"use client";

import { AgentComposerFooter } from "./composer-controls.js";

import { createContext, lazy, Suspense, useContext, useMemo, useRef, type ComponentProps, type ReactNode } from "react";
import {
  ActionBarPrimitive, AssistantRuntimeProvider, ComposerPrimitive,
  MessagePrimitive, ThreadPrimitive, useAuiState, useExternalStoreRuntime,
  unstable_useComposerInputHistory, unstable_useTriggerPopoverAriaProps,
  type AppendMessage, type ThreadMessageLike,
} from "@assistant-ui/react";
import { ComposerTarget, ComposerTargetMenu, ComposerTargetButton, type AgentComposerTargets } from "./composer-targets.js";
import {
  mergeAgentActivities,
  parseAgentActivityFences,
  readAgentActivities,
  type AgentActivity,
} from "./activity-model.js";
import { AgentActivityList } from "./activity.js";
import { AgentActivityTrace } from "./activity-trace.js";

export type AgentChatSkin = "minimal" | "studio" | "graphite";
export type AgentChatDecoration = "none" | "constellation";

const Markdown = lazy(() => import("@lobehub/streamdown").then(({ Streamdown }) => ({ default: Streamdown })));

export interface AgentMessage {
  id: string;
  role: string;
  content: string;
  source?: string;
  createdAt?: Date;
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
    const activities = parsed
      ? mergeAgentActivities(readAgentActivities(item.activities), parsed.activities) : [];
    const message: ThreadMessageLike = {
      id: item.id, role: item.role, content: parsed?.content ?? item.content,
      createdAt: item.createdAt, metadata: { custom: { source: item.source, activities } },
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
}

const english: ThreadLabels = {
  history: "Conversation history",
  input: "Message",
  placeholder: "Describe a task or continue the conversation…",
  send: "Send",
  stop: "Stop",
  waiting: "Waiting for a reply",
  copy: "Copy reply",
  latest: "Jump to latest",
};

const Presentation = createContext<{
  author?: ReactNode;
  formatTime?: (date: Date) => string;
  renderAssistantExtension?: (messageId: string) => ReactNode;
  activityPresentation?: "cards" | "trace";
}>({});

export interface AgentThreadProps {
  messages: readonly AgentMessage[];
  pending?: AgentPendingTurn;
  enabled: boolean;
  onSend: (content: string) => Promise<void>;
  onCancel?: () => Promise<void>;
  controls?: ReactNode;
  /** Host-owned environment/project controls above the input. */
  composerContext?: ReactNode;
  /** Host-owned permission/voice controls beside Send. */
  composerActions?: ReactNode;
  skin?: AgentChatSkin;
  decoration?: AgentChatDecoration;
  activityPresentation?: "cards" | "trace";
  targets?: AgentComposerTargets;
  emptyState?: ReactNode;
  assistantIdentity?: ReactNode;
  renderAssistantExtension?: (messageId: string) => ReactNode;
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
  const source = useAuiState((state) => state.message.metadata.custom.source);
  return <MessagePrimitive.Root className="av-agent-user">
    <div className="av-agent-source">{typeof source === "string" && <span>{source}</span>}<MessageTime /></div>
    <div className="av-agent-user-text"><MessagePrimitive.Parts /></div>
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

function AssistantMessage({ waiting, copy }: Pick<ThreadLabels, "waiting" | "copy">) {
  const { author, formatTime, renderAssistantExtension, activityPresentation } = useContext(Presentation);
  const messageId = useAuiState((state) => state.message.id);
  const running = useAuiState((state) => state.message.status?.type === "running");
  const hasText = useAuiState((state) => state.message.content.some((part) => part.type === "text" && part.text.length > 0));
  const activityValue = useAuiState((state) => state.message.metadata.custom.activities);
  const activities = useMemo(() => readAgentActivities(activityValue), [activityValue]);
  return <MessagePrimitive.Root className="av-agent-assistant">
    {author && <div className="av-agent-source">{author}<MessageTime /></div>}
    {running && !hasText && <p role="status" className="av-agent-source">{waiting}</p>}
    <MessagePrimitive.Parts components={{ Text: ReplyText }} />
    {activityPresentation === "trace"
      ? <AgentActivityTrace activities={activities} running={running} formatTime={formatTime} />
      : <AgentActivityList activities={activities} formatTime={formatTime} />}
    <ActionBarPrimitive.Root hideWhenRunning>
      <ActionBarPrimitive.Copy asChild>
        <button type="button" className="av-agent-secondary">{copy}</button>
      </ActionBarPrimitive.Copy>
    </ActionBarPrimitive.Root>
    {!running && renderAssistantExtension?.(messageId)}
  </MessagePrimitive.Root>;
}

const identity = (message: ThreadMessageLike) => message;

function ThreadInput(props: ComponentProps<typeof ComposerPrimitive.Input>) {
  const history = unstable_useComposerInputHistory();
  return <ComposerPrimitive.Input {...props} {...history} minRows={2} maxRows={7} />;
}

function ThreadSend({ id, label, enabled }: { id?: string; label: string; enabled: boolean }) {
  const choosingTarget = !!unstable_useTriggerPopoverAriaProps()["aria-controls"];
  return <ComposerPrimitive.Send id={id} className="av-agent-send" aria-label={label} title={label}
    disabled={!enabled || choosingTarget}>
    <span aria-hidden="true">↑</span>
  </ComposerPrimitive.Send>;
}

export function AgentThread({
  messages, pending, enabled, onSend, onCancel, controls, targets, emptyState,
  assistantIdentity, formatTime, renderAssistantExtension, status, inputId, sendId, labels,
  composerContext, composerActions, skin = "minimal", decoration = "none", activityPresentation = "cards",
}: AgentThreadProps) {
  const text = { ...english, ...labels };
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const history = useParsedHistory(messages);
  const components = useMemo(() => ({
    UserMessage,
    AssistantMessage: () => <AssistantMessage waiting={text.waiting} copy={text.copy} />,
  }), [text.waiting, text.copy]);
  const pendingContent = useMemo(() => {
    if (!pending) return [];
    const parsed = parseAgentActivityFences(pending.text);
    const activities = mergeAgentActivities(readAgentActivities(pending.activities), parsed.activities);
    return [
      { id: pending.key + "-user", role: "user" as const, content: pending.input,
        createdAt: pending.createdAt,
        metadata: { custom: { source: pending.source } } },
      { id: pending.key + "-assistant", role: "assistant" as const, content: parsed.content,
        createdAt: pending.createdAt, status: { type: "running" as const },
        metadata: { custom: { activities } } },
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
      if (input && enabled && !pending) await onSend(input);
    },
    onCancel,
  });

  return <Presentation.Provider value={{ author: assistantIdentity, formatTime, renderAssistantExtension, activityPresentation }}>
    <AssistantRuntimeProvider runtime={runtime}>
    <ThreadPrimitive.Root className="av-agent-thread" data-agent-skin={skin} data-agent-decoration={decoration}>
      <ThreadPrimitive.Viewport className="av-agent-viewport" aria-label={text.history} autoScroll>
        <div className="av-agent-messages">
          {!content.length && emptyState && <div className="av-agent-empty">{emptyState}</div>}
          <ThreadPrimitive.Messages components={components} />
          {status}
        </div>
      </ThreadPrimitive.Viewport>
      <div className="av-agent-composer-wrap">
        <ThreadPrimitive.ScrollToBottom asChild>
          <button className="av-agent-secondary av-agent-latest" type="button">{text.latest}</button>
        </ThreadPrimitive.ScrollToBottom>
        <ComposerPrimitive.TriggerPopoverRoot>
          <div className="av-agent-composer-shell">
          {composerContext && <div className="av-agent-composer-context">{composerContext}</div>}
          <ComposerPrimitive.Root className="av-agent-composer">
            {targets && <ComposerTarget {...targets} />}
            <ThreadInput ref={inputRef} id={inputId} aria-label={text.input} placeholder={text.placeholder}
              disabled={!enabled && !pending} autoComplete="off" addAttachmentOnPaste={false} />
            {targets && <ComposerTargetMenu {...targets} />}
            <AgentComposerFooter controls={<>
                {targets && <ComposerTargetButton inputRef={inputRef} label={targets.label} disabled={!enabled} />}
                {controls}
            </>}>
              {composerActions}
              {pending
                ? <ComposerPrimitive.Cancel className="av-agent-send" aria-label={text.stop} title={text.stop} disabled={!onCancel}>
                  <span aria-hidden="true">■</span>
                </ComposerPrimitive.Cancel>
                : <ThreadSend id={sendId} label={text.send} enabled={enabled} />}
            </AgentComposerFooter>
          </ComposerPrimitive.Root>
          </div>
        </ComposerPrimitive.TriggerPopoverRoot>
      </div>
    </ThreadPrimitive.Root>
    </AssistantRuntimeProvider>
  </Presentation.Provider>;
}
