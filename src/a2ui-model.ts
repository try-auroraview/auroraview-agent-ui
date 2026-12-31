/** The bounded a2ui.v1 profile understood by the live workspace. No React or host dependencies. */
export const AGENT_A2UI_PROTOCOL = "a2ui.v1" as const;
export const AGENT_A2UI_TYPES = [
  "Column", "Row", "Card", "Text", "Button", "List", "ListItem", "TextField",
  "CheckBox", "Progress", "Image", "Divider",
] as const;
export type AgentA2UIType = typeof AGENT_A2UI_TYPES[number];
export type AgentA2UIValue = string | boolean;
export type AgentA2UIValues = Readonly<Record<string, AgentA2UIValue>>;

export interface AgentA2UIAction {
  name: string;
  context?: Readonly<Record<string, unknown>>;
}
export interface AgentA2UIComponent {
  id: string;
  type: AgentA2UIType;
  props: Readonly<Record<string, unknown>>;
  children: readonly string[];
  action?: AgentA2UIAction;
}
export interface AgentA2UIDocument {
  protocol: typeof AGENT_A2UI_PROTOCOL;
  surfaceId: string;
  title: string;
  rootId: string;
  components: readonly AgentA2UIComponent[];
  sourceAgentId?: string;
  revision?: number;
}

type Data = Record<string, unknown>;
const containers = new Set<AgentA2UIType>(["Row", "Column", "Card", "List"]);
const isData = (value: unknown): value is Data => !!value && typeof value === "object" && !Array.isArray(value);
const string = (value: unknown, limit: number) =>
  typeof value === "string" && value.length <= limit && value.trim() ? value.trim() : undefined;
function id(value: unknown) {
  const key = string(value, 120);
  return key && !Object.hasOwn(Object.prototype, key) && key !== "prototype" ? key : undefined;
}

function scalar(value: unknown) {
  return typeof value === "boolean" || typeof value === "string" && value.length <= 4096
    || value === null || Number.isFinite(value);
}

function action(value: unknown): AgentA2UIAction | undefined {
  if (!isData(value)) return;
  const name = id(value.name ?? value.action);
  if (!name) return;
  if (value.context === undefined) return { name };
  if (!isData(value.context)) return;
  const items = Object.entries(value.context);
  if (items.length > 24 || items.some(([key, value]) => id(key) !== key || !scalar(value))) return;
  return { name, context: Object.fromEntries(items) };
}

/** A source hint still needs explicit host approval before a request can be made. */
export function isA2UIRasterHint(value: unknown): value is string {
  if (typeof value !== "string" || !value || value.length > 4096) return false;
  if (/^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/]+=*$/i.test(value)) return true;
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password;
  } catch { return false; }
}

function component(value: Data, type: AgentA2UIType, boxed: Data): AgentA2UIComponent | undefined {
  const key = id(value.id);
  if (!key) return;
  const source = value.props ?? boxed[type] ?? {};
  if (!isData(source)) return;
  const props: Data = {};
  const text = string(source.text ?? source.label ?? source.title, 4096);
  if (text) props.text = text;
  if (source.disabled === true) props.disabled = true;
  if (type === "TextField") {
    props.placeholder = string(source.placeholder, 256);
    props.value = typeof source.value === "string" ? source.value.slice(0, 4096) : "";
  }
  if (type === "CheckBox") props.checked = source.checked === true;
  if (type === "Progress") props.value = typeof source.value === "number" && Number.isFinite(source.value)
    ? Math.min(100, Math.max(0, source.value)) : 0;
  if (type === "Image") {
    const hint = source.src ?? source.url;
    if (isA2UIRasterHint(hint)) props.src = hint;
    props.alt = string(source.alt, 512);
  }
  const refs = containers.has(type) ? value.children ?? source.children ?? [] : [];
  if (!Array.isArray(refs) || refs.length > 32) return;
  const children = refs.map(child => id(isData(child) ? child.componentId ?? child.component_id ?? child.id : child));
  if (!children.every((child): child is string => !!child)) return;
  return { id: key, type, props, children,
    action: type === "Button" || type === "ListItem" ? action(value.action ?? source.action) : undefined };
}

function unwrap(input: Data) {
  const messages = Array.isArray(input.messages) ? input.messages.slice(0, 128) : [];
  const message = isData(input.message) ? input.message : messages.find(item => isData(item)
    && (isData(item.createSurface) || isData(item.surface)));
  const body = isData(message) ? message : input;
  return input.surface ?? body.createSurface ?? body.surface ?? body;
}

/** Normalize one document, keeping only a bounded, reachable tree of declared components. */
export function normalizeAgentA2UISurface(input: unknown): AgentA2UIDocument | null {
  if (!isData(input)) return null;
  const source = unwrap(input);
  if (!isData(source) || (source.protocol !== undefined && source.protocol !== AGENT_A2UI_PROTOCOL)) return null;
  const surfaceId = id(source.surfaceId ?? source.surface_id ?? source.id);
  const list = source.components;
  if (!surfaceId || !Array.isArray(list) || !list.length || list.length > 128) return null;
  const byId = new Map<string, AgentA2UIComponent>();
  for (const raw of list) {
    if (!isData(raw)) return null;
    const boxed = isData(raw.component) ? raw.component : {};
    const type = (raw.type ?? Object.keys(boxed)[0]) as AgentA2UIType;
    if (!AGENT_A2UI_TYPES.includes(type)) continue;
    const item = component(raw, type, boxed);
    if (!item || byId.has(item.id)) return null;
    byId.set(item.id, item);
  }
  const rootId = id(source.rootId ?? source.root_id ?? source.root ?? list[0]?.id);
  if (!rootId) return null;
  const visited = new Set<string>();
  const nodes: AgentA2UIComponent[] = [];
  function visit(key: string, depth: number): boolean {
    const node = byId.get(key);
    if (!node || depth > 12 || visited.has(key)) return false;
    visited.add(key);
    nodes.push(node);
    return node.children.every(child => visit(child, depth + 1));
  }
  if (!visit(rootId, 0)) return null;
  const revision = source.revision;
  if (revision !== undefined && (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0)) return null;
  return { protocol: AGENT_A2UI_PROTOCOL, surfaceId, rootId, title: string(source.title, 160) ?? surfaceId,
    sourceAgentId: id(source.sourceAgentId ?? source.agent_id), revision, components: nodes };
}
