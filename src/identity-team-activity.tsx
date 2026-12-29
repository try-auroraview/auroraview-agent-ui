"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import {
  formatTeamActivitySummary,
  summarizeTeamActivity,
  type AgentTeamMemberActivity,
} from "./identity-selector-model.js";

export interface AgentTeamActivityLabels {
  teamActivityHeading?: string;
  openReceiptLabel?: string;
  targetMemberLabel?: string;
  approvalBadgeLabel?: string;
  expandActivityLabel?: string;
  collapseActivityLabel?: string;
  emptyActivityLabel?: string;
  runningLabel?: string;
  waitingLabel?: string;
  blockedLabel?: string;
  approvalCountLabel?: string;
  idleMembersLabel?: string;
}

export interface AgentTeamActivitySummaryProps {
  /** Decorative, non-interactive host avatar; null uses the member initial. */
  renderAvatar?: (member: AgentTeamMemberActivity) => ReactNode;
  members: readonly AgentTeamMemberActivity[];
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  /** Explicit member targeting callback; does not change the main conversation identity. */
  onTargetMember?: (member: AgentTeamMemberActivity) => void;
  onOpenReceipt?: (member: AgentTeamMemberActivity) => void;
  labels?: AgentTeamActivityLabels;
  className?: string;
}

const glyph = {
  running: "M4 3 9 6 4 9Z", waiting: "M4 3v6m4-6v6", idle: "M3 6h6",
  blocked: "M6 3v4m0 2v.25", completed: "m3 6 2 2 4-4",
  approval: "M6 2 10 6 6 10 2 6Z",
  receipt: "M3 2h6v8L7 9l-1 1-1-1-2 1Zm1.5 3h3",
  target: "M6 2v2m0 4v2M2 6h2m4 0h2M4 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
};

function ActivityGlyph({ kind }: { kind: keyof typeof glyph }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 12" width="12" height="12" fill="none">
      <path d={glyph[kind]} stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Compact expandable member activity summary for team conversations inside
 * an existing thread. Targeting a member emits an explicit host callback and
 * never silently changes the main conversation identity.
 */
export function AgentTeamActivitySummary({
  members,
  renderAvatar,
  expanded: controlledExpanded,
  defaultExpanded = false,
  onExpandedChange,
  onTargetMember,
  onOpenReceipt,
  labels,
  className,
}: AgentTeamActivitySummaryProps) {
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(defaultExpanded);
  const panelId = useId();
  const isControlled = controlledExpanded !== undefined;
  const isExpanded = isControlled ? controlledExpanded : uncontrolledExpanded;
  const counts = useMemo(() => summarizeTeamActivity(members), [members]);
  const summaryLine = useMemo(
    () =>
      formatTeamActivitySummary(counts, {
        running: labels?.runningLabel,
        waiting: labels?.waitingLabel,
        blocked: labels?.blockedLabel,
        approval: labels?.approvalCountLabel,
        idle: labels?.idleMembersLabel,
      }),
    [
      counts,
      labels?.runningLabel,
      labels?.waitingLabel,
      labels?.blockedLabel,
      labels?.approvalCountLabel,
      labels?.idleMembersLabel,
    ],
  );

  const toggle = () => {
    const next = !isExpanded;
    if (!isControlled) setUncontrolledExpanded(next);
    onExpandedChange?.(next);
  };

  if (members.length === 0) {
    return (
      <div
        data-slot="team-activity-summary"
        data-empty="true"
        className={className ? `av-id-activity ${className}` : "av-id-activity"}
      >
        <span className="av-id-activity-empty">
          {labels?.emptyActivityLabel ?? "No active team members."}
        </span>
      </div>
    );
  }

  return (
    <section
      aria-label={labels?.teamActivityHeading ?? "Team member activity"}
      data-slot="team-activity-summary"
      data-expanded={isExpanded ? "true" : "false"}
      className={className ? `av-id-activity ${className}` : "av-id-activity"}
    >
      <button
        type="button"
        data-slot="team-activity-toggle"
        aria-expanded={isExpanded}
        aria-controls={panelId}
        aria-label={`${members.length}. ${summaryLine}. ${isExpanded ? (labels?.collapseActivityLabel ?? "Hide details") : (labels?.expandActivityLabel ?? "Show details")}`}
        onClick={toggle}
        className="av-id-activity-toggle"
      >
        <span className="av-id-activity-summary" data-slot="team-activity-counts">
          <span className="av-id-activity-avatars" aria-hidden="true">
            {members.slice(0, 4).map((member) => (
              <span key={member.id} className="av-id-activity-avatar" data-status={member.status}>
                <span className="av-id-activity-avatar-face">
                  {renderAvatar?.(member) ?? (Array.from(member.name.trim())[0]?.toUpperCase() || "?")}
                </span>
                <span className="av-id-activity-avatar-status">
                  <ActivityGlyph kind={member.needsApproval ? "approval" : member.status} />
                </span>
              </span>
            ))}
          </span>
          <span aria-hidden="true">{members.length}</span>
          {counts.approvals > 0 ? (
            <span aria-hidden="true" data-slot="team-activity-approval-count" className="av-id-activity-critical" title={`${counts.approvals} ${labels?.approvalCountLabel ?? "needs approval"}`}>
              <ActivityGlyph kind="approval" />{counts.approvals}
            </span>
          ) : null}
          {counts.blocked > 0 ? (
            <span aria-hidden="true" data-slot="team-activity-blocked-count" className="av-id-activity-critical" title={`${counts.blocked} ${labels?.blockedLabel ?? "blocked"}`}>
              <ActivityGlyph kind="blocked" />{counts.blocked}
            </span>
          ) : null}
        </span>
        <span className="av-id-chevron" aria-hidden="true" data-open={isExpanded ? "true" : "false"}>
          <svg viewBox="0 0 12 12" width="11" height="11" fill="none">
            <path
              d="M3 4.5 6 7.5 9 4.5"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>

      <div id={panelId} hidden={!isExpanded} data-slot="team-activity-details" className="av-id-activity-list">
        {members.map((member) => (
          <div
            key={member.id}
            data-slot="team-activity-row"
            data-member-id={member.id}
            data-status={member.status}
            className="av-id-activity-row"
          >
            <span className="av-id-activity-main">
              <span className="av-id-activity-name">{member.name}</span>
              {member.taskSummary ? (
                <span className="av-id-activity-task">{member.taskSummary}</span>
              ) : null}
            </span>
            <span className="av-id-activity-actions">
              {member.needsApproval ? (
                <span className="av-id-approval-badge" data-slot="team-activity-approval">
                  {labels?.approvalBadgeLabel ?? "Approval"}
                </span>
              ) : null}
              {onOpenReceipt && member.receiptId ? (
                <button
                  type="button"
                  data-slot="team-activity-receipt"
                  aria-label={`${labels?.openReceiptLabel ?? "Open receipt"}: ${member.receiptId}`}
                  title={`${labels?.openReceiptLabel ?? "Open receipt"}: ${member.receiptId}`}
                  className="av-id-inline-btn"
                  onClick={() => onOpenReceipt(member)}
                >
                  <ActivityGlyph kind="receipt" />
                </button>
              ) : null}
              {onTargetMember ? (
                <button
                  type="button"
                  data-slot="team-activity-target"
                  aria-label={`${labels?.targetMemberLabel ?? "Target"}: ${member.name}`}
                  title={`${labels?.targetMemberLabel ?? "Target"}: ${member.name}`}
                  className="av-id-inline-btn"
                  onClick={() => onTargetMember(member)}
                >
                  <ActivityGlyph kind="target" />
                </button>
              ) : null}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
