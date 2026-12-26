import type { GraphData } from "./data.ts";
import { seenIn, written } from "./label-text.js";
import { nameOfType } from "./type-labels.js";
import type { GraphNode } from "./types.ts";

/** The nodes at the other ends of the edges with one relation; parallel edges count each time */
export interface TextGroup {
  /** What tells it from the others of its node */
  readonly key: string | undefined;
  /** As it is written, at both ends of each edge */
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

// By the whole relation, of which no more is written than of a name at the other end
const listed = (groups: Groups): TextGroup[] =>
  [...groups].map(([key, nodes]) => ({
    key,
    relation: key && written(key),
    nodes,
  }));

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
      (seenIn(edge.label) && edge.label) ||
      nameOfType(edgeLabels, edge.type) ||
      undefined;
    put(from.leaving, relation, to.node);
    put(to.arriving, relation, from.node);
  }
  return [...items.values()].map(({ node, leaving, arriving }) => ({
    node,
    leaving: listed(leaving),
    arriving: listed(arriving),
  }));
}

/** An entry as it is written in a server's page: its node, and each of its relations with the names of its nodes */
export interface WrittenEntry {
  readonly key: string;
  readonly title: string;
  readonly lines: readonly {
    readonly heading: string;
    readonly names: readonly string[];
  }[];
}

// So many letters, or a server's page is larger than what it is for
const MOST_LETTERS = 500_000;

const lettersOf = ({ title, lines }: WrittenEntry): number =>
  lines
    .flatMap(({ heading, names }) => [heading, ...names])
    .reduce((sum, text) => sum + text.length, title.length);

/**
 * The entries as `write` has them, or none where they have too many letters. It is what is written that counts, since one
 * long text in the data, or in the words for them, may stand in the page at each node
 */
export function writtenEntries(
  entries: readonly TextEntry[],
  write: (entry: TextEntry) => WrittenEntry,
): WrittenEntry[] {
  const all: WrittenEntry[] = [];
  let left = MOST_LETTERS;
  for (const entry of entries) {
    const one = write(entry);
    left -= lettersOf(one);
    if (left < 0) return [];
    all.push(one);
  }
  return all;
}
