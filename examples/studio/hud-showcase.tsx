import { useMemo, useState } from "react";
import {
  AgentApprovalCard,
  AgentCompanionMark,
  AgentHeatmapCalendar,
  AgentHudAlertBanner,
  AgentHudDock,
  AgentHudHeldQueue,
  AgentMovingRow,
  AgentPlanApprovalCard,
  AgentQuestionCard,
  AgentSessionTimeline,
  AgentSparkline,
  AgentSpotlightGuide,
  AgentStatPanel,
  AgentStruckText,
  AgentUsageBars,
  AgentUsageBreakdown,
  AgentUsageRing,
  formatCurrency,
  formatTokens,
  useLeavingList,
  type AgentApproval,
  type AgentApprovalDecision,
  type AgentCompanionState,
  type AgentHeatmapDay,
  type AgentHudEdge,
  type AgentPlanApproval,
  type AgentPlanDecision,
  type AgentQuestionRequest,
  type AgentQuestionSubmission,
  type AgentSpotlightStep,
  type AgentTimelineTurn,
} from "../../src/index.js";

interface QueueItem {
  id: string;
  title: string;
  detail: string;
  state: AgentCompanionState;
}

const INITIAL_QUEUE_ITEMS: readonly QueueItem[] = [
  { id: "q-lighting", title: "Shot lighting review", detail: "Sequence 02 · Shot 140", state: "working" },
  { id: "q-handoff", title: "Material handoff", detail: "Look development", state: "resting" },
  { id: "q-approval", title: "Scene change approval", detail: "Maya → Desktop", state: "waiting" },
  { id: "q-intake", title: "Export setup intake", detail: "Multi-step question draft", state: "alert" },
];

const TIMELINE_TURNS: readonly AgentTimelineTurn[] = [
  {
    id: "turn-1",
    title: "Analyze shot 140 lighting budget",
    timestamp: "01:12",
    status: "completed",
    tokens: 14_200,
    durationMs: 3_800,
    branches: [
      { id: "b1", label: "Inspect frame timings", target: "Maya", status: "completed", durationMs: 920 },
      { id: "b2", label: "Run budget check", target: "CLI", status: "completed", durationMs: 640 },
      { id: "b3", label: "Compare shader LODs", target: "Blender", status: "completed", durationMs: 1_150 },
      { id: "b4", label: "Archive diagnostics", target: "Desktop", status: "completed", durationMs: 420 },
    ],
  },
  {
    id: "turn-2",
    title: "Summarize context & prepare plan",
    timestamp: "01:14",
    status: "completed",
    compacted: true,
    tokens: 6_400,
    durationMs: 1_900,
  },
  {
    id: "turn-3",
    title: "Apply camera layout approval",
    timestamp: "01:16",
    status: "waiting",
    tokens: 3_100,
    branches: [
      { id: "b5", label: "Await camera diff", target: "Maya", status: "waiting" },
    ],
  },
];

const HEATMAP_DAYS: readonly AgentHeatmapDay[] = Array.from({ length: 140 }, (_, index) => {
  const date = new Date(Date.UTC(2026, 7, 9 + index));
  const iso = date.toISOString().slice(0, 10);
  const count = (index * 7 + (index % 5) * 3) % 19;
  return {
    date: iso,
    value: count === 0 ? 0 : count * 2_400,
    sessions: count,
    costUsd: count * 0.42,
  };
});

const QUESTION_REQUEST: AgentQuestionRequest = {
  id: "studio-export-intake-001",
  title: "Sequence export setup",
  description: "Draft answers persist as you move between pages or remount.",
  status: "pending",
  questions: [
    {
      id: "format",
      prompt: "Choose interchange format",
      options: [
        { label: "USD", description: "Preserves lookdev layers and variant sets" },
        { label: "FBX", description: "Legacy rigid/skeletal interchange" },
      ],
      allowCustom: true,
      customPlaceholder: "Or specify another format (e.g. Alembic)…",
    },
    {
      id: "passes",
      prompt: "Select render passes",
      multiple: true,
      options: [
        { label: "Beauty", description: "ACEScg primary lighting pass" },
        { label: "Depth", description: "Z-depth utility AOV" },
        { label: "CryptoMatte", description: "Per-object holdout IDs" },
      ],
    },
  ],
};

