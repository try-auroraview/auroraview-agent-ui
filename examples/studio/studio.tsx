import { StrictMode, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AgentAvatar, AgentMcpApp, AgentThread, AgentWorkspace,
  type AgentMcpAppProps, type AgentMessage, type AgentPendingTurn,
} from "../../src/index.js";
import "../../src/styles.css";
import "./studio.css";
import timingView from "./timing-view.html?raw";

const sessions = [
  { id: "lighting", title: "Shot lighting review", detail: "Sequence 02 · Shot 140" },
  { id: "handoff", title: "Material handoff", detail: "Look development" },
];
const initialMessages: Record<string, AgentMessage[]> = {
  lighting: [
    { id: "lighting-user", role: "user", content: "Is shot 140 within the 45-second frame budget?" },
    { id: "lighting-review", role: "assistant", content: "**All three frames are within budget.** Frame 128 is the slowest at 42 seconds." },
  ],
  handoff: [
    { id: "handoff-user", role: "user", content: "What should be in the material handoff?" },
    { id: "handoff-reply", role: "assistant", content: "Include the texture manifest, shader version, and a neutral-light preview for each material." },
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
  const [sessionId, selectSession] = useState("lighting");
  const [threads, setThreads] = useState(initialMessages);
  const [target, selectTarget] = useState<string | undefined>(targets[0].id);
  const [pending, setPending] = useState<AgentPendingTurn>();
  const timer = useRef<number>(undefined);
  const dock = new URLSearchParams(location.search).has("dock");
  const current = sessions.find(({ id }) => id === sessionId)!;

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

  return <main className={dock ? "studio studio-dock" : "studio"}>
    <header className="studio-header">
      <span className="studio-mark" aria-hidden="true">A</span>
      <strong>Agent UI</strong>
      <span className="studio-divider" />
      <span className="studio-muted">{dock ? "Compact workspace" : "Production workspace"}</span>
    </header>
    <AgentWorkspace preset={dock ? "dcc" : "desktop"} layoutKey={dock ? "demo.dock" : "demo.studio"}
      history={<section className="studio-pane">
        <h2>Sessions</h2>
        {sessions.map((session) => <button key={session.id} aria-pressed={session.id === sessionId}
          className="studio-session" disabled={Boolean(pending)} onClick={() => selectSession(session.id)}>
          <strong>{session.title}</strong><span>{session.detail}</span>
        </button>)}
      </section>}
      preview={<section className="studio-pane studio-preview">
        <h2>Shot brief</h2>
        <p className="studio-shot">S02 / 0140</p>
        <dl>
          <div><dt>Pass</dt><dd>Lighting v07</dd></div>
          <div><dt>Frame range</dt><dd>101–156</dd></div>
          <div><dt>Render budget</dt><dd>45 s / frame</dd></div>
          <div><dt>Review</dt><dd>Ready</dd></div>
        </dl>
      </section>}>
      <div className="studio-conversation"><h1>{current.title}</h1><span>{current.detail}</span></div>
      <AgentThread messages={threads[sessionId]} pending={pending} enabled onSend={send} onCancel={cancel}
        assistantIdentity={<span className="studio-agent"><AgentAvatar avatar="ST" /> Studio assistant</span>}
        targets={{ items: targets, selectedId: target, onSelect: selectTarget }}
        labels={{ placeholder: "Ask about this shot or type @ to pick a target…" }}
        renderAssistantExtension={(id) => id === "lighting-review" &&
          <AgentMcpApp toolName="Render timings" resourceUri={resourceUri} sandboxUrl={sandboxUrl}
            readResource={readTimings} toolResult={result} callTool={timingDetails}
            hostContext={{ theme: "dark" }} />} />
    </AgentWorkspace>
  </main>;
}

createRoot(document.getElementById("root")!).render(<StrictMode><Studio /></StrictMode>);
