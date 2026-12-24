import type { GraphData } from "./data.ts";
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

// So many letters, or a server's page is larger than what it is for
const MOST_LETTERS = 500_000;

const lengthOf = (text: string | undefined): number =>
  String(text ?? "").length;

const lettersOf = (
  { node, leaving, arriving }: TextEntry,
  links: ReadonlyMap<GraphNode, string>,
): number => {
  const groups = [...leaving, ...arriving];
  const texts = [
    ...[node.label, node.type],
    ...groups.map(({ relation }) => relation),
    ...groups.flatMap(({ nodes }) => nodes.map((other) => links.get(other))),
  ];
  return texts.reduce((sum, text) => sum + lengthOf(text), 0);
};

/** Whether a server's page is to have them. `links`: what a node is called at the other end of an edge */
export const isShort = (
  entries: readonly TextEntry[],
  links: ReadonlyMap<GraphNode, string>,
): boolean =>
  entries.reduce((sum, entry) => sum + lettersOf(entry, links), 0) <=
  MOST_LETTERS;
