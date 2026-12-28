"use client";

import { useId, useMemo, useState } from "react";
import {
  formatTeamActivitySummary,
  summarizeTeamActivity,
  type AgentTeamMemberActivity,
} from "./identity-selector-model.js";

export interface AgentTeamActivityLabels {
  teamActivityHeading?: string;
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

/**
 * Compact expandable member activity summary for team conversations inside
 * an existing thread. Targeting a member emits an explicit host callback and
 * never silently changes the main conversation identity.
 */
export function AgentTeamActivitySummary({
  members,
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
        aria-label={`${summaryLine}. ${isExpanded ? (labels?.collapseActivityLabel ?? "Hide details") : (labels?.expandActivityLabel ?? "Show details")}`}
        onClick={toggle}
        className="av-id-activity-toggle"
      >
        <span className="av-id-activity-summary" data-slot="team-activity-counts">
          {summaryLine}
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
                  className="av-id-inline-btn"
                  onClick={() => onOpenReceipt(member)}
                >
                  {member.receiptId}
                </button>
              ) : null}
              {onTargetMember ? (
                <button
                  type="button"
                  data-slot="team-activity-target"
                  className="av-id-inline-btn"
                  onClick={() => onTargetMember(member)}
                >
                  {labels?.targetMemberLabel ?? "Target"}
                </button>
              ) : null}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
