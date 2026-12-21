import type { GraphEdge, GraphNode } from "./types.ts";

export interface GraphData {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
}

/**
 * What of the application's data is a graph: the first of several nodes with one id, and the edges that have both
 * their nodes. The drawing, its text and the counts in its names all read this.
 */
export function usableData(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
): GraphData {
  const byId = new Map<string, GraphNode>();
  for (const node of nodes) if (!byId.has(node.id)) byId.set(node.id, node);
  return {
    nodes: [...byId.values()],
    edges: edges.filter((e) => byId.has(e.source) && byId.has(e.target)),
  };
}
