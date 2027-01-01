import { knownAs, Numbers, type GraphData } from "./data.js";
import { seenIn } from "./label-text.js";
import { own } from "./own.js";
import { listKeys, nameOfType, timesIn } from "./type-labels.js";
import type { GraphEdge, GraphNode, GraphViewMessages } from "./types.ts";

/** The nodes at the other ends of the edges with one relation; parallel edges count each time */
export interface TextGroup {
  readonly relation: string | undefined;
  readonly nodes: readonly GraphNode[];
  /** The edge to each of them, where those are asked for */
  readonly edges?: readonly GraphEdge[] | undefined;
}

export interface TextEntry {
  readonly node: GraphNode;
  readonly leaving: readonly TextGroup[];
  readonly arriving: readonly TextGroup[];
}

type Group = {
  relation: string | undefined;
  nodes: GraphNode[];
  edges?: GraphEdge[];
};
type Groups = Map<string | undefined, Group>;

function put(
  groups: Groups,
  relation: string | undefined,
  node: GraphNode,
  edge?: GraphEdge,
): void {
  const key = knownAs(relation);
  const group = groups.get(key) ?? { relation, nodes: [] };
  groups.set(key, group);
  group.nodes.push(node);
  if (edge) (group.edges ??= []).push(edge);
}

const listed = (groups: Groups): TextGroup[] => [...groups.values()];

type Items = ReadonlyMap<
  string,
  { node: GraphNode; leaving: Groups; arriving: Groups }
>;

// An edge is read at both its ends
function enter(
  items: Items,
  edge: GraphEdge,
  edgeLabels: Readonly<Record<string, string>> | undefined,
  withEdges: boolean,
): void {
  const from = items.get(edge.source)!;
  const to = items.get(edge.target)!;
  const relation =
    (seenIn(edge.label) && edge.label) ||
    nameOfType(edgeLabels, edge.type) ||
    undefined;
  put(from.leaving, relation, to.node, withEdges ? edge : undefined);
  put(to.arriving, relation, from.node);
}

/**
 * The graph as text: each node with its edges, grouped by relation, all in the order of the data. `edgeLabels` are the
 * words for the types of the edges. `withEdges`: what leaves a node has the edge to each node beside it
 */
export function graphAsText(
  { nodes, edges }: GraphData,
  edgeLabels?: Readonly<Record<string, string>>,
  withEdges = false,
): TextEntry[] {
  const items = new Map(
    nodes.map((node) => [
      node.id,
      { node, leaving: new Map() as Groups, arriving: new Map() as Groups },
    ]),
  );
  for (const edge of edges) enter(items, edge, edgeLabels, withEdges);
  return [...items.values()].map(({ node, leaving, arriving }) => ({
    node,
    leaving: listed(leaving),
    arriving: listed(arriving),
  }));
}

// The keys of edges that have a name: what each of them says. Of several that say the same each has its own, by the
// application's object, and keeps it whether the others go or come. One that was there alone has the name itself, until
// another one has been there alone: then that one has it on the page
function edgeNames(): (
  names: readonly string[],
  edges: readonly GraphEdge[],
) => string[] {
  const known = new WeakMap<object, string>();
  const numbers = new WeakMap<object, number>();
  const holders = new Map<string, number>();
  let count = 0;
  const keyOf = (name: string, isAlone: boolean, edge: object): string => {
    const number = numbers.get(edge) ?? (count += 1);
    numbers.set(edge, number);
    const before = known.get(edge) ?? "";
    const anew = isAlone ? name : `${name} of ${number}`;
    const key = holders.get(before) === number ? before : anew;
    known.set(edge, key);
    holders.set(key, number);
    return key;
  };
  return (names, edges) => {
    const times = timesIn(names);
    return names.map((name, at) =>
      keyOf(name, times[at] === 1, own<object>(edges[at])),
    );
  };
}

/**
 * What tells the names in a group apart. With edges, which have a button each, by those: once an edge is gone its button
 * goes, and the key that follows presses that of no other. An edge without an id is known by what it says, so that it
 * keeps its button where the data come anew, and where several say the same, by the application's own object. One function
 * for a list, which knows them again
 */
export function rowKeys(): (
  nodes: readonly GraphNode[],
  edges: readonly GraphEdge[] | undefined,
) => string[] {
  const keysOf = listKeys();
  const numbers = new Numbers();
  const namesOf = edgeNames();
  const nameOf = ({ id, source, target, type, label }: GraphEdge) =>
    id === undefined
      ? [source, target, type, label].map((one) => numbers.of(one)).join(" ")
      : `id ${numbers.of(id)}`;
  return (nodes, edges) =>
    keysOf(
      edges ? namesOf(edges.map(nameOf), edges) : nodes.map(({ id }) => id),
    );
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

/** How an entry is written in words alone */
export const inWords =
  (
    words: GraphViewMessages,
    sayOf: (node: GraphNode) => string,
    otherEnd: (node: GraphNode, edge: GraphEdge | undefined) => string,
  ) =>
  ({ node, leaving, arriving }: TextEntry): WrittenEntry => {
    const line = (heading: string, { nodes, edges }: TextGroup) => ({
      heading,
      names: nodes.map((other, at) => otherEnd(other, edges?.[at])),
    });
    return {
      key: node.id,
      title: sayOf(node),
      lines: [
        ...leaving.map((to) => line(words.leaving(to.relation), to)),
        ...arriving.map((by) => line(words.arriving(by.relation), by)),
      ],
    };
  };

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
