import { useId, type ReactNode } from "react";
import {
  AgentBrowserTabStrip, AgentBrowserToolbar, type AgentBrowserTabItem, type AgentBrowserToolbarProps,
} from "@auroraview/agent-ui/browser";
import { AgentAdaptiveComposerFooter, AgentIconButton, resolveAgentPaneLayout } from "@auroraview/agent-ui/adaptive";
import { AgentFilePreview, type AgentFilePreviewProps } from "@auroraview/agent-ui/file-preview";
import { AgentTeachingCoachOverlay, type AgentTeachingCoachOverlayProps } from "@auroraview/agent-ui/teaching-coach";
import "@auroraview/agent-ui/browser.css";
import "@auroraview/agent-ui/adaptive.css";
import "@auroraview/agent-ui/file-preview.css";
import "@auroraview/agent-ui/teaching-coach.css";

interface Props {
  width: number;
  tabs: readonly AgentBrowserTabItem[];
  activeTabId: string;
  selectTab: (id: string) => void;
  closeTab: (id: string) => void;
  active: { kind: "browser"; toolbar: AgentBrowserToolbarProps; surface: ReactNode }
    | { kind: "file"; file: AgentFilePreviewProps };
  coach: AgentTeachingCoachOverlayProps;
  composer: { controls: ReactNode; secondary: ReactNode; primary: ReactNode };
  voice: { label: string; icon: ReactNode; onClick: () => void };
  back: { label: string; icon: ReactNode; onClick: () => void };
}

/** One native slot shared by many tabs. Navigation, file access and Voice stay in the host. */
export function AdaptiveWorkbench(props: Props) {
  const id = useId();
  const { active, tabs, activeTabId } = props;
  const layout = resolveAgentPaneLayout({ width: props.width, rightWidth: 560, splitterWidth: 0 });
  const panel = id + "-page";
  const selected = id + "-selected";
  return <div style={{ display: "flex", flexDirection: "column", height: "100%", minWidth: 0 }}>
    <AgentTeachingCoachOverlay {...props.coach} placement="inline" dimBackdrop={false} />
    <div style={{ display: "flex", minHeight: 0, flex: 1 }}>
      <section hidden={layout.rightOverlay} style={{ minWidth: 0, width: layout.centerWidth }}>
        <AgentAdaptiveComposerFooter controls={props.composer.controls} secondary={props.composer.secondary}>
          <AgentIconButton {...props.voice} />
          {props.composer.primary}
        </AgentAdaptiveComposerFooter>
      </section>
      <section style={{ display: "flex", flexDirection: "column", minWidth: 0, width: layout.rightOverlay ? "100%" : layout.rightWidth }}>
        <AgentBrowserTabStrip
          tabs={tabs.map(tab => tab.id === activeTabId ? { ...tab, panelId: panel, tabId: selected } : tab)}
          activeTabId={activeTabId} onSelect={props.selectTab} onClose={props.closeTab} activation="manual"
          actions={layout.rightOverlay && <AgentIconButton {...props.back} />} />
        <div role="tabpanel" aria-labelledby={selected} id={panel}
          style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
          {active.kind === "file" ? <AgentFilePreview key={activeTabId} {...active.file} /> : <>
            <AgentBrowserToolbar {...active.toolbar} />
            <div style={{ minHeight: 0, flex: 1 }}>{active.surface}</div>
          </>}
        </div>
      </section>
    </div>
  </div>;
}
