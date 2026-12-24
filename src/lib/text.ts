import type { GraphData } from "./data.ts";
import { written } from "./label-text.js";
import { textOfType } from "./type-labels.js";
import type { GraphNode } from "./types.ts";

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

function put(
  groups: Groups,
  relation: string | undefined,
  node: GraphNode,
): void {
  const nodes = groups.get(relation) ?? [];
  groups.set(relation, nodes);
  nodes.push(node);
}

const listed = (groups: Groups): TextGroup[] =>
  [...groups].map(([relation, nodes]) => ({ relation, nodes }));

/**
 * The graph as text: each node with its edges, grouped by relation, all in the order of the data. `edgeLabels` are the
 * words for the types of the edges
 */
export function graphAsText(
  { nodes, edges }: GraphData,
  edgeLabels?: Readonly<Record<string, string>>,
): TextEntry[] {
  const items = new Map(
    nodes.map((node) => [
      node.id,
      { node, leaving: new Map() as Groups, arriving: new Map() as Groups },
    ]),
  );
  for (const edge of edges) {
    const from = items.get(edge.source)!;
    const to = items.get(edge.target)!;
    const relation =
      edge.label || textOfType(edgeLabels, edge.type) || undefined;
    put(from.leaving, relation, to.node);
    put(to.arriving, relation, from.node);
  }
  return [...items.values()].map(({ node, leaving, arriving }) => ({
    node,
    leaving: listed(leaving),
    arriving: listed(arriving),
  }));
}

// So many letters of names, or a server's page is larger than what it is for
const MOST_LETTERS = 500_000;

const lettersOf = (groups: readonly TextGroup[]): number =>
  groups
    .flatMap(({ nodes }) => nodes)
    .reduce((sum, { label }) => sum + written(label).length, 0);

/** Whether a server's page is to have them. The name of a node is in its own entry in full, and once for each edge */
export const isShort = (entries: readonly TextEntry[]): boolean =>
  entries.reduce(
    (sum, { node, leaving, arriving }) =>
      sum +
      String(node.label ?? "").length +
      lettersOf(leaving) +
      lettersOf(arriving),
    0,
  ) <= MOST_LETTERS;
