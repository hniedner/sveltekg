import type { GraphData } from "./data.ts";
import type { GraphEdge, GraphNode } from "./types.ts";

/** The nodes at the other ends of the edges with one relation; parallel edges count each time */
export interface TextGroup {
  readonly relation: string | undefined;
  readonly nodes: readonly GraphNode[];
}

export interface TextEntry {
  readonly node: GraphNode;
  readonly leaving: readonly TextGroup[];
  readonly arriving: readonly TextGroup[];
}

type Groups = Map<string | undefined, GraphNode[]>;

const relationOf = ({ label, type }: GraphEdge) => label || type || undefined;

function put(groups: Groups, edge: GraphEdge, node: GraphNode): void {
  const relation = relationOf(edge);
  const nodes = groups.get(relation) ?? [];
  groups.set(relation, nodes);
  nodes.push(node);
}

const listed = (groups: Groups): TextGroup[] =>
  [...groups].map(([relation, nodes]) => ({ relation, nodes }));

/** The graph as text: each node with its edges, grouped by relation, all in the order of the data */
export function graphAsText({ nodes, edges }: GraphData): TextEntry[] {
  const items = new Map(
    nodes.map((node) => [
      node.id,
      { node, leaving: new Map() as Groups, arriving: new Map() as Groups },
    ]),
  );
  for (const edge of edges) {
    const from = items.get(edge.source)!;
    const to = items.get(edge.target)!;
    put(from.leaving, edge, to.node);
    put(to.arriving, edge, from.node);
  }
  return [...items.values()].map(({ node, leaving, arriving }) => ({
    node,
    leaving: listed(leaving),
    arriving: listed(arriving),
  }));
}
