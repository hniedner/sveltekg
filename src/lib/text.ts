import type { GraphData } from "./data.ts";
import type { GraphEdge } from "./types.ts";

export interface TextItem {
  readonly text: string;
  readonly edges: readonly string[];
}

// "is_a: Organ"; the target alone when the edge names no relation
function edgeText(edge: GraphEdge, target: string): string {
  const relation = edge.label ?? edge.type;
  return relation ? `${relation}: ${target}` : target;
}

/** The graph as text: each node with the edges that leave it, both in the order of the data. */
export function graphAsText({ nodes, edges }: GraphData): TextItem[] {
  const items = new Map(
    nodes.map(({ id, label }) => [id, { text: label, edges: [] as string[] }]),
  );
  for (const edge of edges)
    items
      .get(edge.source)!
      .edges.push(edgeText(edge, items.get(edge.target)!.text));
  return [...items.values()];
}
