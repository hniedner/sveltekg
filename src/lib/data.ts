import type { DataIssue, GraphEdge, GraphNode } from "./types.ts";

export interface GraphData {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
}

/**
 * What of the application's data is a graph: the first of several nodes with one id, and the edges that have both
 * their nodes. The drawing, its text and the counts in its names all read this. The rest is in `issues`.
 */
export function usableData(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
): GraphData & { readonly issues: readonly DataIssue[] } {
  const byId = new Map<string, GraphNode>();
  const issues: DataIssue[] = [];
  for (const node of nodes)
    if (byId.has(node.id)) issues.push({ kind: "duplicate-node", node });
    else byId.set(node.id, node);
  const usable = edges.filter((edge) => {
    if (byId.has(edge.source) && byId.has(edge.target)) return true;
    issues.push({ kind: "dangling-edge", edge });
    return false;
  });
  return { nodes: [...byId.values()], edges: usable, issues };
}
