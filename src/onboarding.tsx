"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { AgentCollapsibleSection } from "./collapsible.js";
import { useOverlayOcclusion } from "./overlay-context.js";

/* -------------------------------------------------------------------------- */
/* Safe URL Helper (Zero <a href> Host Safety)                                */
/* -------------------------------------------------------------------------- */

export function isSafeOnboardingUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* 1. Smart DCC Auto-Discovery, Custom Studio Rules & Global Discovery Prompt */
/* -------------------------------------------------------------------------- */

export type AgentDccDiscoveryStatus = "running" | "mcp_ready" | "installed" | "missing";

export interface AgentDiscoveredDcc {
  id: string;
  app: string;
  displayName: string;
  version?: string | null;
  status: AgentDccDiscoveryStatus;
  /** How this instance was detected: standard path, running live process, or custom studio rule. */
  detectionSource?: "live_process" | "standard_path" | "studio_rule" | "prompt_inferred" | (string & {});
  executablePath?: string | null;
  processId?: number | null;
  windowTitle?: string | null;
  mcpEndpoint?: string | null;
  downloadUrl?: string | null;
}

export type AgentDiscoveryRuleKind = "command" | "process_pattern" | "launcher_path" | "env_var";

export interface AgentStudioDiscoveryRule {
  id: string;
  name: string;
  dccApp: string;
  kind: AgentDiscoveryRuleKind;
  /** Shell command (e.g. "rez-env maya-2025 -- which mayapy"), regex pattern, env var name, or launcher path. */
  value: string;
  enabled?: boolean;
  lastResult?: string | null;
}

export interface AgentDccDiscoveryPolicy {
  autoDetectRunningProcesses: boolean;
  autoDetectInstalledApps: boolean;
  customRules: readonly AgentStudioDiscoveryRule[];
  /** Natural-language / structured studio prompt explaining how non-standard DCCs are launched when default probes miss. */
  globalDiscoveryPrompt: string;
}

export interface AgentDccDiscoveryLabels {
  heading: string;
  subtitle: string;
  rescanAction: string;
  liveRunningHeading: string;
  installedHeading: string;
  configureMcpAction: string;
  mcpReadyBadge: string;
  runningBadge: string;
  installedBadge: string;
  missingBadge: string;
  downloadAction: string;
  customRulesHeading: string;
  customRulesHint: string;
  addRuleAction: string;
  testRuleAction: string;
  removeRuleAction: string;
  ruleNamePlaceholder: string;
  ruleAppPlaceholder: string;
  ruleValuePlaceholder: string;
  globalPromptHeading: string;
  globalPromptHint: string;
  globalPromptPlaceholder: string;
  savePolicyAction: string;
  savedNotice: string;
}

export const DEFAULT_DCC_DISCOVERY_LABELS: AgentDccDiscoveryLabels = {
  heading: "DCC Auto-Discovery & MCP Setup",
  subtitle: "Automatically detect running or newly installed DCC software, configure local MCP in one click, or define studio launcher rules.",
  rescanAction: "Re-scan",
  liveRunningHeading: "Running Processes Detected",
  installedHeading: "Installed & Supported DCC Software",
  configureMcpAction: "Configure MCP",
  mcpReadyBadge: "MCP Ready",
  runningBadge: "Running",
  installedBadge: "Installed",
  missingBadge: "Not Detected",
  downloadAction: "Official Download",
  customRulesHeading: "Studio Custom Discovery Rules",
  customRulesHint: "For Rez, ShotGrid Toolkit, or custom studio wrappers that install DCCs outside default paths.",
  addRuleAction: "Add rule",
  testRuleAction: "Test",
  removeRuleAction: "Remove",
  ruleNamePlaceholder: "Rule name (e.g. Rez Maya 2025)",
  ruleAppPlaceholder: "DCC app (e.g. maya)",
  ruleValuePlaceholder: "Command, process regex, env var, or launcher path",
  globalPromptHeading: "Global DCC Discovery Prompt (Fallback)",
  globalPromptHint: "Tell the agent how your studio launches or locates DCC apps when standard detection misses.",
  globalPromptPlaceholder: "Example: Our studio launches Maya via 'studio-launch --show $SHOW --dcc maya'. Check live maya.exe windows first, or run 'rez-which maya' to locate the active environment.",
  savePolicyAction: "Save discovery policy",
  savedNotice: "Saved",
};

const STUDIO_PROMPT_PRESETS: ReadonlyArray<{ id: string; label: string; prompt: string }> = [
  {
    id: "rez",
    label: "Rez Pipeline",
    prompt:
      "When default paths miss a DCC, query active Rez packages via `rez-env <dcc> -- which <exe>` and inspect running processes matching the studio window title before asking the artist.",
  },
  {
    id: "live-process",
    label: "Live Process First",
    prompt:
      "Prefer attaching to already-running DCC processes (Maya, Blender, Houdini, 3ds Max, Unreal, Nuke) by inspecting process command lines and active window titles rather than launching a second copy.",
  },
  {
    id: "launcher",
    label: "Studio Launcher Wrapper",
    prompt:
      "Studio DCC software is deployed on shared network mounts via our internal launcher CLI. Use the configured custom launcher rules and verify the MCP bridge port before invoking tools.",
  },
];

export interface AgentDccDiscoveryPanelProps {
  discovered: readonly AgentDiscoveredDcc[];
  policy: AgentDccDiscoveryPolicy;
  scanning?: boolean;
  busyDccId?: string | null;
  onRescan?: () => void | Promise<void>;
  onConfigureMcp?: (dcc: AgentDiscoveredDcc) => void | Promise<void>;
  onOpenUrl?: (url: string) => void;
  onSavePolicy?: (policy: AgentDccDiscoveryPolicy) => void | Promise<void>;
  onTestRule?: (rule: AgentStudioDiscoveryRule) => void | Promise<void>;
  labels?: Partial<AgentDccDiscoveryLabels>;
  className?: string;
}

