import type { DataIssue, GraphEdge, GraphNode } from "./types.ts";

export interface GraphData {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
}

// Unchecked data may hold an object of which no text can be made
function isTextual(value: unknown): boolean {
  if (typeof value === "string") return true;
  try {
    [value].join();
    return true;
  } catch {
    return false;
  }
}

type Fields = Readonly<Record<string, unknown>>;
const isObject = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null;

/** Whether it can be drawn, and read as text */
export const isNode = (node: unknown): boolean =>
  isObject(node) &&
  (node.id ?? undefined) !== undefined &&
  [node.id, node.label, node.type].every(isTextual);

const isEdge = (edge: unknown): boolean =>
  isObject(edge) &&
  [edge.source, edge.target, edge.label, edge.type].every(isTextual);

/**
 * What of the application's data is a graph: the first of several nodes with one id, and the edges that have both
 * their nodes, but for records that are none. The drawing, its text and the counts in its names all read this. The rest is in `issues`.
 */
export function usableData(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
): GraphData & { readonly issues: readonly DataIssue[] } {
  const byId = new Map<string, GraphNode>();
  const issues: DataIssue[] = [];
  for (const node of nodes)
    if (!isNode(node)) issues.push({ kind: "unusable-node", node });
    else if (byId.has(node.id)) issues.push({ kind: "duplicate-node", node });
    else byId.set(node.id, node);
  const usable = edges.filter((edge) => {
    if (!isEdge(edge)) issues.push({ kind: "unusable-edge", edge });
    else if (byId.has(edge.source) && byId.has(edge.target)) return true;
    else issues.push({ kind: "dangling-edge", edge });
    return false;
  });
  return { nodes: [...byId.values()], edges: usable, issues };
}
