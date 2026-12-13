"use client";

import { useId, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";

/* -------------------------------------------------------------------------- */
/* Shared helpers                                                             */
/* -------------------------------------------------------------------------- */

function joinClasses(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

function deriveMonogram(name: string): string {
  const words = name
    .trim()
    .split(/[\s\-_/]+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
  }
  const clean = name.trim();
  return clean.slice(0, 2).toUpperCase() || "?";
}

function formatDownloads(count: number): string {
  if (!Number.isFinite(count) || count < 0) return "0";
  if (count < 1000) return String(Math.round(count));
  if (count < 1_000_000) {
    const val = count / 1000;
    const formatted = val >= 100 ? val.toFixed(0) : val.toFixed(1).replace(/\.0$/, "");
    return `${formatted}k`;
  }
  const val = count / 1_000_000;
  return `${val.toFixed(1).replace(/\.0$/, "")}M`;
}

/* -------------------------------------------------------------------------- */
/* 1. AgentMarketplaceCatalog                                                 */
/* -------------------------------------------------------------------------- */

export type AgentMarketplaceItemKind = "skill" | "plugin" | "mcp" | "agent";

export type AgentMarketplaceInstallState =
  | "available"
  | "installed"
  | "update_available"
  | "disabled"
  | "installing";

export type AgentMarketplaceRuntimeStatus = "live" | "idle" | "error";

export interface AgentMarketplaceCategory {
  id: string;
  label: string;
}

export interface AgentMarketplaceItem {
  id: string;
  name: string;
  summary: string;
  description?: string;
  kind: AgentMarketplaceItemKind;
  category: string;
  version: string;
  publisher?: string;
  downloads?: number;
  icon?: ReactNode;
  monogram?: string;
  state: AgentMarketplaceInstallState;
  runtimeStatus?: AgentMarketplaceRuntimeStatus;
  bundledSkills?: readonly string[];
  mcpServers?: readonly string[];
  tryPrompts?: readonly string[];
  tags?: readonly string[];
  verified?: boolean;
}

export interface AgentMarketplaceLabels {
  title: string;
  scopeAll: string;
  scopeInstalled: string;
  scopeUpdates: string;
  categoryAll: string;
  searchPlaceholder: string;
  searchLabel: string;
  install: string;
  installing: string;
  update: string;
  enable: string;
  disable: string;
  uninstall: string;
  configure: string;
  back: string;
  catalogBreadcrumb: string;
  verified: string;
  tryItSection: string;
  tryPromptAction: string;
  bundledSkillsSection: string;
  mcpServersSection: string;
  tagsSection: string;
  detailsSection: string;
  publisherLabel: string;
  versionLabel: string;
  categoryLabel: string;
  kindLabel: string;
  downloadsLabel: string;
  statusLabel: string;
  kindSkill: string;
  kindPlugin: string;
  kindMcp: string;
  kindAgent: string;
  runtimeLive: string;
  runtimeIdle: string;
  runtimeError: string;
  stateAvailable: string;
  stateInstalled: string;
  stateUpdateAvailable: string;
  stateDisabled: string;
  stateInstalling: string;
  emptyTitle: string;
  emptyHint: string;
}

const englishMarketplaceLabels: AgentMarketplaceLabels = {
  title: "Marketplace",
  scopeAll: "All",
  scopeInstalled: "Installed",
  scopeUpdates: "Updates",
  categoryAll: "All",
  searchPlaceholder: "Search skills, plugins, MCPs…",
  searchLabel: "Search marketplace",
  install: "Install",
  installing: "Installing…",
  update: "Update",
  enable: "Enable",
  disable: "Disable",
  uninstall: "Uninstall",
  configure: "Configure",
  back: "Back",
  catalogBreadcrumb: "Catalog",
  verified: "Verified",
  tryItSection: "Try it",
  tryPromptAction: "Try it →",
  bundledSkillsSection: "Bundled skills",
  mcpServersSection: "MCP servers",
  tagsSection: "Tags",
  detailsSection: "Details",
  publisherLabel: "Publisher",
  versionLabel: "Version",
  categoryLabel: "Category",
  kindLabel: "Kind",
  downloadsLabel: "Downloads",
  statusLabel: "Status",
  kindSkill: "skill",
  kindPlugin: "plugin",
  kindMcp: "mcp",
  kindAgent: "agent",
  runtimeLive: "Live",
  runtimeIdle: "Idle",
  runtimeError: "Error",
  stateAvailable: "Available",
  stateInstalled: "Installed",
  stateUpdateAvailable: "Update available",
  stateDisabled: "Disabled",
  stateInstalling: "Installing…",
  emptyTitle: "No matching items",
  emptyHint: "Try clearing filters or searching another keyword.",
};

export interface AgentMarketplaceCatalogProps {
  items: readonly AgentMarketplaceItem[];
  categories?: readonly AgentMarketplaceCategory[];
  selectedId?: string | null;
  onSelectItem?: (id: string | null) => void;
  onInstall?: (item: AgentMarketplaceItem) => void;
  onUninstall?: (item: AgentMarketplaceItem) => void;
  onUpdate?: (item: AgentMarketplaceItem) => void;
  onToggleEnabled?: (item: AgentMarketplaceItem, enabled: boolean) => void;
  onConfigure?: (item: AgentMarketplaceItem) => void;
  onTryPrompt?: (prompt: string, item: AgentMarketplaceItem) => void;
  title?: string;
  searchable?: boolean;
  labels?: Partial<AgentMarketplaceLabels>;
  className?: string;
}

type CatalogScope = "all" | "installed" | "updates";

function isInstalledState(state: AgentMarketplaceInstallState): boolean {
  return state === "installed" || state === "update_available" || state === "disabled";
}

function getKindLabel(kind: AgentMarketplaceItemKind, labels: AgentMarketplaceLabels): string {
  switch (kind) {
    case "skill":
      return labels.kindSkill;
    case "plugin":
      return labels.kindPlugin;
    case "mcp":
      return labels.kindMcp;
    case "agent":
      return labels.kindAgent;
  }
}

function getRuntimeLabel(status: AgentMarketplaceRuntimeStatus, labels: AgentMarketplaceLabels): string {
  switch (status) {
    case "live":
      return labels.runtimeLive;
    case "idle":
      return labels.runtimeIdle;
    case "error":
      return labels.runtimeError;
  }
}

function getInstallStateLabel(state: AgentMarketplaceInstallState, labels: AgentMarketplaceLabels): string {
  switch (state) {
    case "available":
      return labels.stateAvailable;
    case "installed":
      return labels.stateInstalled;
    case "update_available":
      return labels.stateUpdateAvailable;
    case "disabled":
      return labels.stateDisabled;
    case "installing":
      return labels.stateInstalling;
  }
}

/** Unified skill store & agent plugin marketplace catalog with inline detail view. */
export function AgentMarketplaceCatalog({
  items,
  categories: providedCategories,
  selectedId,
  onSelectItem,
  onInstall,
  onUninstall,
  onUpdate,
  onToggleEnabled,
  onConfigure,
  onTryPrompt,
  title,
  searchable = true,
  labels: overrides,
  className,
}: AgentMarketplaceCatalogProps) {
  const labels = { ...englishMarketplaceLabels, ...overrides };
  const headingId = useId();
  const searchId = useId();
  const isControlled = selectedId !== undefined;
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [scope, setScope] = useState<CatalogScope>("all");
  const [activeCategory, setActiveCategory] = useState<string>("__all__");
  const [query, setQuery] = useState("");

  const activeSelectedId = isControlled ? selectedId : internalSelectedId;

  function selectItem(nextId: string | null) {
    if (!isControlled) setInternalSelectedId(nextId);
    onSelectItem?.(nextId);
  }

  const validItems = useMemo(
    () => items.filter((item) => item && typeof item.id === "string" && item.id.trim() && item.name.trim()),
    [items],
  );

  const categories = useMemo<readonly AgentMarketplaceCategory[]>(() => {
    if (providedCategories) {
      return providedCategories.filter((c) => c && c.id.trim() && c.label.trim());
    }
    const seen = new Set<string>();
    const derived: AgentMarketplaceCategory[] = [];
    for (const item of validItems) {
      const cat = item.category?.trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        derived.push({ id: cat, label: cat });
      }
    }
    return derived;
  }, [providedCategories, validItems]);

  const counts = useMemo(() => {
    let installed = 0;
    let updates = 0;
    for (const item of validItems) {
      if (isInstalledState(item.state)) installed += 1;
      if (item.state === "update_available") updates += 1;
    }
    return { all: validItems.length, installed, updates };
  }, [validItems]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return validItems.filter((item) => {
      if (scope === "installed" && !isInstalledState(item.state)) return false;
      if (scope === "updates" && item.state !== "update_available") return false;
      if (activeCategory !== "__all__" && item.category !== activeCategory) return false;
      if (!q) return true;
      const haystack = [
        item.name,
        item.summary,
        item.description,
        item.publisher,
        item.category,
        item.kind,
        ...(item.tags ?? []),
        ...(item.bundledSkills ?? []),
        ...(item.mcpServers ?? []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [validItems, scope, activeCategory, query]);

  const selectedItem = useMemo(
    () => (activeSelectedId ? validItems.find((item) => item.id === activeSelectedId) ?? null : null),
    [activeSelectedId, validItems],
  );

  function renderPrimaryAction(item: AgentMarketplaceItem) {
    if (item.state === "installing") {
      return (
        <button type="button" className="av-agent-mkt-btn" disabled aria-busy="true">
          {labels.installing}
        </button>
      );
    }
    if (item.state === "available") {
      return (
        <button
          type="button"
          className="av-agent-mkt-btn"
          data-primary="true"
          disabled={!onInstall}
          onClick={() => onInstall?.(item)}
        >
          {labels.install}
        </button>
      );
    }
    if (item.state === "update_available") {
      return (
        <button
          type="button"
          className="av-agent-mkt-btn"
          data-primary="true"
          disabled={!onUpdate}
          onClick={() => onUpdate?.(item)}
        >
          {labels.update}
        </button>
      );
    }
    const currentlyDisabled = item.state === "disabled";
    return (
      <button
        type="button"
        className="av-agent-mkt-btn"
        aria-pressed={!currentlyDisabled}
        disabled={!onToggleEnabled}
        onClick={() => onToggleEnabled?.(item, currentlyDisabled)}
      >
        {currentlyDisabled ? labels.enable : labels.disable}
      </button>
    );
  }

  if (selectedItem) {
    const isInstalled = isInstalledState(selectedItem.state);
    const currentlyDisabled = selectedItem.state === "disabled";
    const badgeText = selectedItem.monogram?.trim() || deriveMonogram(selectedItem.name);
    const categoryLabel =
      categories.find((c) => c.id === selectedItem.category)?.label ?? selectedItem.category;

    return (
      <section
        className={joinClasses("av-agent-mkt-catalog", className)}
        aria-labelledby={headingId}
      >
        <div className="av-agent-mkt-detail-nav">
          <button
            type="button"
            className="av-agent-mkt-back-btn"
            onClick={() => selectItem(null)}
          >
            <span aria-hidden="true">←</span>
            <span>{labels.back}</span>
          </button>
          <nav className="av-agent-mkt-breadcrumb" aria-label="Breadcrumb">
            <button
              type="button"
              className="av-agent-mkt-crumb-btn"
              onClick={() => selectItem(null)}
            >
              {labels.catalogBreadcrumb}
            </button>
            <span className="av-agent-mkt-crumb-sep" aria-hidden="true">&gt;</span>
            <span className="av-agent-mkt-crumb-current" aria-current="page">
              {selectedItem.name}
            </span>
          </nav>
        </div>

        <div className="av-agent-mkt-detail">
          <div className="av-agent-mkt-detail-head">
            <div className="av-agent-mkt-badge" aria-hidden="true">
              {selectedItem.icon ?? badgeText}
            </div>
            <div className="av-agent-mkt-detail-title-wrap">
              <div className="av-agent-mkt-title-row">
                <h3 id={headingId} className="av-agent-mkt-detail-title">
                  {selectedItem.name}
                </h3>
                {selectedItem.verified && (
                  <span className="av-agent-mkt-verified" title={labels.verified}>
                    <span aria-hidden="true">✓</span> {labels.verified}
                  </span>
                )}
                <span className="av-agent-mkt-kind-tag">
                  {getKindLabel(selectedItem.kind, labels)}
                </span>
                {selectedItem.runtimeStatus && (
                  <span
                    className="av-agent-mkt-runtime-pill"
                    data-runtime={selectedItem.runtimeStatus}
                  >
                    <span className="av-agent-mkt-status-dot" aria-hidden="true" />
                    <span>{getRuntimeLabel(selectedItem.runtimeStatus, labels)}</span>
                  </span>
                )}
              </div>
              <p className="av-agent-mkt-detail-summary">{selectedItem.summary}</p>
            </div>
            <div className="av-agent-mkt-detail-actions">
              {renderPrimaryAction(selectedItem)}
              {selectedItem.state === "update_available" && onToggleEnabled && (
                <button
                  type="button"
                  className="av-agent-mkt-btn"
                  aria-pressed={!currentlyDisabled}
                  onClick={() => onToggleEnabled(selectedItem, currentlyDisabled)}
                >
                  {currentlyDisabled ? labels.enable : labels.disable}
                </button>
              )}
              {isInstalled && onConfigure && (
                <button
                  type="button"
                  className="av-agent-mkt-btn"
                  onClick={() => onConfigure(selectedItem)}
                >
                  {labels.configure}
                </button>
              )}
              {isInstalled && onUninstall && (
                <button
                  type="button"
                  className="av-agent-mkt-btn"
                  data-danger="true"
                  onClick={() => onUninstall(selectedItem)}
                >
                  {labels.uninstall}
                </button>
              )}
            </div>
          </div>

          {selectedItem.description && (
            <p className="av-agent-mkt-detail-desc">{selectedItem.description}</p>
          )}

          {selectedItem.tryPrompts && selectedItem.tryPrompts.length > 0 && (
            <div className="av-agent-mkt-detail-section">
              <h4 className="av-agent-mkt-section-label">{labels.tryItSection}</h4>
              <div className="av-agent-mkt-try-list">
                {selectedItem.tryPrompts.map((prompt, idx) => (
                  <button
                    key={`${idx}-${prompt}`}
                    type="button"
                    className="av-agent-mkt-try-row"
                    disabled={!onTryPrompt}
                    onClick={() => onTryPrompt?.(prompt, selectedItem)}
                  >
                    <span className="av-agent-mkt-try-prompt">{prompt}</span>
                    <span className="av-agent-mkt-try-cta">{labels.tryPromptAction}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedItem.bundledSkills && selectedItem.bundledSkills.length > 0 && (
            <div className="av-agent-mkt-detail-section">
              <h4 className="av-agent-mkt-section-label">{labels.bundledSkillsSection}</h4>
              <div className="av-agent-mkt-chip-row">
                {selectedItem.bundledSkills.map((skill) => (
                  <code key={skill} className="av-agent-mkt-skill-chip">
                    {skill.startsWith("$") ? skill : `$${skill}`}
                  </code>
                ))}
              </div>
            </div>
          )}

          {selectedItem.mcpServers && selectedItem.mcpServers.length > 0 && (
            <div className="av-agent-mkt-detail-section">
              <h4 className="av-agent-mkt-section-label">{labels.mcpServersSection}</h4>
              <div className="av-agent-mkt-chip-row">
                {selectedItem.mcpServers.map((server) => (
                  <span key={server} className="av-agent-mkt-mcp-chip">
                    {server}
                  </span>
                ))}
              </div>
            </div>
          )}

          {selectedItem.tags && selectedItem.tags.length > 0 && (
            <div className="av-agent-mkt-detail-section">
              <h4 className="av-agent-mkt-section-label">{labels.tagsSection}</h4>
              <div className="av-agent-mkt-chip-row">
                {selectedItem.tags.map((tag) => (
                  <span key={tag} className="av-agent-mkt-tag-chip">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="av-agent-mkt-detail-section">
            <h4 className="av-agent-mkt-section-label">{labels.detailsSection}</h4>
            <dl className="av-agent-mkt-meta-grid">
              <div>
                <dt>{labels.versionLabel}</dt>
                <dd className="av-agent-mkt-tabular">{selectedItem.version}</dd>
              </div>
              <div>
                <dt>{labels.kindLabel}</dt>
                <dd>{getKindLabel(selectedItem.kind, labels)}</dd>
              </div>
              <div>
                <dt>{labels.categoryLabel}</dt>
                <dd>{categoryLabel}</dd>
              </div>
              <div>
                <dt>{labels.statusLabel}</dt>
                <dd>{getInstallStateLabel(selectedItem.state, labels)}</dd>
              </div>
              {selectedItem.publisher && (
                <div>
                  <dt>{labels.publisherLabel}</dt>
                  <dd>{selectedItem.publisher}</dd>
                </div>
              )}
              {typeof selectedItem.downloads === "number" && (
                <div>
                  <dt>{labels.downloadsLabel}</dt>
                  <dd className="av-agent-mkt-tabular">
                    {selectedItem.downloads.toLocaleString("en-US")}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      className={joinClasses("av-agent-mkt-catalog", className)}
      aria-labelledby={headingId}
    >
      <header className="av-agent-mkt-topbar">
        <div className="av-agent-mkt-topbar-main">
          <h3 id={headingId} className="av-agent-mkt-heading">
            {title ?? labels.title}
          </h3>
          <div className="av-agent-mkt-scope-tabs" role="tablist" aria-label={title ?? labels.title}>
            {(
              [
                ["all", labels.scopeAll, counts.all],
                ["installed", labels.scopeInstalled, counts.installed],
                ["updates", labels.scopeUpdates, counts.updates],
              ] as const
            ).map(([key, label, count]) => {
              const selected = scope === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  className="av-agent-mkt-scope-tab"
                  aria-selected={selected}
                  data-selected={selected}
                  data-scope={key}
                  onClick={() => setScope(key)}
                >
                  {label} (<span className="av-agent-mkt-tabular">{count}</span>)
                </button>
              );
            })}
          </div>
        </div>
        {searchable && (
          <div className="av-agent-mkt-search">
            <label htmlFor={searchId} className="av-agent-mkt-sr-only">
              {labels.searchLabel}
            </label>
            <input
              id={searchId}
              type="search"
              value={query}
              placeholder={labels.searchPlaceholder}
              aria-label={labels.searchLabel}
              onChange={(e) => setQuery(e.currentTarget.value)}
            />
          </div>
        )}
      </header>

      {categories.length > 0 && (
        <div className="av-agent-mkt-categories" role="group" aria-label={labels.categoryLabel}>
          <button
            type="button"
            className="av-agent-mkt-category-pill"
            aria-pressed={activeCategory === "__all__"}
            data-selected={activeCategory === "__all__"}
            data-category="__all__"
            onClick={() => setActiveCategory("__all__")}
          >
            {labels.categoryAll}
          </button>
          {categories.map((cat) => {
            const selected = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className="av-agent-mkt-category-pill"
                aria-pressed={selected}
                data-selected={selected}
                data-category={cat.id}
                onClick={() => setActiveCategory(cat.id)}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      )}

      {filteredItems.length === 0 ? (
        <div className="av-agent-mkt-empty" role="status">
          <strong>{labels.emptyTitle}</strong>
          <span>{labels.emptyHint}</span>
        </div>
      ) : (
        <div className="av-agent-mkt-grid">
          {filteredItems.map((item) => {
            const badgeText = item.monogram?.trim() || deriveMonogram(item.name);
            return (
              <article
                key={item.id}
                className="av-agent-mkt-card"
                data-item-id={item.id}
                data-state={item.state}
              >
                <button
                  type="button"
                  className="av-agent-mkt-card-open"
                  onClick={() => selectItem(item.id)}
                >
                  <div className="av-agent-mkt-card-top">
                    <span className="av-agent-mkt-badge" aria-hidden="true">
                      {item.icon ?? badgeText}
                    </span>
                    <span className="av-agent-mkt-card-head">
                      <span className="av-agent-mkt-title-row">
                        <strong className="av-agent-mkt-card-name">{item.name}</strong>
                        {item.runtimeStatus && (
                          <span
                            className="av-agent-mkt-status-dot"
                            data-runtime={item.runtimeStatus}
                            title={getRuntimeLabel(item.runtimeStatus, labels)}
                            aria-label={getRuntimeLabel(item.runtimeStatus, labels)}
                          />
                        )}
                        {item.verified && (
                          <span
                            className="av-agent-mkt-verified-mark"
                            title={labels.verified}
                            aria-label={labels.verified}
                          >
                            ✓
                          </span>
                        )}
                      </span>
                      <span className="av-agent-mkt-card-sub">
                        <span className="av-agent-mkt-kind-tag">
                          {getKindLabel(item.kind, labels)}
                        </span>
                        <span className="av-agent-mkt-version av-agent-mkt-tabular">
                          {item.version}
                        </span>
                        {typeof item.downloads === "number" && (
                          <span className="av-agent-mkt-downloads av-agent-mkt-tabular">
                            ↓ {formatDownloads(item.downloads)}
                          </span>
                        )}
                      </span>
                    </span>
                  </div>
                  <p className="av-agent-mkt-card-summary">{item.summary}</p>
                </button>
                <div className="av-agent-mkt-card-footer">
                  {item.publisher && (
                    <span className="av-agent-mkt-publisher">{item.publisher}</span>
                  )}
                  <div className="av-agent-mkt-card-actions">
                    {renderPrimaryAction(item)}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AgentAuthGate                                                           */
/* -------------------------------------------------------------------------- */

export type AgentRuntimeStage = "ready" | "starting" | "missing" | "unsupported";

export type AgentAuthPhase = "signed_out" | "signing_in" | "connected" | "expired" | "error";

export interface AgentAccountProfile {
  id: string;
  label: string;
  email?: string;
  badge?: string;
  avatar?: ReactNode;
}

export interface AgentAuthGateLabels {
  runtimeStarting: string;
  runtimeMissing: string;
  runtimeUnsupported: string;
  phaseSignedOut: string;
  phaseSigningIn: string;
  phaseConnected: string;
  phaseExpired: string;
  phaseError: string;
  signIn: string;
  signOut: string;
  cancelSignIn: string;
  retry: string;
  accountsHeading: string;
  activeAccount: string;
  scopesHeading: string;
  securityNote: string;
}

const englishAuthGateLabels: AgentAuthGateLabels = {
  runtimeStarting: "Runtime starting…",
  runtimeMissing: "Runtime not detected",
  runtimeUnsupported: "Runtime unsupported in this host",
  phaseSignedOut: "Signed out",
  phaseSigningIn: "Signing in…",
  phaseConnected: "Connected",
  phaseExpired: "Session expired",
  phaseError: "Authentication error",
  signIn: "Sign in",
  signOut: "Sign out",
  cancelSignIn: "Cancel",
  retry: "Retry",
  accountsHeading: "Accounts",
  activeAccount: "Active",
  scopesHeading: "Requested scopes",
  securityNote: "Credentials and tokens remain in the host",
};

export interface AgentAuthGateProps {
  providerName: string;
  runtimeStage?: AgentRuntimeStage;
  phase: AgentAuthPhase;
  accounts?: readonly AgentAccountProfile[];
  activeAccountId?: string;
  scopeSummary?: string;
  errorMessage?: string;
  nextStepHint?: string;
  onSignIn?: () => void;
  onSignOut?: () => void;
  onCancelSignIn?: () => void;
  onSwitchAccount?: (accountId: string) => void;
  onRetry?: () => void;
  labels?: Partial<AgentAuthGateLabels>;
  className?: string;
}

function getRuntimeStageText(stage: Exclude<AgentRuntimeStage, "ready">, labels: AgentAuthGateLabels): string {
  switch (stage) {
    case "starting":
      return labels.runtimeStarting;
    case "missing":
      return labels.runtimeMissing;
    case "unsupported":
      return labels.runtimeUnsupported;
  }
}

function getAuthPhaseText(phase: AgentAuthPhase, labels: AgentAuthGateLabels): string {
  switch (phase) {
    case "signed_out":
      return labels.phaseSignedOut;
    case "signing_in":
      return labels.phaseSigningIn;
    case "connected":
      return labels.phaseConnected;
    case "expired":
      return labels.phaseExpired;
    case "error":
      return labels.phaseError;
  }
}

/** 2-stage runtime readiness and external OAuth/account gate (no credential fields). */
export function AgentAuthGate({
  providerName,
  runtimeStage = "ready",
  phase,
  accounts,
  activeAccountId,
  scopeSummary,
  errorMessage,
  nextStepHint,
  onSignIn,
  onSignOut,
  onCancelSignIn,
  onSwitchAccount,
  onRetry,
  labels: overrides,
  className,
}: AgentAuthGateProps) {
  const labels = { ...englishAuthGateLabels, ...overrides };
  const headingId = useId();
  const runtimeReady = runtimeStage === "ready";
  const validAccounts = (accounts ?? []).filter(
    (acc) => acc && typeof acc.id === "string" && acc.id.trim() && acc.label.trim(),
  );

  return (
    <section
      className={joinClasses("av-agent-auth-gate", className)}
      aria-labelledby={headingId}
      data-runtime={runtimeStage}
      data-phase={phase}
    >
      <header className="av-agent-auth-header">
        <div className="av-agent-auth-provider-wrap">
          <h3 id={headingId} className="av-agent-auth-provider">
            {providerName}
          </h3>
          <span
            className="av-agent-auth-phase"
            data-phase={phase}
            role="status"
            aria-live="polite"
          >
            <span className="av-agent-auth-phase-dot" aria-hidden="true" />
            <span>{getAuthPhaseText(phase, labels)}</span>
          </span>
        </div>
        <div className="av-agent-auth-actions">
          {phase === "signed_out" && (
            <button
              type="button"
              className="av-agent-mkt-btn"
              data-primary="true"
              disabled={!runtimeReady || !onSignIn}
              onClick={() => onSignIn?.()}
            >
              {labels.signIn}
            </button>
          )}
          {phase === "signing_in" && (
            <button
              type="button"
              className="av-agent-mkt-btn"
              disabled={!onCancelSignIn}
              onClick={() => onCancelSignIn?.()}
            >
              {labels.cancelSignIn}
            </button>
          )}
          {phase === "connected" && onSignOut && (
            <button
              type="button"
              className="av-agent-mkt-btn"
              onClick={() => onSignOut()}
            >
              {labels.signOut}
            </button>
          )}
          {(phase === "expired" || phase === "error") && (
            <>
              {onRetry && (
                <button
                  type="button"
                  className="av-agent-mkt-btn"
                  data-primary="true"
                  disabled={!runtimeReady}
                  onClick={() => onRetry()}
                >
                  {labels.retry}
                </button>
              )}
              {onSignIn && (
                <button
                  type="button"
                  className="av-agent-mkt-btn"
                  data-primary={!onRetry ? "true" : undefined}
                  disabled={!runtimeReady}
                  onClick={() => onSignIn()}
                >
                  {labels.signIn}
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  className="av-agent-mkt-btn"
                  onClick={() => onSignOut()}
                >
                  {labels.signOut}
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {runtimeStage !== "ready" && (
        <div className="av-agent-auth-runtime" data-stage={runtimeStage} role="status">
          <span className="av-agent-auth-runtime-dot" aria-hidden="true" />
          <span>{getRuntimeStageText(runtimeStage, labels)}</span>
        </div>
      )}

      {scopeSummary && (
        <div className="av-agent-auth-scopes">
          <span className="av-agent-auth-section-title">{labels.scopesHeading}</span>
          <p className="av-agent-auth-scope-text">{scopeSummary}</p>
        </div>
      )}

      {validAccounts.length > 0 && (
        <div className="av-agent-auth-accounts">
          <span className="av-agent-auth-section-title">{labels.accountsHeading}</span>
          <div className="av-agent-auth-account-list" role="group" aria-label={labels.accountsHeading}>
            {validAccounts.map((account) => {
              const isActive = account.id === activeAccountId;
              const disabled = !onSwitchAccount || phase === "signing_in";
              return (
                <button
                  key={account.id}
                  type="button"
                  className="av-agent-auth-account"
                  data-account-id={account.id}
                  data-active={isActive}
                  aria-pressed={isActive}
                  disabled={disabled}
                  onClick={() => onSwitchAccount?.(account.id)}
                >
                  <span className="av-agent-auth-account-avatar" aria-hidden="true">
                    {account.avatar ?? deriveMonogram(account.label)}
                  </span>
                  <span className="av-agent-auth-account-info">
                    <strong>{account.label}</strong>
                    {account.email && <small>{account.email}</small>}
                  </span>
                  {account.badge && (
                    <span className="av-agent-auth-account-badge">{account.badge}</span>
                  )}
                  {isActive && (
                    <span className="av-agent-auth-active-pill">{labels.activeAccount}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {(errorMessage || nextStepHint) && (
        <div
          className="av-agent-auth-callout"
          data-tone={phase === "error" ? "error" : "warning"}
          role={phase === "error" ? "alert" : "status"}
        >
          {errorMessage && <p className="av-agent-auth-error-msg">{errorMessage}</p>}
          {nextStepHint && <p className="av-agent-auth-hint">{nextStepHint}</p>}
        </div>
      )}

      <p className="av-agent-auth-security">
        <span aria-hidden="true">🔒</span>
        <span>{labels.securityNote}</span>
      </p>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AgentPermissionMatrix                                                   */
/* -------------------------------------------------------------------------- */

export type AgentPermissionLevel = "granted" | "prompt" | "denied" | "unavailable";

export interface AgentPermissionEntry {
  id: string;
  capability: string;
  label: string;
  description?: string;
  scope?: string;
  level: AgentPermissionLevel;
  locked?: boolean;
}

export interface AgentPermissionMatrixLabels {
  title: string;
  allow: string;
  ask: string;
  deny: string;
  unavailable: string;
  locked: string;
  resetAll: string;
}

const englishPermissionLabels: AgentPermissionMatrixLabels = {
  title: "Permissions",
  allow: "Allow",
  ask: "Ask",
  deny: "Deny",
  unavailable: "Unavailable",
  locked: "Locked",
  resetAll: "Reset all",
};

export interface AgentPermissionMatrixProps {
  title?: string;
  description?: string;
  entries: readonly AgentPermissionEntry[];
  onChangeLevel?: (id: string, next: "granted" | "prompt" | "denied") => void;
  onResetAll?: () => void;
  labels?: Partial<AgentPermissionMatrixLabels>;
  className?: string;
}

const PERMISSION_CHOICES: ReadonlyArray<"granted" | "prompt" | "denied"> = [
  "granted",
  "prompt",
  "denied",
];

/** Capability & tool permission matrix with 3-way Allow / Ask / Deny segmented controls. */
export function AgentPermissionMatrix({
  title,
  description,
  entries,
  onChangeLevel,
  onResetAll,
  labels: overrides,
  className,
}: AgentPermissionMatrixProps) {
  const labels = { ...englishPermissionLabels, ...overrides };
  const headingId = useId();
  const validEntries = entries.filter(
    (entry) => entry && typeof entry.id === "string" && entry.id.trim() && entry.label.trim(),
  );
  if (!validEntries.length) return null;

  const hasMutableEntry = validEntries.some(
    (entry) => !entry.locked && entry.level !== "unavailable",
  );
  const resolvedTitle = title ?? (onResetAll ? labels.title : undefined);

  function handleSegmentKeyDown(
    event: KeyboardEvent<HTMLButtonElement>,
    entry: AgentPermissionEntry,
    currentIndex: number,
  ) {
    if (entry.locked || entry.level === "unavailable" || !onChangeLevel) return;
    let nextIndex = -1;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % PERMISSION_CHOICES.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + PERMISSION_CHOICES.length) % PERMISSION_CHOICES.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = PERMISSION_CHOICES.length - 1;
    }
    if (nextIndex < 0) return;
    event.preventDefault();
    const nextValue = PERMISSION_CHOICES[nextIndex];
    onChangeLevel(entry.id, nextValue);
    const parent = event.currentTarget.parentElement;
    const buttons = parent?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons?.[nextIndex]?.focus();
  }

  return (
    <section
      className={joinClasses("av-agent-perm-matrix", className)}
      aria-labelledby={resolvedTitle ? headingId : undefined}
    >
      {(resolvedTitle || description || onResetAll) && (
        <header className="av-agent-perm-header">
          <div className="av-agent-perm-head-text">
            {resolvedTitle && (
              <h3 id={headingId} className="av-agent-perm-title">
                {resolvedTitle}
              </h3>
            )}
            {description && <p className="av-agent-perm-desc">{description}</p>}
          </div>
          {onResetAll && (
            <button
              type="button"
              className="av-agent-mkt-btn"
              disabled={!hasMutableEntry}
              onClick={() => onResetAll()}
            >
              {labels.resetAll}
            </button>
          )}
        </header>
      )}

      <div className="av-agent-perm-list">
        {validEntries.map((entry) => {
          const isUnavailable = entry.level === "unavailable";
          const isDisabled = Boolean(entry.locked) || isUnavailable || !onChangeLevel;
          return (
            <div
              key={entry.id}
              className="av-agent-perm-row"
              data-entry-id={entry.id}
              data-level={entry.level}
              data-locked={Boolean(entry.locked)}
            >
              <div className="av-agent-perm-info">
                <div className="av-agent-perm-label-row">
                  <strong className="av-agent-perm-label">{entry.label}</strong>
                  <code className="av-agent-perm-cap">{entry.capability}</code>
                  {entry.scope && <span className="av-agent-perm-scope">{entry.scope}</span>}
                  {entry.locked && <span className="av-agent-perm-state-tag">{labels.locked}</span>}
                  {isUnavailable && (
                    <span className="av-agent-perm-state-tag" data-tone="muted">
                      {labels.unavailable}
                    </span>
                  )}
                </div>
                {entry.description && <p className="av-agent-perm-item-desc">{entry.description}</p>}
              </div>

              <div
                className="av-agent-perm-segmented"
                role="radiogroup"
                aria-label={entry.label}
                aria-disabled={isDisabled}
              >
                {PERMISSION_CHOICES.map((choice, idx) => {
                  const selected = entry.level === choice;
                  const choiceLabel =
                    choice === "granted"
                      ? labels.allow
                      : choice === "prompt"
                        ? labels.ask
                        : labels.deny;
                  return (
                    <button
                      key={choice}
                      type="button"
                      role="radio"
                      className="av-agent-perm-seg-btn"
                      aria-checked={selected}
                      data-selected={selected}
                      data-choice={choice}
                      disabled={isDisabled}
                      onKeyDown={(e) => handleSegmentKeyDown(e, entry, idx)}
                      onClick={() => {
                        if (!isDisabled) onChangeLevel?.(entry.id, choice);
                      }}
                    >
                      {choiceLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. AgentMcpServerList & AgentMcpServerCard                                 */
/* -------------------------------------------------------------------------- */

export type AgentMcpServerStatus = "connected" | "disconnected" | "testing" | "needs_login" | "error";

export interface AgentMcpToolSummary {
  name: string;
  description?: string;
}

export interface AgentMcpServerItem {
  id: string;
  name: string;
  transport: "stdio" | "http" | "sse";
  endpoint?: string;
  status: AgentMcpServerStatus;
  enabled?: boolean;
  boundAgents?: readonly string[];
  tools?: readonly AgentMcpToolSummary[];
  error?: string;
}

export interface AgentMcpServerLabels {
  title: string;
  statusConnected: string;
  statusDisconnected: string;
  statusTesting: string;
  statusNeedsLogin: string;
  statusError: string;
  oauthLogin: string;
  test: string;
  testing: string;
  enable: string;
  disable: string;
  configure: string;
  toolsToggle: string;
  boundAgents: string;
  empty: string;
}

const englishMcpLabels: AgentMcpServerLabels = {
  title: "MCP Servers",
  statusConnected: "Connected",
  statusDisconnected: "Disconnected",
  statusTesting: "Testing…",
  statusNeedsLogin: "Needs login",
  statusError: "Error",
  oauthLogin: "OAuth Login",
  test: "Test",
  testing: "Testing…",
  enable: "Enable",
  disable: "Disable",
  configure: "Configure",
  toolsToggle: "Tools",
  boundAgents: "Bound agents",
  empty: "No MCP servers configured",
};

export interface AgentMcpServerCardProps {
  server: AgentMcpServerItem;
  defaultToolsExpanded?: boolean;
  onToggle?: (server: AgentMcpServerItem, enabled: boolean) => void;
  onTest?: (server: AgentMcpServerItem) => void;
  onOAuthLogin?: (server: AgentMcpServerItem) => void;
  onConfigure?: (server: AgentMcpServerItem) => void;
  onSelectTool?: (tool: AgentMcpToolSummary, server: AgentMcpServerItem) => void;
  labels?: Partial<AgentMcpServerLabels>;
  className?: string;
}

export interface AgentMcpServerListProps {
  servers: readonly AgentMcpServerItem[];
  title?: string;
  onToggle?: (server: AgentMcpServerItem, enabled: boolean) => void;
  onTest?: (server: AgentMcpServerItem) => void;
  onOAuthLogin?: (server: AgentMcpServerItem) => void;
  onConfigure?: (server: AgentMcpServerItem) => void;
  onSelectTool?: (tool: AgentMcpToolSummary, server: AgentMcpServerItem) => void;
  labels?: Partial<AgentMcpServerLabels>;
  className?: string;
}

function getMcpStatusText(status: AgentMcpServerStatus, labels: AgentMcpServerLabels): string {
  switch (status) {
    case "connected":
      return labels.statusConnected;
    case "disconnected":
      return labels.statusDisconnected;
    case "testing":
      return labels.statusTesting;
    case "needs_login":
      return labels.statusNeedsLogin;
    case "error":
      return labels.statusError;
  }
}

/** Single MCP server card with transport pill, OAuth login CTA, and expandable tool drawer. */
export function AgentMcpServerCard({
  server,
  defaultToolsExpanded = false,
  onToggle,
  onTest,
  onOAuthLogin,
  onConfigure,
  onSelectTool,
  labels: overrides,
  className,
}: AgentMcpServerCardProps) {
  const labels = { ...englishMcpLabels, ...overrides };
  const [toolsExpanded, setToolsExpanded] = useState(defaultToolsExpanded);
  const drawerId = useId();
  if (!server || !server.id?.trim() || !server.name?.trim()) return null;

  const isEnabled = server.enabled !== false;
  const isTesting = server.status === "testing";
  const tools = (server.tools ?? []).filter((t) => t && t.name?.trim());
  const boundAgents = (server.boundAgents ?? []).filter((a) => a && a.trim());

  return (
    <article
      className={joinClasses("av-agent-mcp-card", className)}
      data-server-id={server.id}
      data-status={server.status}
      data-enabled={isEnabled}
    >
      <div className="av-agent-mcp-top">
        <div className="av-agent-mcp-identity">
          <div className="av-agent-mcp-title-row">
            <span
              className="av-agent-mcp-dot"
              data-status={server.status}
              aria-hidden="true"
            />
            <strong className="av-agent-mcp-name">{server.name}</strong>
            <span className="av-agent-mcp-status-text" data-status={server.status}>
              {getMcpStatusText(server.status, labels)}
            </span>
          </div>
          <div className="av-agent-mcp-meta-row">
            <span className="av-agent-mcp-transport">
              <span className="av-agent-mcp-transport-kind">{server.transport}</span>
              {server.endpoint && (
                <code className="av-agent-mcp-endpoint">{server.endpoint}</code>
              )}
            </span>
          </div>
        </div>

        <div className="av-agent-mcp-actions">
          {server.status === "needs_login" && (
            <button
              type="button"
              className="av-agent-mkt-btn"
              data-primary="true"
              data-action="oauth-login"
              disabled={!onOAuthLogin}
              onClick={() => onOAuthLogin?.(server)}
            >
              {labels.oauthLogin}
            </button>
          )}
          {onTest && (
            <button
              type="button"
              className="av-agent-mkt-btn"
              disabled={isTesting}
              aria-busy={isTesting || undefined}
              onClick={() => onTest(server)}
            >
              {isTesting ? labels.testing : labels.test}
            </button>
          )}
          {onToggle && (
            <button
              type="button"
              className="av-agent-mkt-btn"
              aria-pressed={isEnabled}
              onClick={() => onToggle(server, !isEnabled)}
            >
              {isEnabled ? labels.disable : labels.enable}
            </button>
          )}
          {onConfigure && (
            <button
              type="button"
              className="av-agent-mkt-btn"
              onClick={() => onConfigure(server)}
            >
              {labels.configure}
            </button>
          )}
        </div>
      </div>

      {boundAgents.length > 0 && (
        <div className="av-agent-mcp-agents" aria-label={labels.boundAgents}>
          {boundAgents.map((agent) => (
            <span key={agent} className="av-agent-mcp-agent-chip">
              {agent}
            </span>
          ))}
        </div>
      )}

      {server.error && (
        <p className="av-agent-mcp-error" role="alert">
          {server.error}
        </p>
      )}

      {tools.length > 0 && (
        <div className="av-agent-mcp-tools-section">
          <button
            type="button"
            className="av-agent-mcp-tools-toggle"
            aria-expanded={toolsExpanded}
            aria-controls={drawerId}
            onClick={() => setToolsExpanded((open) => !open)}
          >
            <span>
              {labels.toolsToggle} (<span className="av-agent-mkt-tabular">{tools.length}</span>)
            </span>
            <span aria-hidden="true">{toolsExpanded ? "⌄" : "›"}</span>
          </button>
          {toolsExpanded && (
            <div id={drawerId} className="av-agent-mcp-tools-drawer">
              {tools.map((tool) => (
                <button
                  key={tool.name}
                  type="button"
                  className="av-agent-mcp-tool-row"
                  disabled={!onSelectTool}
                  onClick={() => onSelectTool?.(tool, server)}
                >
                  <code className="av-agent-mcp-tool-name">{tool.name}</code>
                  {tool.description && (
                    <span className="av-agent-mcp-tool-desc">{tool.description}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

/** Hub list of MCP servers with status, OAuth login prompts, and tool inventories. */
export function AgentMcpServerList({
  servers,
  title,
  onToggle,
  onTest,
  onOAuthLogin,
  onConfigure,
  onSelectTool,
  labels: overrides,
  className,
}: AgentMcpServerListProps) {
  const labels = { ...englishMcpLabels, ...overrides };
  const headingId = useId();
  const validServers = servers.filter((s) => s && typeof s.id === "string" && s.id.trim() && s.name?.trim());

  return (
    <section
      className={joinClasses("av-agent-mcp-list", className)}
      aria-labelledby={headingId}
    >
      <header className="av-agent-mcp-list-header">
        <h3 id={headingId} className="av-agent-mcp-list-title">
          {title ?? labels.title}
        </h3>
        <span className="av-agent-mcp-list-count av-agent-mkt-tabular">
          {validServers.length}
        </span>
      </header>
      {validServers.length === 0 ? (
        <div className="av-agent-mcp-empty" role="status">
          {labels.empty}
        </div>
      ) : (
        <div className="av-agent-mcp-cards">
          {validServers.map((server) => (
            <AgentMcpServerCard
              key={server.id}
              server={server}
              onToggle={onToggle}
              onTest={onTest}
              onOAuthLogin={onOAuthLogin}
              onConfigure={onConfigure}
              onSelectTool={onSelectTool}
              labels={overrides}
            />
          ))}
        </div>
      )}
    </section>
  );
}