export function AgentDccDiscoveryPanel({
  discovered,
  policy,
  scanning = false,
  busyDccId = null,
  onRescan,
  onConfigureMcp,
  onOpenUrl,
  onSavePolicy,
  onTestRule,
  labels: overrides,
  className,
}: AgentDccDiscoveryPanelProps) {
  const L = { ...DEFAULT_DCC_DISCOVERY_LABELS, ...overrides };
  const [autoRunning, setAutoRunning] = useState(policy.autoDetectRunningProcesses);
  const [autoInstalled, setAutoInstalled] = useState(policy.autoDetectInstalledApps);
  const [rules, setRules] = useState<AgentStudioDiscoveryRule[]>([...policy.customRules]);
  const [globalPrompt, setGlobalPrompt] = useState(policy.globalDiscoveryPrompt);
  const [savedFlag, setSavedFlag] = useState(false);

  const [ruleName, setRuleName] = useState("");
  const [ruleApp, setRuleApp] = useState("maya");
  const [ruleKind, setRuleKind] = useState<AgentDiscoveryRuleKind>("command");
  const [ruleValue, setRuleValue] = useState("");

  useEffect(() => {
    setAutoRunning(policy.autoDetectRunningProcesses);
    setAutoInstalled(policy.autoDetectInstalledApps);
    setRules([...policy.customRules]);
    setGlobalPrompt(policy.globalDiscoveryPrompt);
  }, [policy]);

  const runningApps = useMemo(
    () => discovered.filter((d) => d.status === "running" || d.detectionSource === "live_process"),
    [discovered],
  );
  const otherApps = useMemo(
    () => discovered.filter((d) => d.status !== "running" && d.detectionSource !== "live_process"),
    [discovered],
  );

  const handleAddRule = (e: FormEvent) => {
    e.preventDefault();
    if (!ruleValue.trim()) return;
    const nextRule: AgentStudioDiscoveryRule = {
      id: `rule-${Date.now()}-${rules.length + 1}`,
      name: ruleName.trim() || `${ruleApp} ${ruleKind}`,
      dccApp: ruleApp.trim().toLowerCase() || "custom",
      kind: ruleKind,
      value: ruleValue.trim(),
      enabled: true,
    };
    const nextRules = [...rules, nextRule];
    setRules(nextRules);
    setRuleName("");
    setRuleValue("");
    setSavedFlag(false);
    void onSavePolicy?.({
      autoDetectRunningProcesses: autoRunning,
      autoDetectInstalledApps: autoInstalled,
      customRules: nextRules,
      globalDiscoveryPrompt: globalPrompt,
    });
  };

  const handleRemoveRule = (id: string) => {
    const nextRules = rules.filter((r) => r.id !== id);
    setRules(nextRules);
    setSavedFlag(false);
    void onSavePolicy?.({
      autoDetectRunningProcesses: autoRunning,
      autoDetectInstalledApps: autoInstalled,
      customRules: nextRules,
      globalDiscoveryPrompt: globalPrompt,
    });
  };

  const handleSave = async () => {
    await onSavePolicy?.({
      autoDetectRunningProcesses: autoRunning,
      autoDetectInstalledApps: autoInstalled,
      customRules: rules,
      globalDiscoveryPrompt: globalPrompt,
    });
    setSavedFlag(true);
  };

  const renderDccRow = (dcc: AgentDiscoveredDcc) => {
    const statusLabel =
      dcc.status === "mcp_ready"
        ? L.mcpReadyBadge
        : dcc.status === "running"
          ? L.runningBadge
          : dcc.status === "installed"
            ? L.installedBadge
            : L.missingBadge;

    return (
      <div key={dcc.id} className="av-agent-onb-row" data-dcc-id={dcc.id} data-status={dcc.status}>
        <div className="av-agent-onb-row-main">
          <div className="av-agent-onb-row-title">
            <span className="av-agent-onb-dot" data-state={dcc.status} aria-hidden="true" />
            <span>
              {dcc.displayName}
              {dcc.version ? ` ${dcc.version}` : ""}
            </span>
            <span
              className="av-agent-onb-badge"
              data-tone={dcc.status === "mcp_ready" || dcc.status === "running" ? "live" : undefined}
              title={statusLabel}
            >
              {statusLabel}
            </span>
            {dcc.detectionSource && (
              <span
                className="av-agent-onb-badge"
                data-icon="true"
                title={dcc.detectionSource}
              >
                {dcc.detectionSource === "live_process" ? (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                  </svg>
                ) : dcc.detectionSource === "studio_rule" ? (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="4 17 10 11 4 5" />
                    <line x1="12" y1="19" x2="20" y2="19" />
                  </svg>
                ) : (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 7V5a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
                  </svg>
                )}
                <span className="av-sr-only">{dcc.detectionSource}</span>
              </span>
            )}
          </div>
          <div className="av-agent-onb-row-meta">
            {[
              dcc.windowTitle,
              dcc.processId ? `PID ${dcc.processId}` : null,
              dcc.mcpEndpoint,
              dcc.executablePath,
            ]
              .filter(Boolean)
              .join(" · ") || dcc.app}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flex: "none" }}>
          {dcc.status !== "missing" && dcc.status !== "mcp_ready" && onConfigureMcp && (
            <button
              type="button"
              className="av-agent-onb-btn"
              data-primary="true"
              data-compact="true"
              data-testid={`btn-configure-mcp-${dcc.id}`}
              disabled={busyDccId === dcc.id}
              onClick={() => void onConfigureMcp(dcc)}
            >
              {L.configureMcpAction}
            </button>
          )}
          {dcc.status === "missing" && isSafeOnboardingUrl(dcc.downloadUrl) && onOpenUrl && (
            <button
              type="button"
              role="link"
              className="av-agent-onb-btn"
              data-compact="true"
              onClick={() => onOpenUrl(dcc.downloadUrl!)}
            >
              {L.downloadAction} ↗
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <section
      className={`av-agent-onb-panel${className ? ` ${className}` : ""}`}
      data-testid="agent-dcc-discovery-panel"
    >
      <div className="av-agent-onb-section">
        <div className="av-agent-onb-section-head">
          <div>
            <h3 className="av-agent-onb-section-title">{L.heading}</h3>
            <p className="av-agent-onb-subtitle" style={{ marginTop: "0.15rem" }}>
              {L.subtitle}
            </p>
          </div>
          {onRescan && (
            <button
              type="button"
              className="av-agent-onb-btn"
              data-compact="true"
              data-testid="btn-rescan-dcc"
              disabled={scanning}
              onClick={() => void onRescan()}
            >
              {L.rescanAction}
            </button>
          )}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", fontSize: "0.78rem" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={autoRunning}
              onChange={(e) => {
                setAutoRunning(e.target.checked);
                setSavedFlag(false);
              }}
            />
            <span>Auto-detect live running DCC processes</span>
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={autoInstalled}
              onChange={(e) => {
                setAutoInstalled(e.target.checked);
                setSavedFlag(false);
              }}
            />
            <span>Auto-detect newly installed software</span>
          </label>
        </div>

        {runningApps.length > 0 && (
          <div className="av-agent-onb-section">
            <div style={{ fontSize: "0.74rem", fontWeight: 600, color: "var(--av-agent-success, #34d399)" }}>
              {L.liveRunningHeading} ({runningApps.length})
            </div>
            {runningApps.map(renderDccRow)}
          </div>
        )}

        {otherApps.length > 0 && (
          <div className="av-agent-onb-section">
            <div style={{ fontSize: "0.74rem", fontWeight: 600, color: "var(--av-agent-muted, #9a9aa4)" }}>
              {L.installedHeading} ({otherApps.length})
            </div>
            {otherApps.map(renderDccRow)}
          </div>
        )}
      </div>

      {/* Custom Studio Discovery Rules (Collapsible) */}
      <div style={{ marginTop: "0.85rem" }}>
        <AgentCollapsibleSection
          testId="discovery-rules-collapsible"
          title={L.customRulesHeading}
          count={rules.length}
          defaultOpen
          icon={
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="4 17 10 11 4 5" />
              <line x1="12" y1="19" x2="20" y2="19" />
            </svg>
          }
        >
          <p className="av-agent-onb-subtitle" style={{ marginTop: 0 }}>
            {L.customRulesHint}
          </p>

          {rules.map((rule) => (
            <div key={rule.id} className="av-agent-onb-row" data-rule-id={rule.id}>
              <div className="av-agent-onb-row-main">
                <div className="av-agent-onb-row-title">
                  <span>{rule.name}</span>
                  <span className="av-agent-onb-badge">{rule.dccApp}</span>
                  <span className="av-agent-onb-badge">{rule.kind}</span>
                </div>
                <div className="av-agent-onb-row-meta">
                  {rule.value}
                  {rule.lastResult ? ` -> ${rule.lastResult}` : ""}
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.3rem", flex: "none" }}>
                {onTestRule && (
                  <button
                    type="button"
                    className="av-agent-onb-btn"
                    data-compact="true"
                    data-icon="true"
                    aria-label={L.testRuleAction}
                    title={L.testRuleAction}
                    onClick={() => void onTestRule(rule)}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polygon points="6 4 20 12 6 20 6 4" />
                    </svg>
                    <span className="av-sr-only">{L.testRuleAction}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="av-agent-onb-btn"
                  data-compact="true"
                  data-ghost="true"
                  data-icon="true"
                  aria-label={L.removeRuleAction}
                  title={L.removeRuleAction}
                  onClick={() => handleRemoveRule(rule.id)}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
                  </svg>
                  <span className="av-sr-only">{L.removeRuleAction}</span>
                </button>
              </div>
            </div>
          ))}

          <form
            data-testid="add-discovery-rule-form"
            onSubmit={handleAddRule}
            style={{ display: "grid", gridTemplateColumns: "1fr 7rem 8.5rem", gap: "0.45rem" }}
          >
            <input
              className="av-agent-onb-input"
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              placeholder={L.ruleNamePlaceholder}
            />
            <input
              className="av-agent-onb-input"
              value={ruleApp}
              onChange={(e) => setRuleApp(e.target.value)}
              placeholder={L.ruleAppPlaceholder}
            />
            <select
              className="av-agent-onb-select"
              value={ruleKind}
              onChange={(e) => setRuleKind(e.target.value as AgentDiscoveryRuleKind)}
            >
              <option value="command">command</option>
              <option value="process_pattern">process_pattern</option>
              <option value="launcher_path">launcher_path</option>
              <option value="env_var">env_var</option>
            </select>
            <input
              className="av-agent-onb-input"
              style={{ gridColumn: "1 / 3" }}
              value={ruleValue}
              onChange={(e) => setRuleValue(e.target.value)}
              placeholder={L.ruleValuePlaceholder}
            />
            <button type="submit" className="av-agent-onb-btn" data-compact="true">
              + {L.addRuleAction}
            </button>
          </form>
        </AgentCollapsibleSection>
      </div>

      {/* Global DCC Discovery Prompt Fallback (Collapsible) */}
      <div style={{ marginTop: "0.75rem" }}>
        <AgentCollapsibleSection
          testId="discovery-prompt-collapsible"
          title={L.globalPromptHeading}
          defaultOpen
          icon={
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
            </svg>
          }
          actions={
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem" }}>
              {STUDIO_PROMPT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="av-agent-onb-step-pill"
                  onClick={() => {
                    setGlobalPrompt(preset.prompt);
                    setSavedFlag(false);
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          }
        >
          <p className="av-agent-onb-subtitle" style={{ marginTop: 0 }}>
            {L.globalPromptHint}
          </p>

          <textarea
            data-testid="global-dcc-discovery-prompt"
            className="av-agent-onb-textarea"
            rows={3}
            value={globalPrompt}
            onChange={(e) => {
              setGlobalPrompt(e.target.value);
              setSavedFlag(false);
            }}
            placeholder={L.globalPromptPlaceholder}
          />

          {onSavePolicy && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "0.6rem" }}>
              {savedFlag && (
                <span style={{ fontSize: "0.74rem", color: "var(--av-agent-success, #34d399)" }}>
                  {L.savedNotice}
                </span>
              )}
              <button
                type="button"
                className="av-agent-onb-btn"
                data-primary="true"
                data-compact="true"
                data-testid="btn-save-discovery-policy"
                onClick={() => void handleSave()}
              >
                {L.savePolicyAction}
              </button>
            </div>
          )}
        </AgentCollapsibleSection>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentOnboardingWizard (4-Step Orca-Grade Matte Stage Modal)             */
/* -------------------------------------------------------------------------- */

export interface AgentWorkspaceModeOption {
  id: string;
  title: string;
  description: string;
  badge?: string;
}

export interface AgentPlatformReadiness {
  id: string;
  displayName: string;
  available: boolean;
  discoveredSessionCount?: number;
  downloadUrl?: string | null;
}

export interface AgentStarterPrompt {
  id: string;
  title: string;
  prompt: string;
  tag?: string;
}

export interface AgentOnboardingCompletion {
  workspaceModeId: string;
  autoAggregateExternalThreads: boolean;
  approvalPolicy: "cautious" | "trusted";
  enableComputerUse: boolean;
  selectedStarterPrompt?: string;
}

export interface AgentOnboardingWizardProps {
  open: boolean;
  workspaceModes: readonly AgentWorkspaceModeOption[];
  selectedWorkspaceModeId?: string;
  onSelectWorkspaceMode?: (id: string) => void;
  /** Optional host slot inside Step 1 for instant theme / skin / companion preview. */
  appearanceSlot?: ReactNode;
  discoveredDccs?: readonly AgentDiscoveredDcc[];
  discoveryPolicy?: AgentDccDiscoveryPolicy;
  onRescanDccs?: () => void | Promise<void>;
  onConfigureDccMcp?: (dcc: AgentDiscoveredDcc) => void | Promise<void>;
  onSaveDiscoveryPolicy?: (policy: AgentDccDiscoveryPolicy) => void | Promise<void>;
  onTestDiscoveryRule?: (rule: AgentStudioDiscoveryRule) => void | Promise<void>;
  platforms?: readonly AgentPlatformReadiness[];
  starterPrompts?: readonly AgentStarterPrompt[];
  onOpenUrl?: (url: string) => void;
  onDefer?: () => void;
  onComplete: (result: AgentOnboardingCompletion) => void;
}

const DEFAULT_POLICY: AgentDccDiscoveryPolicy = {
  autoDetectRunningProcesses: true,
  autoDetectInstalledApps: true,
  customRules: [],
  globalDiscoveryPrompt: "",
};

export function AgentOnboardingWizard({
  open,
  workspaceModes,
  selectedWorkspaceModeId,
  onSelectWorkspaceMode,
  appearanceSlot,
  discoveredDccs = [],
  discoveryPolicy = DEFAULT_POLICY,
  onRescanDccs,
  onConfigureDccMcp,
  onSaveDiscoveryPolicy,
  onTestDiscoveryRule,
  platforms = [],
  starterPrompts = [],
  onOpenUrl,
  onDefer,
  onComplete,
}: AgentOnboardingWizardProps) {
  useOverlayOcclusion(open);

  const [step, setStep] = useState(0);
  const [modeId, setModeId] = useState(selectedWorkspaceModeId ?? workspaceModes[0]?.id ?? "minimal");
  const [autoAggregate, setAutoAggregate] = useState(true);
  const [approvalPolicy, setApprovalPolicy] = useState<"cautious" | "trusted">("cautious");
  const [enableCua, setEnableCua] = useState(false);

  useEffect(() => {
    if (selectedWorkspaceModeId) setModeId(selectedWorkspaceModeId);
  }, [selectedWorkspaceModeId]);

  const stepLabels = ["1. Workspace", "2. DCC & MCP", "3. Agents", "4. Ready"];

  const finish = (starterPrompt?: string) => {
    onComplete({
      workspaceModeId: modeId,
      autoAggregateExternalThreads: autoAggregate,
      approvalPolicy,
      enableComputerUse: enableCua,
      selectedStarterPrompt: starterPrompt,
    });
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (step < 3) setStep((s) => s + 1);
        else finish();
      } else if (e.key === "Escape" && onDefer) {
        onDefer();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step, modeId, autoAggregate, approvalPolicy, enableCua, onDefer]);

  if (!open) return null;

  return (
    <div className="av-agent-onb-backdrop" role="dialog" aria-modal="true" aria-label="Setup Wizard" data-testid="agent-onboarding-wizard">
      <div className="av-agent-onb-modal">
        <header className="av-agent-onb-head">
          <div>
            <h2 className="av-agent-onb-title">
              {step === 0 && "Choose how you work with agents"}
              {step === 1 && "Connect local & studio DCC tools"}
              {step === 2 && "Aggregate multi-agent threads"}
              {step === 3 && "Safety defaults & first run"}
            </h2>
            <p className="av-agent-onb-subtitle">
              {step === 0 && "Switch modes or themes anytime in Settings."}
              {step === 1 && "One-click MCP setup with live process & studio launcher discovery."}
              {step === 2 && "Read-only session discovery across local runtimes; missing tools link to official downloads."}
              {step === 3 && "High-risk writes require explicit confirmation by default."}
            </p>
          </div>
          <nav className="av-agent-onb-steps" aria-label="Onboarding steps">
            {stepLabels.map((label, idx) => (
              <button
                key={label}
                type="button"
                className="av-agent-onb-step-pill"
                data-active={step === idx}
                data-done={idx < step}
                onClick={() => setStep(idx)}
              >
                {label}
              </button>
            ))}
          </nav>
        </header>

        <div className="av-agent-onb-body">
          {step === 0 && (
            <>
              <div className="av-agent-onb-grid">
                {workspaceModes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="av-agent-onb-card"
                    data-mode-id={m.id}
                    data-selected={modeId === m.id}
                    onClick={() => {
                      setModeId(m.id);
                      onSelectWorkspaceMode?.(m.id);
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
                      <strong>{m.title}</strong>
                      {m.badge && <span className="av-agent-onb-badge" data-tone="new">{m.badge}</span>}
                    </div>
                    <span style={{ fontSize: "0.76rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                      {m.description}
                    </span>
                  </button>
                ))}
              </div>
              {appearanceSlot}
            </>
          )}

          {step === 1 && (
            <AgentDccDiscoveryPanel
              discovered={discoveredDccs}
              policy={discoveryPolicy}
              onRescan={onRescanDccs}
              onConfigureMcp={onConfigureDccMcp}
              onOpenUrl={onOpenUrl}
              onSavePolicy={onSaveDiscoveryPolicy}
              onTestRule={onTestDiscoveryRule}
            />
          )}

          {step === 2 && (
            <div className="av-agent-onb-section">
              <label className="av-agent-onb-row" style={{ cursor: "pointer" }}>
                <span className="av-agent-onb-row-main">
                  <strong style={{ display: "block", fontSize: "0.82rem" }}>
                    Auto-aggregate multi-agent threads by Project & Worktree
                  </strong>
                  <span style={{ fontSize: "0.75rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                    Show sessions from Codex, Claude Code, WorkBuddy, Antigravity, and custom runtimes in one sidebar without modifying source files.
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={autoAggregate}
                  onChange={(e) => setAutoAggregate(e.target.checked)}
                />
              </label>

              {platforms.map((p) => (
                <div key={p.id} className="av-agent-onb-row" data-platform-id={p.id}>
                  <div className="av-agent-onb-row-main">
                    <div className="av-agent-onb-row-title">
                      <span
                        className="av-agent-onb-dot"
                        data-state={p.available ? "running" : "missing"}
                        aria-hidden="true"
                      />
                      <span>{p.displayName}</span>
                      {typeof p.discoveredSessionCount === "number" && (
                        <span className="av-agent-onb-badge">{p.discoveredSessionCount} threads</span>
                      )}
                    </div>
                  </div>
                  {!p.available && isSafeOnboardingUrl(p.downloadUrl) && onOpenUrl && (
                    <button
                      type="button"
                      role="link"
                      className="av-agent-onb-btn"
                      data-compact="true"
                      onClick={() => onOpenUrl(p.downloadUrl!)}
                    >
                      Official Download ↗
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="av-agent-onb-section">
              <div className="av-agent-onb-grid">
                <button
                  type="button"
                  className="av-agent-onb-card"
                  data-selected={approvalPolicy === "cautious"}
                  onClick={() => setApprovalPolicy("cautious")}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <strong>Cautious Confirm</strong>
                    <span className="av-agent-onb-badge" data-tone="live">Recommended</span>
                  </div>
                  <span style={{ fontSize: "0.76rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                    Ask before destructive file writes, external tracker updates, or GUI actions.
                  </span>
                </button>
                <button
                  type="button"
                  className="av-agent-onb-card"
                  data-selected={approvalPolicy === "trusted"}
                  onClick={() => setApprovalPolicy("trusted")}
                >
                  <strong>Trusted Auto</strong>
                  <span style={{ fontSize: "0.76rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                    Auto-approve low-risk workspace tools while keeping external side effects guarded.
                  </span>
                </button>
              </div>

              <label className="av-agent-onb-row" style={{ cursor: "pointer" }}>
                <span className="av-agent-onb-row-main">
                  <strong style={{ display: "block", fontSize: "0.82rem" }}>
                    Enable Desktop UI Automation (CUA)
                  </strong>
                  <span style={{ fontSize: "0.75rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                    Off by default. Allow scoped window control when typed MCP tools cannot reach a dialog.
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={enableCua}
                  onChange={(e) => setEnableCua(e.target.checked)}
                />
              </label>

              {starterPrompts.length > 0 && (
                <div className="av-agent-onb-section">
                  <h4 className="av-agent-onb-section-title">Quick Try-It Tasks</h4>
                  <div className="av-agent-onb-grid">
                    {starterPrompts.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        className="av-agent-onb-card"
                        onClick={() => finish(sp.prompt)}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong>{sp.title}</strong>
                          {sp.tag && <span className="av-agent-onb-badge">{sp.tag}</span>}
                        </div>
                        <span style={{ fontSize: "0.74rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                          {sp.prompt}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <footer className="av-agent-onb-foot">
          <div>
            {onDefer && (
              <button type="button" className="av-agent-onb-btn" data-ghost="true" onClick={onDefer}>
                Set up later
              </button>
            )}
          </div>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {step > 0 && (
              <button type="button" className="av-agent-onb-btn" onClick={() => setStep((s) => s - 1)}>
                Back
              </button>
            )}
            {step < 3 ? (
              <button
                type="button"
                className="av-agent-onb-btn"
                data-primary="true"
                data-testid="btn-onboarding-next"
                onClick={() => setStep((s) => s + 1)}
              >
                <span>Continue</span>
                <span className="av-agent-onb-kbd">Ctrl ↵</span>
              </button>
            ) : (
              <button
                type="button"
                className="av-agent-onb-btn"
                data-primary="true"
                data-testid="btn-onboarding-finish"
                onClick={() => finish()}
              >
                <span>Enter Workspace</span>
                <span className="av-agent-onb-kbd">Ctrl ↵</span>
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentWhatsNewModal (Master-Detail + Markdown Dual-View Showcase)        */
/* -------------------------------------------------------------------------- */

export interface AgentWhatsNewHighlight {
  id: string;
  category: string;
  title: string;
  badge?: "NEW" | "UPGRADED" | "FASTER" | "BETA" | (string & {});
  summary: string;
  bullets: readonly string[];
  ctaLabel?: string;
  requiresAvailable?: boolean;
  downloadUrl?: string | null;
}

export interface AgentWhatsNewRelease {
  version: string;
  date?: string;
  highlights: readonly AgentWhatsNewHighlight[];
  changelogMarkdown?: string;
}

export interface AgentWhatsNewModalProps {
  open: boolean;
  releases: readonly AgentWhatsNewRelease[];
  onTryHighlight?: (highlight: AgentWhatsNewHighlight, version: string) => void;
  onOpenUrl?: (url: string) => void;
  onClose: () => void;
}

export function AgentWhatsNewModal({
  open,
  releases,
  onTryHighlight,
  onOpenUrl,
  onClose,
}: AgentWhatsNewModalProps) {
  useOverlayOcclusion(open);

  const [versionIdx, setVersionIdx] = useState(0);
  const [viewMode, setViewMode] = useState<"highlights" | "changelog">("highlights");
  const [selectedHighlightIdx, setSelectedHighlightIdx] = useState(0);

  const release = releases[versionIdx] ?? releases[0];
  const highlights = release?.highlights ?? [];
  const activeHighlight = highlights[selectedHighlightIdx] ?? highlights[0] ?? null;

  useEffect(() => {
    setSelectedHighlightIdx(0);
    if (release && release.highlights.length === 0 && release.changelogMarkdown) {
      setViewMode("changelog");
    }
  }, [versionIdx, release]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (viewMode === "highlights" && highlights.length > 0) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setSelectedHighlightIdx((i) => Math.min(highlights.length - 1, i + 1));
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          setSelectedHighlightIdx((i) => Math.max(0, i - 1));
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, viewMode, highlights.length, onClose]);

  if (!open || !release) return null;

  return (
    <div className="av-agent-onb-backdrop" role="dialog" aria-modal="true" aria-label="What's New" data-testid="agent-whats-new-modal">
      <div className="av-agent-onb-modal">
        <header className="av-agent-onb-head">
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
            <h2 className="av-agent-onb-title">What&apos;s New</h2>
            <select
              className="av-agent-onb-select"
              style={{ width: "auto" }}
              aria-label="Release version"
              value={versionIdx}
              onChange={(e) => setVersionIdx(Number(e.target.value))}
            >
              {releases.map((rel, idx) => (
                <option key={rel.version} value={idx}>
                  v{rel.version}
                  {idx === 0 ? " · Latest" : ""}
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            {highlights.length > 0 && (
              <button
                type="button"
                className="av-agent-onb-step-pill"
                data-active={viewMode === "highlights"}
                onClick={() => setViewMode("highlights")}
              >
                Highlights
              </button>
            )}
            {release.changelogMarkdown && (
              <button
                type="button"
                className="av-agent-onb-step-pill"
                data-active={viewMode === "changelog"}
                onClick={() => setViewMode("changelog")}
              >
                Changelog
              </button>
            )}
            <button type="button" className="av-agent-onb-btn" data-compact="true" data-ghost="true" onClick={onClose} aria-label="Close">
              ×
            </button>
          </div>
        </header>

        <div className="av-agent-onb-body">
          {viewMode === "changelog" || !activeHighlight ? (
            <pre className="av-agent-onb-code" data-testid="whats-new-changelog">
              {release.changelogMarkdown || "No release notes available."}
            </pre>
          ) : (
            <div className="av-agent-whatsnew-split">
              <div className="av-agent-whatsnew-list" role="listbox" aria-label="Release highlights">
                {highlights.map((h, idx) => (
                  <button
                    key={h.id}
                    type="button"
                    role="option"
                    aria-selected={idx === selectedHighlightIdx}
                    className="av-agent-whatsnew-item"
                    data-active={idx === selectedHighlightIdx}
                    onClick={() => setSelectedHighlightIdx(idx)}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.4rem" }}>
                      <span style={{ fontSize: "0.66rem", textTransform: "uppercase", color: "var(--av-agent-muted, #9a9aa4)" }}>
                        {h.category}
                      </span>
                      {h.badge && <span className="av-agent-onb-badge" data-tone="new">{h.badge}</span>}
                    </div>
                    <strong style={{ fontSize: "0.82rem" }}>{h.title}</strong>
                  </button>
                ))}
              </div>

              <div className="av-agent-whatsnew-detail">
                <div>
                  <span className="av-agent-onb-badge" data-tone="new">
                    {activeHighlight.category}
                  </span>
                  <h3 style={{ margin: "0.45rem 0 0.25rem", fontSize: "1.1rem" }}>
                    {activeHighlight.title}
                  </h3>
                  <p style={{ margin: 0, color: "var(--av-agent-muted, #a1a1aa)", fontSize: "0.82rem" }}>
                    {activeHighlight.summary}
                  </p>
                </div>

                <ul style={{ margin: 0, paddingInlineStart: "1.2rem", display: "grid", gap: "0.35rem", fontSize: "0.8rem" }}>
                  {activeHighlight.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>

                <div style={{ marginTop: "auto", display: "flex", gap: "0.5rem" }}>
                  {activeHighlight.requiresAvailable === false &&
                  isSafeOnboardingUrl(activeHighlight.downloadUrl) &&
                  onOpenUrl ? (
                    <button
                      type="button"
                      role="link"
                      className="av-agent-onb-btn"
                      data-primary="true"
                      onClick={() => onOpenUrl(activeHighlight.downloadUrl!)}
                    >
                      Official Download ↗
                    </button>
                  ) : (
                    onTryHighlight && (
                      <button
                        type="button"
                        className="av-agent-onb-btn"
                        data-primary="true"
                        onClick={() => onTryHighlight(activeHighlight, release.version)}
                      >
                        {activeHighlight.ctaLabel || "Try now →"}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. AgentCoachPopover (Zero-Scrim Anchored Micro-Tour)                      */
/* -------------------------------------------------------------------------- */

export interface AgentCoachStep {
  id: string;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface AgentCoachPopoverProps {
  open: boolean;
  steps: readonly AgentCoachStep[];
  currentIndex: number;
  onChangeIndex: (index: number) => void;
  onDismiss: () => void;
  className?: string;
}

export function AgentCoachPopover({
  open,
  steps,
  currentIndex,
  onChangeIndex,
  onDismiss,
  className,
}: AgentCoachPopoverProps) {
  if (!open || steps.length === 0) return null;
  const idx = Math.max(0, Math.min(steps.length - 1, currentIndex));
  const step = steps[idx];
  const isLast = idx === steps.length - 1;

  return (
    <aside
      role="dialog"
      aria-label={step.title}
      data-testid="agent-coach-popover"
      className={`av-agent-onb-coach${className ? ` ${className}` : ""}`}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div className="av-agent-onb-coach-dots" aria-label={`Step ${idx + 1} of ${steps.length}`}>
          {steps.map((s, i) => (
            <span key={s.id} className="av-agent-onb-coach-dot" data-active={i === idx} />
          ))}
          <span style={{ marginInlineStart: "0.35rem", fontSize: "0.7rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
            {idx + 1}/{steps.length}
          </span>
        </div>
        <button type="button" className="av-agent-onb-btn" data-compact="true" data-ghost="true" onClick={onDismiss} aria-label="Dismiss tour">
          ×
        </button>
      </div>

      <div>
        <strong style={{ display: "block", fontSize: "0.86rem" }}>{step.title}</strong>
        <p style={{ margin: "0.25rem 0 0", fontSize: "0.77rem", color: "var(--av-agent-muted, #a1a1aa)" }}>
          {step.body}
        </p>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.45rem" }}>
        {idx > 0 ? (
          <button type="button" className="av-agent-onb-btn" data-compact="true" data-ghost="true" onClick={() => onChangeIndex(idx - 1)}>
            ← Back
          </button>
        ) : (
          <span />
        )}
        <div style={{ display: "flex", gap: "0.4rem" }}>
          {step.actionLabel && step.onAction && (
            <button
              type="button"
              className="av-agent-onb-btn"
              data-compact="true"
              data-primary="true"
              onClick={() => {
                step.onAction?.();
                if (!isLast) onChangeIndex(idx + 1);
                else onDismiss();
              }}
            >
              {step.actionLabel}
            </button>
          )}
          {!step.actionLabel && (
            <button
              type="button"
              className="av-agent-onb-btn"
              data-compact="true"
              data-primary="true"
              onClick={() => (isLast ? onDismiss() : onChangeIndex(idx + 1))}
            >
              {isLast ? "Done" : "Next →"}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. AgentOnboardingChecklist (Sidebar Hideable + Settings Footer Persistent)*/
/* -------------------------------------------------------------------------- */

export interface AgentChecklistItem {
  id: string;
  label: string;
  completed: boolean;
  actionHint?: string;
}

export interface AgentOnboardingChecklistProps {
  items: readonly AgentChecklistItem[];
  variant?: "sidebar" | "footer-pill" | "card";
  title?: string;
  onSelectItem?: (item: AgentChecklistItem) => void;
  onHide?: () => void;
  onOpenWizard?: () => void;
}

export function AgentOnboardingChecklist({
  items,
  variant = "sidebar",
  title = "Getting Started",
  onSelectItem,
  onHide,
  onOpenWizard,
}: AgentOnboardingChecklistProps) {
  const completedCount = items.filter((i) => i.completed).length;
  const total = items.length;
  const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0;
  const radius = 7;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct / 100);

  const ring = (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" style={{ flex: "none" }}>
      <circle cx="9" cy="9" r={radius} fill="none" stroke="rgb(255 255 255 / 16%)" strokeWidth="2" />
      <circle
        cx="9"
        cy="9"
        r={radius}
        fill="none"
        stroke="var(--av-agent-success, #34d399)"
        strokeWidth="2"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        transform="rotate(-90 9 9)"
      />
    </svg>
  );

  if (variant === "footer-pill") {
    return (
      <button
        type="button"
        className="av-agent-onb-checklist-pill"
        data-testid="onboarding-checklist-footer-pill"
        onClick={onOpenWizard}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", minWidth: 0 }}>
          {ring}
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {title}
          </span>
        </span>
        <span className="av-agent-onb-badge">
          {completedCount}/{total}
        </span>
      </button>
    );
  }

  return (
    <section className="av-agent-onb-checklist" data-testid="onboarding-checklist-card" aria-label={title}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem", fontWeight: 600, fontSize: "0.8rem" }}>
          {ring}
          <span>{title}</span>
          <span className="av-agent-onb-badge">
            {completedCount}/{total}
          </span>
        </span>
        {onHide && (
          <button type="button" className="av-agent-onb-btn" data-compact="true" data-ghost="true" onClick={onHide}>
            Hide
          </button>
        )}
      </div>

      <div style={{ display: "grid", gap: "0.28rem" }}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className="av-agent-onb-row"
            style={{ padding: "0.42rem 0.58rem", cursor: "pointer", textAlign: "start" }}
            data-completed={item.completed}
            onClick={() => onSelectItem?.(item)}
          >
            <span style={{ display: "flex", alignItems: "center", gap: "0.45rem", minWidth: 0, flex: 1 }}>
              <span aria-hidden="true" style={{ color: item.completed ? "var(--av-agent-success, #34d399)" : "var(--av-agent-subtle, #7e7e87)" }}>
                {item.completed ? "✓" : "○"}
              </span>
              <span style={{ fontSize: "0.76rem", textDecoration: item.completed ? "line-through" : "none", opacity: item.completed ? 0.65 : 1 }}>
                {item.label}
              </span>
            </span>
            {item.actionHint && !item.completed && (
              <span style={{ fontSize: "0.68rem", color: "var(--av-agent-link, #7cb4ff)" }}>
                {item.actionHint}
              </span>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Studio Silent Deployment, Offline Bundle Builder & Rust Installer Shell */
/* -------------------------------------------------------------------------- */

export type AgentStudioDeployTargetOs = "windows" | "macos" | "linux";

export interface AgentStudioBundleConfig {
  installerBinary: string;
  targetOs: AgentStudioDeployTargetOs;
  scope: "user" | "machine";
  silent: boolean;
  noLaunchAfterInstall: boolean;
  includeAdapters: readonly string[];
  bundleOutputPath: string;
  discoveryPolicyPath?: string;
  cuemeshContextUrl?: string;
  offlineMirrorUrl?: string;
}

/** Deterministic silent CLI deployment snippet generator for Studio IT / Pipeline rollout. */
export function buildSilentInstallCommand(cfg: AgentStudioBundleConfig): string {
  const quote = (v: string) => (/\s/.test(v) ? `"${v}"` : v);
  const args: string[] = [quote(cfg.installerBinary || "dcc-buddy-setup.exe")];
  if (cfg.silent) args.push("--silent");
  args.push(`--scope=${cfg.scope}`);
  if (cfg.bundleOutputPath.trim()) {
    args.push(`--bundle=${quote(cfg.bundleOutputPath.trim())}`);
  }
  if (cfg.discoveryPolicyPath?.trim()) {
    args.push(`--discovery-policy=${quote(cfg.discoveryPolicyPath.trim())}`);
  }
  if (cfg.cuemeshContextUrl?.trim()) {
    args.push(`--cuemesh-url=${quote(cfg.cuemeshContextUrl.trim())}`);
  }
  if (cfg.offlineMirrorUrl?.trim()) {
    args.push(`--offline-mirror=${quote(cfg.offlineMirrorUrl.trim())}`);
  }
  if (cfg.includeAdapters.length > 0) {
    args.push(`--adapters=${cfg.includeAdapters.join(",")}`);
  }
  if (cfg.noLaunchAfterInstall) {
    args.push("--no-launch");
  }
  return args.join(" ");
}

export interface AgentStudioDeployPanelProps {
  availableAdapters: readonly { id: string; label: string }[];
  initialConfig?: Partial<AgentStudioBundleConfig>;
  building?: boolean;
  onBuildBundle?: (config: AgentStudioBundleConfig) => void | Promise<void>;
  onCopyCommand?: (command: string) => void;
  className?: string;
}

export function AgentStudioDeployPanel({
  availableAdapters,
  initialConfig,
  building = false,
  onBuildBundle,
  onCopyCommand,
  className,
}: AgentStudioDeployPanelProps) {
  const [targetOs, setTargetOs] = useState<AgentStudioDeployTargetOs>(
    initialConfig?.targetOs ?? "windows",
  );
  const [scope, setScope] = useState<"user" | "machine">(initialConfig?.scope ?? "machine");
  const [silent, setSilent] = useState(initialConfig?.silent ?? true);
  const [noLaunch, setNoLaunch] = useState(initialConfig?.noLaunchAfterInstall ?? true);
  const [selectedAdapters, setSelectedAdapters] = useState<string[]>(
    initialConfig?.includeAdapters ? [...initialConfig.includeAdapters] : availableAdapters.slice(0, 3).map((a) => a.id),
  );
  const [bundlePath, setBundlePath] = useState(
    initialConfig?.bundleOutputPath ?? "studio-offline-bundle.zip",
  );
  const [policyPath, setPolicyPath] = useState(
    initialConfig?.discoveryPolicyPath ?? "dcc-discovery-policy.json",
  );
  const [cuemeshUrl, setCuemeshUrl] = useState(initialConfig?.cuemeshContextUrl ?? "");

  const installerBinary =
    initialConfig?.installerBinary ??
    (targetOs === "windows"
      ? "dcc-buddy-setup.exe"
      : targetOs === "macos"
        ? "./dcc-buddy-setup-macos"
        : "./dcc-buddy-setup-linux");

  const config: AgentStudioBundleConfig = useMemo(
    () => ({
      installerBinary,
      targetOs,
      scope,
      silent,
      noLaunchAfterInstall: noLaunch,
      includeAdapters: selectedAdapters,
      bundleOutputPath: bundlePath,
      discoveryPolicyPath: policyPath,
      cuemeshContextUrl: cuemeshUrl || undefined,
    }),
    [installerBinary, targetOs, scope, silent, noLaunch, selectedAdapters, bundlePath, policyPath, cuemeshUrl],
  );

  const command = useMemo(() => buildSilentInstallCommand(config), [config]);

  const toggleAdapter = (id: string) => {
    setSelectedAdapters((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <section
      className={`av-agent-onb-panel${className ? ` ${className}` : ""}`}
      data-testid="agent-studio-deploy-panel"
    >
      <div className="av-agent-onb-section">
        <div>
          <h3 className="av-agent-onb-section-title">Studio Silent Deployment & Offline Bundle</h3>
          <p className="av-agent-onb-subtitle" style={{ marginTop: "0.15rem" }}>
            Generate reproducible air-gapped studio bundles and silent CLI install commands embedding your DCC discovery policy.
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
          <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.75rem" }}>
            <span>Target OS</span>
            <select
              className="av-agent-onb-select"
              value={targetOs}
              onChange={(e) => setTargetOs(e.target.value as AgentStudioDeployTargetOs)}
            >
              <option value="windows">Windows (x64 / ARM64)</option>
              <option value="macos">macOS (Universal)</option>
              <option value="linux">Linux (AppImage / Tarball)</option>
            </select>
          </label>
          <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.75rem" }}>
            <span>Install Scope</span>
            <select
              className="av-agent-onb-select"
              value={scope}
              onChange={(e) => setScope(e.target.value as "user" | "machine")}
            >
              <option value="machine">Per-machine (Studio Workstation / GPO)</option>
              <option value="user">Per-user (No Admin Required)</option>
            </select>
          </label>
        </div>

        {availableAdapters.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
            {availableAdapters.map((ad) => {
              const active = selectedAdapters.includes(ad.id);
              return (
                <button
                  key={ad.id}
                  type="button"
                  className="av-agent-onb-step-pill"
                  data-active={active}
                  onClick={() => toggleAdapter(ad.id)}
                >
                  {active ? "✓ " : "+ "}
                  {ad.label}
                </button>
              );
            })}
          </div>
        )}

        <AgentCollapsibleSection
          testId="deploy-advanced-collapsible"
          title="Advanced Paths & Flags"
          defaultOpen={false}
          icon={
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
            </svg>
          }
        >
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.75rem" }}>
              <span>Offline Bundle Path</span>
              <input
                className="av-agent-onb-input"
                value={bundlePath}
                onChange={(e) => setBundlePath(e.target.value)}
              />
            </label>
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.75rem" }}>
              <span>Discovery Policy File</span>
              <input
                className="av-agent-onb-input"
                value={policyPath}
                onChange={(e) => setPolicyPath(e.target.value)}
              />
            </label>
          </div>

          <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.75rem" }}>
            <span>Optional Studio CueMesh Context URL</span>
            <input
              className="av-agent-onb-input"
              value={cuemeshUrl}
              onChange={(e) => setCuemeshUrl(e.target.value)}
              placeholder="https://cuemesh.studio.internal"
            />
          </label>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", fontSize: "0.76rem" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", cursor: "pointer" }}>
              <input type="checkbox" checked={silent} onChange={(e) => setSilent(e.target.checked)} />
              <span>Silent / Unattended (`--silent`)</span>
            </label>
            <label style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", cursor: "pointer" }}>
              <input type="checkbox" checked={noLaunch} onChange={(e) => setNoLaunch(e.target.checked)} />
              <span>Do not launch after install (`--no-launch`)</span>
            </label>
          </div>
        </AgentCollapsibleSection>

        <pre className="av-agent-onb-code" data-testid="silent-install-command">
          {command}
        </pre>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          {onCopyCommand && (
            <button
              type="button"
              className="av-agent-onb-btn"
              data-compact="true"
              onClick={() => onCopyCommand(command)}
            >
              Copy command
            </button>
          )}
          {onBuildBundle && (
            <button
              type="button"
              className="av-agent-onb-btn"
              data-primary="true"
              data-compact="true"
              data-testid="btn-build-studio-bundle"
              disabled={building}
              onClick={() => void onBuildBundle(config)}
            >
              {building ? "Building bundle..." : "Build Studio Bundle"}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. AgentInstallerProgressShell (Reusable Custom Rust Installer UI Shell)   */
/* -------------------------------------------------------------------------- */

export type AgentInstallerPhase = "welcome" | "options" | "installing" | "done" | "error";

export interface AgentInstallerStepStatus {
  id: string;
  label: string;
  status: "pending" | "running" | "done" | "error";
  detail?: string;
}

export interface AgentInstallerProgressShellProps {
  appName: string;
  version: string;
  phase: AgentInstallerPhase;
  progressPercent?: number;
  installDir?: string;
  scope?: "user" | "machine";
  steps?: readonly AgentInstallerStepStatus[];
  logs?: readonly string[];
  errorMessage?: string | null;
  onChangeInstallDir?: (dir: string) => void;
  onChangeScope?: (scope: "user" | "machine") => void;
  onStartInstall?: () => void;
  onRetry?: () => void;
  onLaunch?: () => void;
  onCancel?: () => void;
  className?: string;
}

export function AgentInstallerProgressShell({
  appName,
  version,
  phase,
  progressPercent = 0,
  installDir = "",
  scope = "user",
  steps = [],
  logs = [],
  errorMessage = null,
  onChangeInstallDir,
  onChangeScope,
  onStartInstall,
  onRetry,
  onLaunch,
  onCancel,
  className,
}: AgentInstallerProgressShellProps) {
  const clampedPct = Math.max(0, Math.min(100, Math.round(progressPercent)));

  return (
    <section
      className={`av-agent-inst-shell${className ? ` ${className}` : ""}`}
      data-testid="agent-installer-shell"
      data-phase={phase}
    >
      <header className="av-agent-onb-head">
        <div>
          <h2 className="av-agent-onb-title" style={{ fontSize: "1.15rem" }}>
            {appName} Setup
          </h2>
          <p className="av-agent-onb-subtitle">Version {version}</p>
        </div>
        <span className="av-agent-onb-badge" data-tone={phase === "done" ? "live" : "new"}>
          {phase}
        </span>
      </header>

      <div className="av-agent-onb-body" style={{ padding: "1.15rem 1.5rem" }}>
        {(phase === "welcome" || phase === "options") && (
          <div className="av-agent-onb-section">
            {onChangeScope && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.55rem" }}>
                <button
                  type="button"
                  className="av-agent-onb-card"
                  data-selected={scope === "user"}
                  onClick={() => onChangeScope("user")}
                >
                  <strong>Current User</strong>
                  <span style={{ fontSize: "0.73rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                    Fast install, no administrator elevation needed.
                  </span>
                </button>
                <button
                  type="button"
                  className="av-agent-onb-card"
                  data-selected={scope === "machine"}
                  onClick={() => onChangeScope("machine")}
                >
                  <strong>All Users (Studio)</strong>
                  <span style={{ fontSize: "0.73rem", color: "var(--av-agent-muted, #9a9aa4)" }}>
                    System-wide install for shared workstations.
                  </span>
                </button>
              </div>
            )}
            {onChangeInstallDir && (
              <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.76rem" }}>
                <span>Install directory</span>
                <input
                  className="av-agent-onb-input"
                  value={installDir}
                  onChange={(e) => onChangeInstallDir(e.target.value)}
                />
              </label>
            )}
          </div>
        )}

        {(phase === "installing" || phase === "done" || phase === "error") && (
          <div className="av-agent-onb-section">
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem" }}>
              <span>
                {phase === "done"
                  ? "Installation complete"
                  : phase === "error"
                    ? "Installation interrupted"
                    : "Installing components..."}
              </span>
              <span style={{ fontFamily: "var(--av-agent-font-mono, monospace)" }}>{clampedPct}%</span>
            </div>
            <div className="av-agent-inst-progress-track" role="progressbar" aria-valuenow={clampedPct} aria-valuemin={0} aria-valuemax={100}>
              <div className="av-agent-inst-progress-fill" style={{ width: `${clampedPct}%` }} />
            </div>

            {steps.length > 0 && (
              <div style={{ display: "grid", gap: "0.3rem" }}>
                {steps.map((s) => (
                  <div key={s.id} className="av-agent-onb-row" style={{ padding: "0.45rem 0.65rem" }}>
                    <div className="av-agent-onb-row-main">
                      <div className="av-agent-onb-row-title" style={{ fontSize: "0.76rem" }}>
                        <span
                          className="av-agent-onb-dot"
                          data-state={
                            s.status === "done"
                              ? "mcp_ready"
                              : s.status === "running"
                                ? "installed"
                                : s.status === "error"
                                  ? "missing"
                                  : undefined
                          }
                        />
                        <span>{s.label}</span>
                      </div>
                      {s.detail && <div className="av-agent-onb-row-meta">{s.detail}</div>}
                    </div>
                    <span className="av-agent-onb-badge">{s.status}</span>
                  </div>
                ))}
              </div>
            )}

            {errorMessage && (
              <div role="alert" className="av-agent-onb-row" style={{ borderColor: "var(--av-agent-error, #fca5a5)", color: "var(--av-agent-error, #fca5a5)" }}>
                {errorMessage}
              </div>
            )}

            {logs.length > 0 && (
              <AgentCollapsibleSection
                compact
                defaultOpen={false}
                testId="installer-log-collapsible"
                title="Install log"
                count={logs.length}
                icon={
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="4 17 10 11 4 5" />
                    <line x1="12" y1="19" x2="20" y2="19" />
                  </svg>
                }
              >
                <pre className="av-agent-inst-log">{logs.join("\n")}</pre>
              </AgentCollapsibleSection>
            )}
          </div>
        )}
      </div>

      <footer className="av-agent-onb-foot" style={{ padding: "0.8rem 1.5rem" }}>
        <div>
          {onCancel && phase !== "done" && (
            <button type="button" className="av-agent-onb-btn" data-compact="true" data-ghost="true" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
        <div style={{ display: "flex", gap: "0.45rem" }}>
          {(phase === "welcome" || phase === "options") && onStartInstall && (
            <button
              type="button"
              className="av-agent-onb-btn"
              data-primary="true"
              data-compact="true"
              data-testid="btn-installer-start"
              onClick={onStartInstall}
            >
              Install
            </button>
          )}
          {phase === "error" && onRetry && (
            <button
              type="button"
              className="av-agent-onb-btn"
              data-primary="true"
              data-compact="true"
              onClick={onRetry}
            >
              Retry
            </button>
          )}
          {phase === "done" && onLaunch && (
            <button
              type="button"
              className="av-agent-onb-btn"
              data-primary="true"
              data-compact="true"
              data-testid="btn-installer-launch"
              onClick={onLaunch}
            >
              Launch {appName}
            </button>
          )}
        </div>
      </footer>
    </section>
  );
}