const GUIDE_STEPS: readonly AgentSpotlightStep[] = [
  { id: "hud", anchor: "hud-dock", title: "Edge HUD Dock", body: "Compact edge strip with opacity breathing glow and cycleable edges." },
  { id: "cards", anchor: "hud-cards", title: "Scoped Interaction Cards", body: "Diff approvals, plan review with IME-safe feedback, and draft-persisted questions." },
  { id: "stats", anchor: "hud-stats", title: "Usage & Observability", body: "Quota rings, stacked bars, heatmap calendar, breakdown, and branching timeline." },
];

export function StudioHudShowcase() {
  const [edge, setEdge] = useState<AgentHudEdge>("top");
  const [hudMode, setHudMode] = useState<"strip" | "expanded">("expanded");
  const [alertText, setAlertText] = useState<string | null>("3/3 frames within 45s budget.");
  const [range, setRange] = useState<"7d" | "30d" | "90d">("30d");
  const [statsPending, setStatsPending] = useState(false);
  const [ringVariant, setRingVariant] = useState<"concentric" | "segmented">("concentric");
  const [barsMode, setBarsMode] = useState<"remaining" | "rate">("remaining");
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  const [guideIndex, setGuideIndex] = useState<number | null>(null);

  function selectRange(next: "7d" | "30d" | "90d") {
    setRange(next);
    setStatsPending(true);
    window.setTimeout(() => setStatsPending(false), 320);
  }

  const [approval, setApproval] = useState<AgentApproval>({
    id: "maya-camera-layout-001",
    title: "Apply camera layout changes?",
    description: "Update the shot camera and save a new scene version.",
    status: "pending",
  });
  const [plan, setPlan] = useState<AgentPlanApproval>({
    id: "plan-lighting-001",
    title: "Batch relight sequence 02",
    plan: "Update key exposure by +0.3 EV on shots 140–148 and validate the 45s frame budget.",
    steps: ["Adjust area key exposure", "Re-render midpoint frames", "Post timing receipt"],
    status: "pending",
  });
  const [planNote, setPlanNote] = useState<string>();
  const [questionStatus, setQuestionStatus] = useState<AgentQuestionRequest["status"]>("pending");
  const [questionSummary, setQuestionSummary] = useState<string>();

  const [queueItems, setQueueItems] = useState<readonly QueueItem[]>(INITIAL_QUEUE_ITEMS);
  const leaving = useLeavingList<QueueItem>((item) => item.id);

  const sparkPoints = useMemo(
    () => (range === "7d" ? [28, 34, 31, 45, 52, 49, 61] : range === "30d" ? [22, 30, 26, 40, 38, 44, 52, 48, 57, 63] : [18, 25, 34, 29, 42, 39, 50, 56, 62, 58, 69, 74]),
    [range],
  );
  const totalCost = range === "7d" ? 18.4 : range === "30d" ? 74.2 : 196.8;
  const totalTokens = range === "7d" ? 420_000 : range === "30d" ? 1_840_000 : 5_120_000;

  function decideApproval(intent: AgentApprovalDecision) {
    setApproval((prev) => ({
      ...prev,
      status: intent.decision === "approve" ? "approved" : "rejected",
    }));
    setAlertText(
      intent.decision === "approve"
        ? `Approved (${intent.scope ?? "once"}): ${intent.approvalId}`
        : `Rejected: ${intent.approvalId}`,
    );
  }

  function decidePlan(intent: AgentPlanDecision) {
    if (intent.decision === "approve") {
      setPlan((prev) => ({ ...prev, status: "approved" }));
      setPlanNote(intent.acceptEdits ? "Approved and accepted edits." : "Approved plan.");
    } else {
      setPlanNote(`Revision requested: ${intent.feedback || "no details provided"}`);
    }
  }

  function submitQuestions(submission: AgentQuestionSubmission) {
    setQuestionStatus("approved");
    setQuestionSummary(
      Object.entries(submission.answers)
        .map(([id, ans]) => `${id}: ${ans.customText ?? ans.selected.join(", ")}`)
        .join(" · "),
    );
  }

  function archiveItem(item: QueueItem) {
    leaving.leave(item, queueItems, () => {
      setQueueItems((prev) => prev.filter((row) => row.id !== item.id));
    });
  }

  function resetDemo() {
    setApproval({
      id: "maya-camera-layout-001",
      title: "Apply camera layout changes?",
      description: "Update the shot camera and save a new scene version.",
      status: "pending",
    });
    setPlan((prev) => ({ ...prev, status: "pending" }));
    setPlanNote(undefined);
    setQuestionStatus("pending");
    setQuestionSummary(undefined);
    setQueueItems(INITIAL_QUEUE_ITEMS);
  }

  const heldItems = [
    { id: "h1", label: "Camera layout approval", detail: approval.status },
    { id: "h2", label: "Lighting plan review", detail: plan.status },
  ];

  return (
    <section className="studio-surface-scroll" aria-label="HUD, Interaction Cards, Usage Meters and Timeline">
      <div className="studio-surface-intro">
        <div>
          <h2>Workbench HUD, Interaction Cards &amp; Observability</h2>
          <p>Host-independent edge dock, diff/plan/question flows, quota rings, heatmaps, moving rows, and branching timeline.</p>
        </div>
        <div className="studio-header-controls">
          <button type="button" className="studio-header-btn" onClick={() => setGuideIndex(0)}>
            Start walkthrough
          </button>
          <button type="button" className="studio-header-btn" onClick={resetDemo}>
            Reset fixtures
          </button>
        </div>
      </div>

      <div data-guide="hud-dock" style={{ display: "grid", gap: ".65rem", marginBottom: "1rem" }}>
        <AgentHudDock
          edge={edge}
          mode={hudMode}
          onModeChange={setHudMode}
          onEdgeChange={setEdge}
          glowTone={approval.status === "pending" ? "warning" : "active"}
          breathing={approval.status === "pending"}
          leadingEnd={<AgentCompanionMark state={approval.status === "pending" ? "waiting" : "working"} size={20} />}
          strip={<span>Shot 140 · {approval.status === "pending" ? "awaiting approval" : "active"}</span>}
          panel={
            <div style={{ display: "grid", gap: ".55rem" }}>
              <AgentHudHeldQueue
                items={heldItems}
                getKey={(item) => item.id}
                renderItem={(item) => (
                  <span><strong>{item.label}</strong> · {item.detail}</span>
                )}
              />
              {alertText && (
                <AgentHudAlertBanner
                  tone={approval.status === "pending" ? "warning" : "active"}
                  title="Lighting budget check"
                  detail={alertText}
                  badge="S02/0140"
                  onDismiss={() => setAlertText(null)}
                />
              )}
            </div>
          }
        />
      </div>

      <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(min(22rem, 100%), 1fr))", alignItems: "start" }}>
        <div data-guide="hud-cards" className="studio-stats-stack">
          <AgentApprovalCard
            approval={approval}
            allowSession
            diff={{ removed: "camera.focalLength = 35", added: "camera.focalLength = 50\nscene.version = 'v08'" }}
            onDecide={decideApproval}
          />
          <AgentPlanApprovalCard approval={plan} onDecide={decidePlan} />
          {planNote && <p className="studio-muted">{planNote}</p>}
          <AgentQuestionCard
            request={{ ...QUESTION_REQUEST, status: questionStatus }}
            onSubmit={submitQuestions}
          />
          {questionSummary && <p className="studio-muted">Submitted: {questionSummary}</p>}
        </div>

        <div data-guide="hud-stats" className="studio-stats-stack">
          <div className="studio-quota-box">
            <button
              type="button"
              className="studio-ring-toggle"
              aria-label="Toggle quota ring mode"
              onClick={() => setRingVariant((prev) => (prev === "concentric" ? "segmented" : "concentric"))}
            >
              <AgentUsageRing
                variant={ringVariant}
                size={68}
                center="68%"
                items={[
                  { id: "tokens", label: "Tokens", percent: 68, color: "var(--av-agent-series-1)" },
                  { id: "cache", label: "Cache", percent: 84, color: "var(--av-agent-series-2)" },
                ]}
              />
            </button>
            <div className="studio-quota-bars">
              <AgentUsageBars
                mode={barsMode}
                onToggleMode={() => setBarsMode((prev) => (prev === "remaining" ? "rate" : "remaining"))}
                items={[
                  { id: "daily", label: "Daily budget", remainingPercent: 62, ratePercent: 38, rateLabel: "18K/h", color: "var(--av-agent-series-1)" },
                  { id: "weekly", label: "Weekly pool", remainingPercent: 78, ratePercent: 22, rateLabel: "9K/h", color: "var(--av-agent-series-2)" },
                ]}
              />
            </div>
          </div>

          <AgentStatPanel
            title="Token usage & spend"
            meta={`${formatTokens(totalTokens)} · ${formatCurrency(totalCost, "USD")}`}
            pending={statsPending}
            actions={
              <div className="studio-range-pills" role="group" aria-label="Time range">
                {(["7d", "30d", "90d"] as const).map((value) => (
                  <button key={value} type="button" aria-pressed={range === value} onClick={() => selectRange(value)}>
                    {value}
                  </button>
                ))}
              </div>
            }
          >
            <AgentSparkline points={sparkPoints} variant="bars" height={44} color="var(--av-agent-series-1)" />
            <AgentUsageBreakdown
              selectedId={selectedModel}
              onSelect={setSelectedModel}
              items={[
                { id: "primary", label: "Primary", value: 62, color: "var(--av-agent-series-1)" },
                { id: "fast", label: "Fast", value: 27, color: "var(--av-agent-series-2)" },
                { id: "local", label: "Local", value: 11, color: "var(--av-agent-series-3)" },
              ]}
            />
          </AgentStatPanel>

          <AgentStatPanel title="Activity heatmap" meta={selectedDay ? `Filtered: ${selectedDay}` : "Click any day to filter"}>
            <AgentHeatmapCalendar days={HEATMAP_DAYS} selectedDate={selectedDay} onSelectDate={setSelectedDay} />
          </AgentStatPanel>

          <AgentStatPanel title="Branching session timeline" meta="Compacted turns & delegation">
            <AgentSessionTimeline turns={TIMELINE_TURNS} maxVisibleBranches={2} />
          </AgentStatPanel>

          <AgentStatPanel title="Motion rows & companion pacing" meta="Click × to run strike → wipe → close">
            <div className="studio-session-list">
              {leaving.shown(queueItems).map((item) => {
                const motion = leaving.of(item.id);
                return (
                  <AgentMovingRow key={item.id} motion={motion} comes={leaving.comes(item.id)} onCame={() => leaving.came(item.id)}>
                    <div className="studio-session-row">
                      <div className="studio-session">
                        <div className="studio-session-title-row">
                          <AgentCompanionMark state={item.state} size={16} />
                          <strong><AgentStruckText motion={motion}>{item.title}</AgentStruckText></strong>
                        </div>
                        <span>{item.detail}</span>
                      </div>
                      <button
                        type="button"
                        className="studio-archive-btn"
                        aria-label={`Archive ${item.title}`}
                        onClick={() => archiveItem(item)}
                      >
                        <svg viewBox="0 0 14 14" width="11" height="11" fill="none" aria-hidden="true">
                          <path d="M4 4l6 6M10 4l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        </svg>
                      </button>
                    </div>
                  </AgentMovingRow>
                );
              })}
            </div>
          </AgentStatPanel>
        </div>
      </div>

      <AgentSpotlightGuide steps={GUIDE_STEPS} activeIndex={guideIndex} onStepChange={setGuideIndex} />
    </section>
  );
}
