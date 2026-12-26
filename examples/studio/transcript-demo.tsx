import React, { useCallback, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/app-bridge";
import { AgentTranscript } from "../../src/transcript.js";
import {
  createTranscriptState,
  reduceTranscriptBatch,
  type AgentTranscriptCapabilities,
} from "../../src/transcript-model.js";
import {
  TRANSCRIPT_PROTOCOL_FIXTURE,
  createTranscriptFixtureEvents,
} from "../../src/transcript-fixture.js";
import { AgentThemeProvider } from "../../src/theme-config.js";
import "../../src/styles.css";

const ALL_EVENTS = createTranscriptFixtureEvents(true);
const SANDBOX_APP_HTML = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:12px;font-family:system-ui,sans-serif;background:#1e293b;color:#f8fafc;">
  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
    <strong>Scene Inspector (Isolated Sandbox)</strong>
    <span id="status" style="font-size:12px;color:#93c5fd;">Ready</span>
  </div>
  <div style="display:flex;gap:8px;margin-top:10px;">
    <button id="btn-allowed" type="button" style="padding:6px 10px;border-radius:6px;border:1px solid #38bdf8;background:#0284c7;color:#fff;cursor:pointer;">Read Stats (Allowed)</button>
    <button id="btn-denied" type="button" style="padding:6px 10px;border-radius:6px;border:1px solid #f59e0b;background:#b45309;color:#fff;cursor:pointer;">Delete Scene (Denied)</button>
  </div>
  <pre id="out" style="margin:10px 0 0;padding:8px;border-radius:6px;background:#0f172a;font-size:12px;">Waiting for tool call...</pre>
  <script>
    let seq = 1;
    const out = document.getElementById("out");
    const status = document.getElementById("status");
    const call = (name) => {
      const id = seq++;
      status.textContent = "Requesting " + name + "...";
      parent.postMessage({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: { layer: "beauty" } } }, "*");
    };
    document.getElementById("btn-allowed").onclick = () => call("scene_read_stats");
    document.getElementById("btn-denied").onclick = () => call("scene_delete_all");
    window.addEventListener("message", ({ data }) => {
      if (data?.id === "init" && data.result) {
        parent.postMessage({ jsonrpc: "2.0", method: "ui/notifications/initialized" }, "*");
        parent.postMessage({ jsonrpc: "2.0", method: "ui/notifications/size-changed", params: { height: 150 } }, "*");
        return;
      }
      if (data?.result) {
        status.textContent = "Tool succeeded";
        out.textContent = JSON.stringify(data.result, null, 2);
      } else if (data?.error) {
        status.textContent = "Tool refused";
        out.textContent = "REFUSED: " + (data.error.message || JSON.stringify(data.error));
      }
    });
    parent.postMessage({ jsonrpc: "2.0", id: "init", method: "ui/initialize", params: { appInfo: { name: "scene-inspector", version: "1.0.0" }, protocolVersion: "2026-01-26", appCapabilities: {} } }, "*");
  </script>
</body>
</html>`;

function TranscriptStudioDemo() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [layout, setLayout] = useState<"desktop" | "sidebar">("desktop");
  const [markersEnabled, setMarkersEnabled] = useState(false);
  const [cursorLimit, setCursorLimit] = useState(ALL_EVENTS.length);
  const [showProvenance, setShowProvenance] = useState(true);
  const [lastRefusal, setLastRefusal] = useState<string>("");

  const sandboxUrl = useMemo(() => new URL("./sandbox.html", window.location.href), []);

  const capabilities = useMemo<AgentTranscriptCapabilities>(() => ({
    ...TRANSCRIPT_PROTOCOL_FIXTURE.defaultCapabilities,
    markers: markersEnabled,
  }), [markersEnabled]);

  const state = useMemo(() => {
    const initial = createTranscriptState(TRANSCRIPT_PROTOCOL_FIXTURE.sessionId);
    return reduceTranscriptBatch(initial, ALL_EVENTS.slice(0, cursorLimit), capabilities);
  }, [cursorLimit, capabilities]);

  const readMcpResource = useCallback(async ({ uri }: { uri: string }) => ({
    contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: SANDBOX_APP_HTML }],
  }), []);

  const callMcpTool = useCallback(async (params: { name: string }) => ({
    content: [{ type: "text" as const, text: JSON.stringify({ tool: params.name, ok: true, fps: 30, triangles: 48200 }) }],
  }), []);

  return (
    <AgentThemeProvider config={{ theme }}>
      <div
        data-testid="studio-transcript-shell"
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          background: "var(--av-agent-chrome)",
          color: "var(--av-agent-text)",
        }}
      >
        <header
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "0.5rem",
            padding: "0.6rem 0.9rem",
            borderBottom: "1px solid var(--av-agent-border)",
            fontSize: "0.78rem",
          }}
        >
          <strong style={{ marginInlineEnd: "0.5rem" }}>Unified Transcript Fixture</strong>
          <button type="button" className="av-tr-btn" onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}>
            Theme: {theme}
          </button>
          <button type="button" className="av-tr-btn" onClick={() => setLayout((l) => (l === "desktop" ? "sidebar" : "desktop"))}>
            Layout: {layout}
          </button>
          <button type="button" className="av-tr-btn" onClick={() => setMarkersEnabled((v) => !v)}>
            Markers: {markersEnabled ? "enabled" : "disabled (read-only)"}
          </button>
          <button type="button" className="av-tr-btn" onClick={() => setShowProvenance((v) => !v)}>
            Provenance: {showProvenance ? "on" : "off"}
          </button>
          <button type="button" className="av-tr-btn" onClick={() => setCursorLimit(8)}>
            Mid-stream (8)
          </button>
          <button type="button" className="av-tr-btn" onClick={() => setCursorLimit(TRANSCRIPT_PROTOCOL_FIXTURE.events.length)}>
            Reconnect ({TRANSCRIPT_PROTOCOL_FIXTURE.reconnectCursor})
          </button>
          <button type="button" className="av-tr-btn" onClick={() => setCursorLimit(ALL_EVENTS.length)}>
            Full + Replay ({ALL_EVENTS.length})
          </button>
          {lastRefusal && (
            <span data-testid="studio-last-refusal" style={{ color: "var(--av-agent-warning)" }}>
              {lastRefusal}
            </span>
          )}
        </header>

        <main
          style={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            justifyContent: "center",
            padding: layout === "sidebar" ? "0.75rem" : "0",
          }}
        >
          <div
            data-testid="studio-transcript-frame"
            style={{
              width: layout === "sidebar" ? "320px" : "100%",
              maxWidth: layout === "sidebar" ? "320px" : "1120px",
              height: "100%",
              minHeight: 0,
              border: layout === "sidebar" ? "1px solid var(--av-agent-border-strong)" : "none",
              borderRadius: layout === "sidebar" ? "0.75rem" : "0",
              overflow: "hidden",
            }}
          >
            <AgentTranscript
              state={state}
              capabilities={capabilities}
              sandboxUrl={sandboxUrl}
              readMcpResource={readMcpResource}
              callMcpTool={callMcpTool}
              onMcpToolRefused={({ toolName, reason }) => setLastRefusal(`Blocked ${toolName}: ${reason}`)}
              showProvenance={showProvenance}
              showStateInspector
              showTimeline
            />
          </div>
        </main>
      </div>
    </AgentThemeProvider>
  );
}

createRoot(document.getElementById("root")!).render(<TranscriptStudioDemo />);
