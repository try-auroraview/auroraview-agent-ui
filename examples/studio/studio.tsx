import { StrictMode, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AgentApprovalCard, AgentAttachmentList, AgentAvatar, AgentMcpApp, AgentThread, AgentWorkspace,
  type AgentApproval, type AgentApprovalDecision, type AgentMcpAppProps, type AgentMessage, type AgentPendingTurn,
  type AgentBrowserTab, type AgentChatSkin, type AgentWorkspacePanel,
} from "../../src/index.js";
import "../../src/styles.css";
import "./studio.css";
import timingView from "./timing-view.html?raw";
import { StudioBrowser } from "./browser-demo.js";

const sessions = [
  { id: "welcome", title: "New conversation", detail: "Configurable chat skins" },
  { id: "lighting", title: "Shot lighting review", detail: "Sequence 02 · Shot 140" },
  { id: "handoff", title: "Material handoff", detail: "Look development" },
  { id: "approval", title: "Scene change approval", detail: "Local state demo · Maya → Desktop" },
];
const initialMessages: Record<string, AgentMessage[]> = {
  welcome: [],
  lighting: [
    { id: "lighting-user", role: "user", content: "Is shot 140 within the 45-second frame budget?" },
    { id: "lighting-review", role: "assistant", content: "**All three frames are within budget.** Frame 128 is the slowest at 42 seconds.", activities: [
      { id: "read-timings", kind: "tool", status: "completed", name: "Read render timings", output: "Frame 112: 34 s\nFrame 128: 42 s\nFrame 144: 38 s" },
      { id: "check-budget", kind: "command", status: "completed", command: "check-frame-budget --limit 45", output: "3 of 3 frames within budget", exitCode: 0 },
    ] },
  ],
  handoff: [
    { id: "handoff-user", role: "user", content: "What should be in the material handoff?" },
    { id: "handoff-reply", role: "assistant", content: "Include the texture manifest, shader version, and a neutral-light preview for each material." },
  ],
  approval: [
    { id: "approval-user", role: "user", content: "Review the proposed camera changes before applying them." },
    { id: "approval-reply", role: "assistant", content: "The Maya view has requested approval. Submit a decision here and watch the same request update in the preview. This example uses local state; it is not connected to a DCC host." },
  ],
};
const targets = [
  { id: "blender:shot-140", label: "Shot 140", badge: "Blender", detail: "Lighting scene", keywords: ["lighting", "blender"] },
  { id: "maya:camera", label: "Camera layout", badge: "Maya", detail: "Sequence 02", keywords: ["layout", "maya"] },
];
const resourceUri = "ui://studio/render-timings";
const sandboxUrl = new URL("./sandbox.html", window.location.href);
const result: AgentMcpAppProps["toolResult"] = {
  content: [],
  structuredContent: { frames: [{ frame: 112, seconds: 34 }, { frame: 128, seconds: 42 }, { frame: 144, seconds: 38 }] },
};
const readTimings: AgentMcpAppProps["readResource"] = async ({ uri }) => ({
  contents: [{ uri, mimeType: "text/html;profile=mcp-app", text: timingView }],
});
const timingDetails: NonNullable<AgentMcpAppProps["callTool"]> = async ({ name }) => {
  if (name !== "timing_details") return { isError: true, content: [{ type: "text", text: "Unknown tool" }] };
  return { content: [{ type: "text", text: "3 samples · 38 s average · 45 s budget" }] };
};

