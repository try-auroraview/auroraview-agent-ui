import { useMemo } from "react";
import {
  AgentTranscript,
  createTranscriptState,
  reduceTranscriptBatch,
  type AgentTranscriptCapabilities,
} from "@auroraview/agent-ui/transcript";
import { TRANSCRIPT_PROTOCOL_FIXTURE } from "@auroraview/agent-ui/transcript-fixture";
import { AgentThemeProvider } from "@auroraview/agent-ui/theme";
import "@auroraview/agent-ui/styles.css";

/**
 * Host-agnostic consumer example shared by Desktop (#281/#282) and embedded DCC
 * assistant panels. Transport, session federation, and authorization stay in
 * the host boundary.
 */
export interface UnifiedTranscriptHostProps {
  theme?: "dark" | "light";
  sandboxUrl?: URL;
  capabilities?: AgentTranscriptCapabilities;
  readResource?: NonNullable<Parameters<typeof AgentTranscript>[0]["readMcpResource"]>;
}

export function UnifiedTranscriptHost({
  theme = "dark",
  sandboxUrl,
  capabilities = TRANSCRIPT_PROTOCOL_FIXTURE.defaultCapabilities,
  readResource,
}: UnifiedTranscriptHostProps) {
  const state = useMemo(() => {
    const initial = createTranscriptState(TRANSCRIPT_PROTOCOL_FIXTURE.sessionId);
    const live = reduceTranscriptBatch(initial, TRANSCRIPT_PROTOCOL_FIXTURE.events, capabilities);
    return reduceTranscriptBatch(live, TRANSCRIPT_PROTOCOL_FIXTURE.replayEvents, capabilities);
  }, [capabilities]);

  return (
    <AgentThemeProvider config={{ theme }}>
      <div style={{ height: "100vh", display: "flex", flexDirection: "column", minHeight: 0 }}>
        <AgentTranscript
          state={state}
          capabilities={capabilities}
          sandboxUrl={sandboxUrl}
          readMcpResource={readResource}
          showProvenance
          showStateInspector
          showTimeline
        />
      </div>
    </AgentThemeProvider>
  );
}
