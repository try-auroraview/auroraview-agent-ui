"use client";

import { useState, type ReactNode } from "react";

export interface AgentBotRosterItem {
  id: string;
  name: string;
  subtitle?: string;
  avatar?: ReactNode;
  status?: "idle" | "running" | "offline";
  statusLabel?: string;
  unreadCount?: number;
}

export interface AgentBotSidebarLabels {
  sectionTitle?: string;
  createBotTooltip?: string;
  mainChatLabel?: string;
  runningStatus?: string;
  readyStatus?: string;
  offlineStatus?: string;
  promoTitle?: string;
  promoCreateButton?: string;
  promoSkipButton?: string;
  addBotFallback?: string;
}

export interface AgentBotSidebarSectionProps {
  bots: readonly AgentBotRosterItem[];
  activeBotId?: string | null;
  promoDismissed?: boolean;
  onSelectBot: (bot: AgentBotRosterItem) => void;
  onCreateBot: () => void;
  onDismissPromo?: () => void;
  promoAvatars?: ReactNode;
  labels?: AgentBotSidebarLabels;
  className?: string;
}

/**
 * Orca-inspired `Bots` sidebar section designed to sit directly above `Projects`.
 * Displays created bots with nested `Main Chat` active rows, or a calm inline promo card when empty.
 */
export function AgentBotSidebarSection({
  bots,
  activeBotId,
  promoDismissed = false,
  onSelectBot,
  onCreateBot,
  onDismissPromo,
  promoAvatars,
  labels,
  className,
}: AgentBotSidebarSectionProps) {
  const [collapsed, setCollapsed] = useState(false);

  const sectionTitle = labels?.sectionTitle ?? "Bots";
  const mainChatLabel = labels?.mainChatLabel ?? "Main Chat";

  return (
    <section
      data-slot="bot-sidebar-section"
      className={className ? `av-agent-bots-section ${className}` : "av-agent-bots-section"}
    >
      <div className="av-agent-bots-header">
        <button
          type="button"
          data-slot="bots-collapse-toggle"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((v) => !v)}
          className="av-agent-bots-heading-btn"
        >
          <span aria-hidden="true" className="av-agent-bots-chevron">
            {collapsed ? "▸" : "▾"}
          </span>
          <span className="av-agent-bots-heading-text">{sectionTitle}</span>
          {bots.length > 0 ? (
            <span className="av-agent-bots-count">{bots.length}</span>
          ) : null}
        </button>

        <button
          type="button"
          data-slot="bots-create-btn"
          onClick={onCreateBot}
          aria-label={labels?.createBotTooltip ?? "Create bot"}
          title={labels?.createBotTooltip ?? "Create bot"}
          className="av-agent-bots-add-btn"
        >
          +
        </button>
      </div>

      {!collapsed ? (
        bots.length === 0 ? (
          promoDismissed ? (
            <button
              type="button"
              data-slot="bots-add-fallback"
              onClick={onCreateBot}
              className="av-agent-bots-fallback-btn"
            >
              <span>+</span>
              <span>{labels?.addBotFallback ?? "Add a specialist bot"}</span>
            </button>
          ) : (
            <div data-slot="bots-promo-card" className="av-agent-bots-promo">
              <div className="av-agent-bots-promo-head">
                {promoAvatars ? (
                  <div className="av-agent-bots-promo-avatars">{promoAvatars}</div>
                ) : null}
                <span className="av-agent-bots-promo-title">
                  {labels?.promoTitle ?? "Your AI Teammates"}
                </span>
              </div>
              <div className="av-agent-bots-promo-actions">
                <button
                  type="button"
                  data-slot="bots-promo-create"
                  onClick={onCreateBot}
                  className="av-agent-bots-promo-primary"
                >
                  + {labels?.promoCreateButton ?? "Create bot"}
                </button>
                {onDismissPromo ? (
                  <button
                    type="button"
                    data-slot="bots-promo-skip"
                    onClick={onDismissPromo}
                    className="av-agent-bots-promo-skip"
                  >
                    {labels?.promoSkipButton ?? "Skip"}
                  </button>
                ) : null}
              </div>
            </div>
          )
        ) : (
          <div className="av-agent-bots-list">
            {bots.map((bot) => {
              const selected = bot.id === activeBotId;
              const statusText =
                bot.statusLabel ??
                (bot.status === "running"
                  ? (labels?.runningStatus ?? "Replying...")
                  : bot.status === "offline"
                    ? (labels?.offlineStatus ?? "Offline")
                    : (labels?.readyStatus ?? "Ready"));

              return (
                <div key={bot.id} className="av-agent-bot-item">
                  <button
                    type="button"
                    data-slot="bot-row"
                    data-bot-id={bot.id}
                    data-selected={selected ? "true" : undefined}
                    onClick={() => onSelectBot(bot)}
                    className="av-agent-bot-row"
                  >
                    <span className="av-agent-bot-avatar">
                      {bot.avatar ?? bot.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="av-agent-bot-body">
                      <span className="av-agent-bot-top">
                        <span className="av-agent-bot-name">{bot.name}</span>
                        <span
                          className="av-agent-bot-status"
                          data-status={bot.status ?? "idle"}
                        >
                          {statusText}
                        </span>
                      </span>
                      {bot.subtitle ? (
                        <span className="av-agent-bot-sub">{bot.subtitle}</span>
                      ) : null}
                    </span>
                  </button>

                  {selected ? (
                    <div data-slot="bot-main-chat" className="av-agent-bot-subrow">
                      <span aria-hidden="true">💬</span>
                      <span>{mainChatLabel}</span>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )
      ) : null}
    </section>
  );
}

export type AgentBotBootStepStatus = "pending" | "active" | "done" | "error";

export interface AgentBotBootStep {
  id: string;
  label: string;
  status: AgentBotBootStepStatus;
}

export interface AgentBotBootCardProps {
  botName: string;
  engineLabel: string;
  avatar?: ReactNode;
  steps: readonly AgentBotBootStep[];
  subtitle?: string;
  className?: string;
}

/**
 * Orca-style centered Bot bootstrap progress card (`Create bot` -> `Launch engine` -> `First message`).
 */
export function AgentBotBootCard({
  botName,
  engineLabel,
  avatar,
  steps,
  subtitle,
  className,
}: AgentBotBootCardProps) {
  return (
    <div
      data-slot="bot-boot-card"
      className={className ? `av-agent-bot-boot ${className}` : "av-agent-bot-boot"}
    >
      <div className="av-agent-bot-boot-avatar">
        {avatar ?? botName.slice(0, 2).toUpperCase()}
      </div>
      <div className="av-agent-bot-boot-name">{botName}</div>
      <div className="av-agent-bot-boot-sub">
        {subtitle ?? `Your new bot · Powered by ${engineLabel}`}
      </div>
      <div role="list" className="av-agent-bot-boot-steps">
        {steps.map((step) => (
          <div
            key={step.id}
            role="listitem"
            data-step-status={step.status}
            className="av-agent-bot-boot-step"
          >
            <span className="av-agent-bot-boot-glyph" aria-hidden="true">
              {step.status === "done"
                ? "✓"
                : step.status === "error"
                  ? "!"
                  : step.status === "active"
                    ? "◌"
                    : "○"}
            </span>
            <span className="av-agent-bot-boot-label">{step.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