function Studio() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [skin, setSkin] = useState<AgentChatSkin>("studio");
  const [stars, setStars] = useState(true);
  const [model, setModel] = useState("Studio assistant");
  const [panel, setPanel] = useState<AgentWorkspacePanel>("conversation");
  const [previewMode, setPreviewMode] = useState<"brief" | "browser">("browser");
  const [browserRequest, setBrowserRequest] = useState<{ id: string; url: string }>();
  const [quotedPage, setQuotedPage] = useState<AgentBrowserTab>();
  const [sessionId, selectSession] = useState("welcome");
  const [threads, setThreads] = useState(initialMessages);
  const [target, selectTarget] = useState<string | undefined>(targets[0].id);
  const [pending, setPending] = useState<AgentPendingTurn>();
  const [approval, setApproval] = useState<AgentApproval>({
    id: "maya-camera-layout-001",
    title: "Apply camera layout changes?",
    description: "Update the shot camera and save a new scene version. The existing scene stays available.",
    status: "pending",
  });
  const [submitting, setSubmitting] = useState(false);
  const [approvalError, setApprovalError] = useState<string>();
  const decisionInFlight = useRef(false);
  const timer = useRef<number>(undefined);
  const dock = new URLSearchParams(location.search).has("dock");
  const current = sessions.find(({ id }) => id === sessionId)!;

  async function decideApproval({ approvalId, decision }: AgentApprovalDecision) {
    if (decisionInFlight.current || approval.id !== approvalId || approval.status !== "pending") return;
    decisionInFlight.current = true;
    setSubmitting(true);
    setApprovalError(undefined);
    try {
      // The delay models a host round trip. Both views receive the same host snapshot.
      await new Promise<void>((resolve) => window.setTimeout(resolve, 500));
      setApproval((current) => current.id === approvalId && current.status === "pending"
        ? { ...current, status: decision === "approve" ? "approved" : "rejected" }
        : current);
    } catch {
      setApprovalError("Could not submit the decision. Please try again.");
    } finally {
      decisionInFlight.current = false;
      setSubmitting(false);
    }
  }

  async function send(text: string) {
    const id = crypto.randomUUID();
    setPending({ key: id, input: text, text: "Reviewing the current session…" });
    timer.current = window.setTimeout(() => {
      setThreads((previous) => ({
        ...previous,
        [sessionId]: [...previous[sessionId],
          { id: `${id}-user`, role: "user", content: text },
          { id: `${id}-assistant`, role: "assistant", content: "This local demo records your message. Connect your own transport to respond with an agent." }],
      }));
      setPending(undefined);
    }, 700);
  }

  async function cancel() {
    clearTimeout(timer.current);
    setPending(undefined);
  }

  return <main className={dock ? "studio studio-dock" : "studio"} data-agent-theme={theme}>
    <header className="studio-header">
      <span className="studio-mark" aria-hidden="true">A</span>
      <strong>Agent UI</strong>
      <span className="studio-divider" />
      <span className="studio-muted">{dock ? "Compact workspace" : "Production workspace"}</span>
      <select className="studio-theme-toggle" aria-label="Chat skin" value={skin} onChange={(event) => setSkin(event.target.value as AgentChatSkin)}>
        <option value="minimal">Minimal</option><option value="studio">Studio</option><option value="graphite">Graphite</option>
      </select>
      <button type="button" className="studio-theme-toggle" aria-label="Decorative stars" aria-pressed={stars} onClick={() => setStars(!stars)}>✧</button>
      <button type="button" className="studio-theme-toggle" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? "Light" : "Dark"}</button>
    </header>
    <AgentWorkspace preset={dock ? "dcc" : "desktop"} layoutKey={dock ? "demo.dock" : "demo.studio"}
      selectedPanel={panel} onPanelChange={setPanel}
      history={<section className="studio-pane">
        <h2>Sessions</h2>
        {sessions.map((session) => <button key={session.id} aria-pressed={session.id === sessionId}
          className="studio-session" disabled={Boolean(pending)} onClick={() => { selectSession(session.id); setPanel("conversation"); }}>
          <strong>{session.title}</strong><span>{session.detail}</span>
        </button>)}
      </section>}
      preview={<div className="studio-preview-shell">
        <nav className="studio-preview-tabs" aria-label="Preview content">
          <button type="button" aria-pressed={previewMode === "browser"} onClick={() => setPreviewMode("browser")}>Browser</button>
          <button type="button" aria-pressed={previewMode === "brief"} onClick={() => setPreviewMode("brief")}>Brief</button>
        </nav>
        <div className="studio-preview-body" hidden={previewMode !== "browser"}>
          <StudioBrowser openRequest={browserRequest} onQuote={setQuotedPage} />
        </div>
        <section className="studio-pane studio-preview studio-preview-body" hidden={previewMode !== "brief"}>
        {sessionId === "approval" ? <>
          <h2>Maya receipt · local state demo</h2>
          <p className="studio-muted">Read-only view of the same approval ID:</p>
          <p className="studio-approval-id">{approval.id}</p>
          <AgentApprovalCard approval={approval} />
          <button className="studio-session" disabled={submitting} onClick={() => {
            setApproval((current) => ({ ...current, status: "pending" }));
            setApprovalError(undefined);
          }}>Reset demo</button>
        </> : <><h2>Shot brief</h2>
        <p className="studio-shot">S02 / 0140</p>
        <dl>
          <div><dt>Pass</dt><dd>Lighting v07</dd></div>
          <div><dt>Frame range</dt><dd>101–156</dd></div>
          <div><dt>Render budget</dt><dd>45 s / frame</dd></div>
          <div><dt>Review</dt><dd>Ready</dd></div>
        </dl></>}
      </section></div>}>
      <div className="studio-conversation"><h1>{current.title}</h1><span>{current.detail}</span></div>
      <AgentThread messages={threads[sessionId]} pending={pending} enabled onSend={send} onCancel={cancel}
        skin={skin} decoration={stars ? "constellation" : "none"} activityPresentation="trace"
        assistantIdentity={<span className="studio-agent"><AgentAvatar avatar="ST" /> {model}</span>}
        composerContext={<>
          <span>▣ This computer</span><span>Studio project</span>
          {quotedPage && <button type="button" className="studio-context-choice" onClick={() => setQuotedPage(undefined)} title={quotedPage.url}>Page: {quotedPage.title} ×</button>}
        </>}
        controls={<select className="studio-context-choice" aria-label="Example agent" value={model} onChange={(event) => setModel(event.target.value)}>
          <option>Studio assistant</option><option>Lighting reviewer</option>
        </select>}
        composerActions={<span className="studio-composer-mode">Local demo</span>}
        emptyState={<div className="studio-welcome"><span aria-hidden="true">A</span><h2>What would you like to make?</h2>
          <p>Choose a skin above, or start with a studio task.</p>
          <button type="button" onClick={() => { void send("Review the camera handoff."); }}>Review the camera handoff ↗</button>
        </div>}
        targets={{ items: targets, selectedId: target, onSelect: selectTarget }}
        labels={{ placeholder: "Ask about this shot or type @ to pick a target…" }}
        renderAssistantExtension={(id) => id === "approval-reply" ?
          <AgentApprovalCard approval={approval} submitting={submitting} error={approvalError}
            onDecide={(intent) => { void decideApproval(intent); }} /> : id === "handoff-reply" ?
          <AgentAttachmentList attachments={[{ id: "camera-notes", name: "camera-handoff.md", kind: "document", typeLabel: "Markdown", sizeBytes: 1836,
            previewText: "Camera handoff\nShot 140 · Camera v07\nReview the frame range and render budget." }]}
            onOpen={() => { setBrowserRequest({ id: crypto.randomUUID(), url: new URL("./browser-document.html?page=camera", location.href).href }); setPreviewMode("browser"); setPanel("preview"); }} /> : id === "lighting-review" &&
          <AgentMcpApp toolName="Render timings" resourceUri={resourceUri} sandboxUrl={sandboxUrl}
            readResource={readTimings} toolResult={result} callTool={timingDetails}
            hostContext={{ theme }} />} />
    </AgentWorkspace>
  </main>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><Studio /></StrictMode>);
