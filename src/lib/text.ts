import type { GraphEdge, GraphNode } from "./types.ts";

export interface TextItem {
  readonly text: string;
  readonly edges: readonly string[];
}

// "is_a: Organ"; the target alone when the edge names no relation; the target's id when no node has it
function edgeText(edge: GraphEdge, labels: ReadonlyMap<string, string>) {
  const target = labels.get(edge.target) ?? edge.target;
  const relation = edge.label ?? edge.type;
  return relation ? `${relation}: ${target}` : target;
}

/** The graph as text: each node with the edges that leave it, both in the order of the data. */
export function graphAsText(
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[],
): TextItem[] {
  const labels = new Map(nodes.map((node) => [node.id, node.label]));
  const leaving = new Map<string, string[]>();
  for (const edge of edges) {
    const texts = leaving.get(edge.source) ?? [];
    texts.push(edgeText(edge, labels));
    leaving.set(edge.source, texts);
  }
  return nodes.map(({ id, label }) => ({
    text: label,
    edges: leaving.get(id) ?? [],
  }));
}
