import { useReducer, useState } from "react";
import {
  AgentBrandMark, AgentDccIcon, AgentDialog, AgentFileReferenceChip, AgentHostIcon, AgentIconButton,
  AgentIconProvider, AgentLightbox, AgentLiveSurface, AgentLiveWorkspace, AgentLiveSurfaceLauncher,
  AgentThread, AgentToolIcon, applyAgentLiveWorkspaceEvent, createAgentLiveWorkspaceState,
  type AgentGalleryImage, type AgentHostIconResolver, type AgentLiveSurfaceModel,
  type AgentLiveWorkspaceEvent, type AgentLiveWorkspaceState, type AgentMessage,
} from "@auroraview/agent-ui";
import "@auroraview/agent-ui/styles.css";
import "./live-workspace.css";

const labels = {
  pin: "固定布局", unpin: "取消固定", dockLeft: "对话靠左", dockRight: "对话靠右",
  split: "等宽分栏", focus: "突出工作区", restoreChat: "返回对话", saveSnapshot: "保存快照",
  conversation: "对话", surface: "工作区", more: "更多操作", revision: "修订",
  saveStates: { saving: "保存中", saved: "已保存", denied: "无保存权限", conflict: "版本冲突", error: "保存失败" },
};

function review(images: readonly AgentGalleryImage[]): AgentLiveSurfaceModel {
  return {
    id: "review", title: "灯光审阅", sessionId: "shot-140", taskId: "lighting", revision: 1,
    nodes: [
      { id: "sources", kind: "references", items: [
        { id: "stage", label: "SH140.ma", app: "maya", badge: "v07" },
        { id: "shading", label: "Material.blend", app: "blender" },
        { id: "composite", label: "Comp.nk", app: "nuke" },
      ] },
      ...(images.length ? [{ id: "passes", kind: "image-gallery" as const, title: "渲染通道",
        columns: 3 as const, images }] : []),
      { id: "lights", kind: "data-table", title: "灯光参数", searchable: false,
        columns: [{ id: "light", label: "灯光" }, { id: "kelvin", label: "色温 (K)" },
          { id: "ev", label: "曝光 (EV)", editor: "number" }],
        rows: [
          { id: "key", light: "主光", kelvin: 4200, ev: 0.35 },
          { id: "rim", light: "轮廓光", kelvin: 6100, ev: -0.5 },
        ] },
      { id: "notes", kind: "parameter-form", title: "审阅记录",
        fields: [{ id: "note", label: "备注", kind: "text" }, { id: "keep", label: "保留轮廓光", kind: "boolean" }],
        values: { note: "保留球体右侧的冷色边缘", keep: true } },
    ],
  };
}

const initialMessages: AgentMessage[] = [
  { id: "ask", role: "user", content: "把镜头 140 的渲染图和灯光参数放在一起，我想确认主光的曝光。" },
  { id: "answer", role: "assistant", content: "主光比轮廓光高 **0.85 EV**。打开工作区后可以直接改表格，也可以在这里输入「主光 0.6」。" },
];

function reduce(state: AgentLiveWorkspaceState, event: AgentLiveWorkspaceEvent) {
  return applyAgentLiveWorkspaceEvent(state, event).state;
}

interface ExampleProps {
  images?: readonly AgentGalleryImage[];
  resolveIcon?: AgentHostIconResolver;
}

