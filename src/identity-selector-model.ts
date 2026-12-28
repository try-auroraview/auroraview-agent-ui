export type AgentIdentityKind = "primary" | "team" | "bot";

export type AgentIdentityAvailability =
  | "available"
  | "busy"
  | "unavailable"
  | "disconnected";

export type AgentIdentityPresentationMode = "minimal" | "multi-bot";

export type AgentIdentitySurface = "popover" | "sheet" | "inline";

export interface AgentIdentityRef {
  id: string;
  kind: AgentIdentityKind;
}

export interface AgentIdentityOption {
  id: string;
  kind: AgentIdentityKind;
  name: string;
  /** Optional host-supplied role or category label (never hardcoded in the component). */
  roleLabel?: string;
  /** Optional short description shown beneath the name. */
  description?: string;
  /** Optional avatar URL or preset token. Missing/invalid avatars fall back to initials. */
  avatar?: string | null;
  /** Optional avatar tint color. */
  accentColor?: string;
  /** Host-authoritative availability status. */
  availability?: AgentIdentityAvailability;
  /** Optional host-supplied reason (e.g. "Offline", "Approval required"). */
  availabilityReason?: string;
  /** Optional member count for team entries. */
  memberCount?: number;
  /** Optional active task count shown as a discreet status indicator. */
  activeCount?: number;
  /** Optional extra search keywords. */
  keywords?: readonly string[];
  /** Whether selecting this identity is currently disallowed by the host. */
  disabled?: boolean;
}

export interface AgentIdentitySelectionError {
  target: AgentIdentityRef;
  message: string;
}

export interface AgentIdentityGroupSection {
  kind: AgentIdentityKind;
  label: string;
  items: readonly AgentIdentityOption[];
}

export type AgentTeamMemberTaskStatus =
  | "running"
  | "waiting"
  | "idle"
  | "blocked"
  | "completed";

export interface AgentTeamMemberActivity {
  id: string;
  name: string;
  roleLabel?: string;
  status: AgentTeamMemberTaskStatus;
  /** Optional short task receipt or status summary. */
  taskSummary?: string;
  /** Optional host-formatted receipt identifier. */
  receiptId?: string;
  /** Whether this member currently has a pending approval item. */
  needsApproval?: boolean;
  /** Optional targetable identity reference (defaults to bot). */
  targetRef?: AgentIdentityRef;
}

export interface AgentTeamActivityCounts {
  running: number;
  waiting: number;
  blocked: number;
  idle: number;
  completed: number;
  approvals: number;
  total: number;
}

export const AGENT_IDENTITY_GROUP_ORDER: readonly AgentIdentityKind[] = [
  "primary",
  "team",
  "bot",
];

/** Compute a stable composite key for `(kind, id)` pairs. */
export function identityKey(ref: AgentIdentityRef): string {
  return `${ref.kind}:${ref.id}`;
}

/** Check whether two identity references point to the same host identity. */
export function sameIdentity(
  a?: AgentIdentityRef | null,
  b?: AgentIdentityRef | null,
): boolean {
  if (!a || !b) return false;
  return a.id === b.id && a.kind === b.kind;
}

/** Detect active IME composition keydown events (including WebView2 keyCode 229). */
export function isIdentityComposingKey(event: {
  isComposing?: boolean;
  keyCode?: number;
}): boolean {
  return Boolean(event.isComposing || event.keyCode === 229);
}

/** Validate avatar image URLs defensively (http/https or safe relative path). */
export function isSafeIdentityAvatarUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  return false;
}

/** Produce 1-2 uppercase initials for missing or broken avatars. */
export function identityInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "?";
  const parts = cleaned.split(/\s+/u).filter(Boolean);
  if (parts.length >= 2) {
    return `${Array.from(parts[0])[0] ?? ""}${Array.from(parts[1])[0] ?? ""}`.toLocaleUpperCase();
  }
  const chars = Array.from(cleaned);
  return chars.slice(0, 2).join("").toLocaleUpperCase();
}

