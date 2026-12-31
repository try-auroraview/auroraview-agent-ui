import type { AgentParameterField, AgentParameterValue } from "./interactive-cards.js";
import type { AgentLiveComponentNode, AgentLiveSurfaceModel, AgentLiveTableCell } from "./live-workspace-types.js";

function identifier(value: unknown): value is string {
  return typeof value === "string" && !!value.trim() && !["__proto__", "constructor", "prototype"].includes(value);
}

function uniqueIds(items: readonly { id: string }[]) {
  return Array.isArray(items) && items.every(item => identifier(item?.id))
    && new Set(items.map(item => item.id)).size === items.length;
}

export function validFieldValue(field: AgentParameterField, value: AgentParameterValue): boolean {
  switch (field.kind) {
    case "number":
    case "range":
      return typeof value === "number" && Number.isFinite(value)
        && (field.min === undefined || value >= field.min)
        && (field.max === undefined || value <= field.max);
    case "boolean": return typeof value === "boolean";
    case "select": return typeof value === "string" && !!field.options?.some(option => option.value === value);
    default: return typeof value === "string";
  }
}

export function validCell(value: AgentLiveTableCell) {
  return value === null || typeof value === "string" || typeof value === "boolean" || Number.isFinite(value);
}

/** Structural checks for typed projections. Authorization and transport decoding belong to the host. */
export function validLiveNode(node: AgentLiveComponentNode): boolean {
  if (!identifier(node?.id) || (node.title !== undefined && typeof node.title !== "string")) return false;
  switch (node.kind) {
    case "image-gallery":
      return uniqueIds(node.images) && node.images.every(image => typeof image.src === "string");
    case "data-table":
      return uniqueIds(node.columns) && uniqueIds(node.rows)
        && node.columns.every(column => typeof column.label === "string"
          && (!column.editor || (column.id !== "id" && ["number", "text"].includes(column.editor))));
    case "parameter-form":
      return uniqueIds(node.fields) && node.fields.every(field => typeof field.label === "string"
        && (field.kind !== "select" || Array.isArray(field.options)))
        && !!node.values && typeof node.values === "object" && !Array.isArray(node.values);
    case "references":
      return uniqueIds(node.items) && node.items.every(item => typeof item.label === "string");
    case "changed-files":
      return uniqueIds(node.files) && node.files.every(file => typeof file.path === "string");
    case "artifact":
      return (!node.versions || uniqueIds(node.versions)) && (!node.allowedOrigins || Array.isArray(node.allowedOrigins));
    case "plugin":
      return identifier(node.pluginType) && !!node.props && typeof node.props === "object" && !Array.isArray(node.props);
    default: return false;
  }
}

export function validLiveSurface(surface: AgentLiveSurfaceModel): boolean {
  return identifier(surface?.id) && identifier(surface.sessionId)
    && typeof surface.title === "string" && Number.isSafeInteger(surface.revision) && surface.revision >= 0
    && uniqueIds(surface.nodes) && surface.nodes.every(validLiveNode);
}