/** A local host example. Data is disposable and checkpoints live only for this mount. */
export function LiveWorkspaceExample({ images = [], resolveIcon }: ExampleProps) {
  const [state, dispatch] = useReducer(reduce, images, input => createAgentLiveWorkspaceState({ surfaces: [review(input)] }));
  const [messages, setMessages] = useState(initialMessages);
  const [light, setLight] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [snapshot, setSnapshot] = useState<AgentLiveSurfaceModel>();
  const [showSnapshot, setShowSnapshot] = useState(false);
  const surface = state.surfaces.review;
  const visible = state.layout.mode !== "chat-first";
  const lights = surface.nodes.find(node => node.kind === "data-table")!;
  const eventId = () => crypto.randomUUID();
  function promote() {
    dispatch({ type: "layout.propose", eventId: eventId(), source: "user", surfaceId: surface.id });
  }
  function persist(current: AgentLiveSurfaceModel) {
    const artifactRef = { id: current.id, version: "v" + current.revision, taskId: current.taskId, sessionId: current.sessionId };
    setSnapshot({ ...current, artifactRef, saveState: "saved" });
    dispatch({ type: "artifact.receipt", eventId: eventId(), source: "host", surfaceId: current.id,
      baseRevision: current.revision, saveState: "saved", artifactRef });
  }
  async function send(content: string) {
    const match = /^主光\s*([+-]?\d+(?:\.\d+)?)$/u.exec(content.trim());
    let reply = "输入「主光 0.6」可改曝光，输入「显示工作区」可打开参数表。";
    if (match && Math.abs(Number(match[1])) <= 8) {
      const value = Number(match[1]);
      const edit = { type: "surface.set-cell", source: "agent", surfaceId: surface.id, eventId: eventId(),
        baseRevision: surface.revision, nodeId: lights.id, rowId: "key", columnId: "ev", value } as const;
      dispatch(edit);
      reply = "已请求将主光设为 " + value + " EV。底栏显示当前值。";
    } else if (content.trim() === "显示工作区") {
      promote();
      reply = "工作区保留了这次对话的审阅记录。";
    }
    setMessages(previous => [...previous, { id: "q" + previous.length, role: "user", content },
      { id: "a" + previous.length, role: "assistant", content: reply }]);
  }

  return <AgentIconProvider resolve={resolveIcon ?? (() => undefined)}>
    <main className="live-example" data-agent-theme={light ? "light" : "dark"} data-narrow={narrow}>
      <AgentLiveWorkspace state={state} onEvent={dispatch} onPersistArtifact={persist}
        onSelectImage={(_surface, _node, _image, index) => setSelected(index)}
        labels={labels} layoutKey="studio.live-review" compactNavigation="bottom"
        header={<div className="live-example-bar">
          <AgentBrandMark name="dcc-buddy-mark" size={28} decorative />
          <strong>DCC Buddy</strong><span className="live-example-path">镜头 140</span>
          <span className="live-example-local">本地示例</span>
          <AgentIconButton label={narrow ? "恢复宽屏" : "预览窄屏"} active={narrow} aria-pressed={narrow}
            icon={<AgentToolIcon name="dock-right" decorative />} onClick={() => setNarrow(!narrow)} />
          <AgentIconButton label={light ? "深色模式" : "浅色模式"} onClick={() => setLight(!light)}
            icon={<AgentToolIcon name={light ? "theme-moon" : "theme-sun"} decorative />} />
        </div>}
        footer={<div className="live-example-foot">
          <AgentDccIcon app="maya" size={16} decorative />
          <span>主光 <b>{lights.rows[0].ev} EV</b></span>
          <span>修订 {surface.revision}</span>
          {snapshot && <AgentFileReferenceChip label="查看快照" referenceId={snapshot.id}
            badge={snapshot.artifactRef?.version} onOpen={() => setShowSnapshot(true)} />}
        </div>}>
        <AgentThread messages={messages} enabled onSend={send}
          assistantIdentity={<span className="live-example-author">
            <AgentHostIcon kind="agent" name="codex" size={16} decorative
              fallback={<AgentToolIcon name="chat" decorative />} />审阅助手
          </span>}
          labels={{ input: "对话草稿", placeholder: "输入主光曝光或继续讨论…", send: "发送", copy: "复制", latest: "回到最新" }}
          renderAssistantExtension={id => id === "answer" && !visible && <div className="live-example-launch">
            {images[0] && <img src={images[0].src} alt={images[0].alt} />}
            <AgentLiveSurfaceLauncher state={state} surfaceId={surface.id} label="显示工作区" onEvent={dispatch} />
          </div>}
        />
      </AgentLiveWorkspace>
      <AgentLightbox images={images} activeIndex={selected} onClose={() => setSelected(null)} onChangeIndex={setSelected} />
      <AgentDialog title="本次审阅的快照" description="只读，仅在此示例打开期间保留。" open={showSnapshot}
        onClose={() => setShowSnapshot(false)} size="lg" closeLabel="关闭">
        {snapshot && <AgentLiveSurface surface={snapshot} capabilities={{ ...state.capabilities, "surface.edit": false }}
          onEvent={dispatch} />}
      </AgentDialog>
    </main>
  </AgentIconProvider>;
}