/** Filter identities by search query across name, roleLabel, description, id, and keywords. */
export function filterIdentities(
  items: readonly AgentIdentityOption[],
  query: string,
): AgentIdentityOption[] {
  const words = query.trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return [...items];
  return items.filter((item) => {
    const haystack = [
      item.id,
      item.name,
      item.roleLabel,
      item.description,
      item.availabilityReason,
      ...(item.keywords ?? []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** Group identities in canonical order: primary assistant, project teams, individual Bots. */
export function groupIdentities(
  items: readonly AgentIdentityOption[],
  labels: Partial<Record<AgentIdentityKind, string>> = {},
): AgentIdentityGroupSection[] {
  const defaults: Record<AgentIdentityKind, string> = {
    primary: "Primary assistant",
    team: "Project teams",
    bot: "Bots",
  };
  const buckets = new Map<AgentIdentityKind, AgentIdentityOption[]>();
  for (const kind of AGENT_IDENTITY_GROUP_ORDER) {
    buckets.set(kind, []);
  }
  for (const item of items) {
    const list = buckets.get(item.kind);
    if (list) list.push(item);
  }
  return AGENT_IDENTITY_GROUP_ORDER.map((kind) => ({
    kind,
    label: labels[kind] ?? defaults[kind],
    items: buckets.get(kind) ?? [],
  })).filter((section) => section.items.length > 0);
}

/** Flatten grouped identities back to keyboard-traversal order. */
export function flattenIdentityGroups(
  groups: readonly AgentIdentityGroupSection[],
): AgentIdentityOption[] {
  const result: AgentIdentityOption[] = [];
  for (const group of groups) {
    for (const item of group.items) {
      result.push(item);
    }
  }
  return result;
}

/** Determine whether an identity option can be selected. */
export function isIdentitySelectable(item: AgentIdentityOption): boolean {
  if (item.disabled) return false;
  if (item.availability === "unavailable" || item.availability === "disconnected") {
    return false;
  }
  return true;
}

/** Resolve the next keyboard-focused option index, skipping disabled/unavailable rows when possible. */
export function moveActiveIdentityIndex(
  items: readonly AgentIdentityOption[],
  currentIndex: number,
  direction: "next" | "prev" | "first" | "last",
): number {
  const len = items.length;
  if (len === 0) return -1;
  if (direction === "first") {
    return items.findIndex(isIdentitySelectable);
  }
  if (direction === "last") {
    for (let i = len - 1; i >= 0; i -= 1) {
      if (isIdentitySelectable(items[i])) return i;
    }
    return -1;
  }
  const delta = direction === "next" ? 1 : -1;
  const start = currentIndex < 0
    ? (delta === 1 ? 0 : len - 1)
    : (currentIndex + delta + len) % len;
  for (let step = 0; step < len; step += 1) {
    const idx = (start + step * delta + len) % len;
    if (isIdentitySelectable(items[idx])) return idx;
  }
  return -1;
}

/** Summarize team member task counts for compact inline activity summaries. */
export function summarizeTeamActivity(
  members: readonly AgentTeamMemberActivity[],
): AgentTeamActivityCounts {
  const counts: AgentTeamActivityCounts = {
    running: 0,
    waiting: 0,
    blocked: 0,
    idle: 0,
    completed: 0,
    approvals: 0,
    total: members.length,
  };
  for (const member of members) {
    counts[member.status] += 1;
    if (member.needsApproval) counts.approvals += 1;
  }
  return counts;
}

/** Format a concise human-readable team activity line from counts. */
export function formatTeamActivitySummary(
  counts: AgentTeamActivityCounts,
  labels: {
    running?: string;
    waiting?: string;
    blocked?: string;
    approval?: string;
    idle?: string;
  } = {},
): string {
  const parts: string[] = [];
  if (counts.running > 0) {
    parts.push(`${counts.running} ${labels.running ?? "running"}`);
  }
  if (counts.waiting > 0) {
    parts.push(`${counts.waiting} ${labels.waiting ?? "waiting"}`);
  }
  if (counts.blocked > 0) {
    parts.push(`${counts.blocked} ${labels.blocked ?? "blocked"}`);
  }
  if (counts.approvals > 0) {
    parts.push(`${counts.approvals} ${labels.approval ?? "needs approval"}`);
  }
  if (parts.length === 0) {
    return labels.idle ?? "All members idle";
  }
  return parts.join(" · ");
}

/** Deterministic domain-neutral demo fixtures for Storybook, tests, and design previews. */
export function createIdentitySelectorFixtures(): {
  identities: AgentIdentityOption[];
  teamActivity: AgentTeamMemberActivity[];
} {
  return {
    identities: [
      {
        id: "assistant-primary",
        kind: "primary",
        name: "Primary Assistant",
        roleLabel: "Default conversation",
        availability: "available",
        activeCount: 1,
      },
      {
        id: "team-project-alpha",
        kind: "team",
        name: "Project Alpha Team",
        description: "Shared collaboration context",
        availability: "available",
        memberCount: 4,
        activeCount: 2,
      },
      {
        id: "team-review-offline",
        kind: "team",
        name: "Archive Review Group",
        availability: "disconnected",
        availabilityReason: "Disconnected",
        memberCount: 3,
      },
      {
        id: "bot-specialist-1",
        kind: "bot",
        name: "Specialist Bot A",
        roleLabel: "Geometry checks",
        availability: "busy",
        availabilityReason: "Running task",
        activeCount: 1,
      },
      {
        id: "bot-specialist-2",
        kind: "bot",
        name: "Specialist Bot B",
        roleLabel: "Scene diagnostics",
        availability: "available",
      },
      {
        id: "bot-unavailable",
        kind: "bot",
        name: "Long Localized Specialist Display Name — 检查与验证助手",
        roleLabel: "External worker",
        availability: "unavailable",
        availabilityReason: "Not authorized",
      },
    ],
    teamActivity: [
      {
        id: "m-1",
        name: "Specialist Bot A",
        roleLabel: "Geometry checks",
        status: "running",
        taskSummary: "Inspecting mesh normals",
        receiptId: "rcpt-101",
      },
      {
        id: "m-2",
        name: "Specialist Bot B",
        roleLabel: "Scene diagnostics",
        status: "running",
        taskSummary: "Verifying asset references",
        receiptId: "rcpt-102",
      },
      {
        id: "m-3",
        name: "Reviewer Bot C",
        roleLabel: "Export gate",
        status: "waiting",
        taskSummary: "Awaiting overwrite confirmation",
        receiptId: "rcpt-103",
        needsApproval: true,
      },
    ],
  };
}
