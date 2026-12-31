import { useState } from "react";
import {
  AgentLiveWorkspace,
  applyAgentLiveWorkspaceEvent,
  createAgentLiveWorkspaceState,
  type AgentLiveSurfaceModel,
  type AgentLiveWorkspaceEvent,
} from "@auroraview/agent-ui";
import "@auroraview/agent-ui/live-workspace.css";

const initialSurface: AgentLiveSurfaceModel = {
  id: "review-surface-1",
  title: "Asset review",
  sessionId: "session-demo-1",
  revision: 1,
  saveState: "idle",
  nodes: [
    {
      id: "gallery-1",
      kind: "image-gallery",
      title: "Rendered previews",
      columns: 2,
      images: [
        { id: "img-1", src: "https://example.invalid/render-a.png", alt: "Pass A", caption: "Beauty pass" },
        { id: "img-2", src: "https://example.invalid/render-b.png", alt: "Pass B", caption: "Clay pass" },
      ],
    },
    {
      id: "table-1",
      kind: "data-table",
      title: "Exposure summary",
      columns: [
        { id: "pass", label: "Pass" },
        { id: "exposure", label: "Exposure" },
      ],
      rows: [
        { id: "r1", pass: "Beauty", exposure: 0.0 },
        { id: "r2", pass: "Clay", exposure: -0.5 },
      ],
    },
    {
      id: "form-1",
      kind: "parameter-form",
      title: "Review parameters",
      fields: [
        { id: "exposure", label: "Exposure", kind: "range", min: -2, max: 2, step: 0.1 },
        { id: "note", label: "Note", kind: "text", placeholder: "Review note" },
      ],
      values: { exposure: 0, note: "Initial check" },
    },
  ],
};

export function LiveWorkspaceExample() {
  const [state, setState] = useState(() =>
    createAgentLiveWorkspaceState({ surfaces: [initialSurface] }),
  );
  const [draft, setDraft] = useState("");

  function dispatch(event: AgentLiveWorkspaceEvent) {
    setState((prev) => applyAgentLiveWorkspaceEvent(prev, event).state);
  }

  return (
    <AgentLiveWorkspace
      state={state}
      onEvent={dispatch}
      onPersistArtifact={(surface) => {
        dispatch({
          eventId: `persist:${surface.id}:${surface.revision}`,
          source: "host",
          type: "artifact.receipt",
          surfaceId: surface.id,
          saveState: "saved",
          artifactRef: {
            id: surface.id,
            version: `v${surface.revision}`,
            sessionId: surface.sessionId,
            label: surface.title,
          },
        });
      }}
    >
      <div className="example-chat">
        <button
          type="button"
          onClick={() =>
            dispatch({
              eventId: "show-workbench-1",
              source: "user",
              type: "layout.propose",
              surfaceId: initialSurface.id,
              mode: "surface-focus",
              dockSide: "right",
            })
          }
        >
          Show workbench
        </button>
        <input
          type="text"
          aria-label="Conversation draft"
          value={draft}
          onChange={(e) => setDraft(e.currentTarget.value)}
        />
      </div>
    </AgentLiveWorkspace>
  );
}
