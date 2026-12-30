// What the list of a search shows: the nodes and the edges that match, and an entry that leads to more of them.
import { edgeKeys, Numbers, usableData } from "./data.js";
import { nodesFor, wayOf, type Switches } from "./find.js";
import {
  edgesFor,
  foldEdges,
  idTextOf,
  titleOf,
  type EdgeLine,
} from "./find-edges.js";
import { looksOf } from "./label-text.js";
import { timesIn, typeLabelsOf } from "./type-labels.js";
import type { GraphEdge, GraphNode, GraphTypeLabels } from "./types.ts";

export type Of = "nodes" | "edges";

interface Match {
  /** By it the entry is known again when the data or the matches change */
  readonly key: string;
  /** What the field says once it is chosen */
  readonly title: string;
  /** As it reads: a name, or the names at the ends of an edge with its relation between them */
  readonly parts: readonly string[];
  /** What tells it from one that looks the same */
  readonly beside: readonly string[];
}

export type Entry =
  | (Match & { readonly kind: "node"; readonly node: GraphNode })
  | (Match & { readonly kind: "edge"; readonly edge: GraphEdge })
  | {
      readonly kind: "more";
      readonly key: string;
      readonly of: Of;
      /** How many come with it */
      readonly count: number;
    };

export interface Found {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly EdgeLine[];
}

export interface Group {
  readonly of: Of;
  readonly total: number;
  /** How many of them are in the list */
  readonly shown: number;
  readonly entries: readonly Entry[];
  /** The place of its first entry in the whole list */
  readonly from: number;
}

/** How many of each are to be shown at least, once the user has asked for more or gone into the list */
export type Shown = Readonly<Partial<Record<Of, number>>>;

const DEFAULT = 10;
const TIMES = 10;
const MOST_AT_ONCE = 1000;

/** The next step: many times as many, but no more at once than a page makes quickly */
export const nextOf = (shown: number, total: number): number =>
  Math.min(total, shown * TIMES, shown + MOST_AT_ONCE);

// Of ten, five of each kind, and what one does not need is the other's. Each that has a match shows one
function firstOf(limit: unknown, nodes: number, edges: number) {
  // Nothing given is ten, and what is no number none
  const most = Math.max(0, Math.floor(Number(limit ?? DEFAULT) || 0));
  if (most === 0) return { nodes: 0, edges: 0 };
  const forNodes = Math.max(Math.ceil(most / 2), most - edges);
  const first = Math.min(nodes, forNodes);
  return { nodes: first, edges: Math.min(edges, Math.max(1, most - first)) };
}

// Between the parts of a line, which no name shows
const APART = "\u0000";

// Those that look like another one, by the place in the list
const areAlike = (looks: readonly string[]) => {
  const times = timesIn(looks);
  return (index: number) => times[index] > 1;
};

function nodeEntries(nodes: readonly GraphNode[], ids: Numbers): Entry[] {
  const titles = nodes.map(titleOf);
  const isAlike = areAlike(titles.map(looksOf));
  return nodes.map((node, index) => {
    const title = titles[index];
    const id = idTextOf(node.id);
    const beside = isAlike(index) && title !== id ? [id] : [];
    const key = `node ${ids.of(node.id)}`;
    return { kind: "node", key, node, title, parts: [title], beside };
  });
}

const only = (isSo: boolean, ...texts: string[]) =>
  isSo ? texts.filter(Boolean) : [];

// What stands beside each edge: the type where it is why the edge is found, or tells it from one that looks the same, the ids
// where that does not, and the type as the data have it where another type has the same words
function besidesOf(lines: readonly EdgeLine[], looks: readonly string[]) {
  const idsOf = ({ edge }: EdgeLine) =>
    [edge.source, edge.target].map(idTextOf);
  const typed = looks.map((look, i) => look + APART + lines[i].type);
  const known = typed.map((look, i) => [look, ...idsOf(lines[i])].join(APART));
  const [isAlike, isTwin, isSame] = [looks, typed, known].map(areAlike);
  return lines.map((line, i) => {
    const given = idTextOf(line.edge.type ?? "");
    return [
      ...only(isAlike(i) || line.isByType, line.type),
      ...only(isTwin(i), ...idsOf(line)),
      ...only(isSame(i) && given !== line.type, given),
    ];
  });
}

function edgeEntries(
  lines: readonly EdgeLine[],
  keyOf: ReturnType<typeof edgeKeys>,
): Entry[] {
  const looks = lines.map(({ from, relation, to }) =>
    [from, relation, to].map(looksOf).join(APART),
  );
  const besides = besidesOf(lines, looks);
  return lines.map(({ edge, from, relation, to }, i) => {
    const key = `edge ${keyOf(edge, edge.type, edge.label, edge.id)}`;
    const parts = [from, relation, to].filter(Boolean);
    const title = relation || parts.join(" ");
    return { kind: "edge", key, edge, title, parts, beside: besides[i] };
  });
}

function groupOf(of: Of, entries: Entry[], total: number) {
  const shown = entries.length;
  const count = shown === 0 ? 0 : nextOf(shown, total) - shown;
  const more: Entry = { kind: "more", key: `more ${of}`, of, count };
  return {
    of,
    total,
    shown,
    entries: count > 0 ? [...entries, more] : entries,
  };
}

interface Asked extends Switches {
  readonly typeLabels: GraphTypeLabels | undefined;
  readonly query: string;
}

/** Finds what matches. What it knows entries by stays the same when the data are others */
export class Matches {
  // Of what has been in the list, and not of all that is searched
  readonly #ids = new Numbers();
  readonly #keyOf = edgeKeys(true);

  /** All nodes and edges that match, the best first */
  of(
    nodes: readonly GraphNode[],
    edges: readonly GraphEdge[] | undefined,
    { typeLabels, query, ...switches }: Asked,
  ): Found {
    const way = wayOf(switches);
    const wanted = way.read(query);
    if (wanted === "") return { nodes: [], edges: [] };
    const data = usableData(nodes, edges ?? []);
    const words = typeLabelsOf(typeLabels).edge;
    return {
      nodes: nodesFor(data.nodes, wanted, way),
      edges: edgesFor(foldEdges(data, words, way), wanted, way),
    };
  }

  /** What of them the list shows */
  groups({ nodes, edges }: Found, limit: unknown, shown: Shown): Group[] {
    const first = firstOf(limit, nodes.length, edges.length);
    const some = nodes.slice(0, Math.max(first.nodes, shown.nodes ?? 0));
    const lines = edges.slice(0, Math.max(first.edges, shown.edges ?? 0));
    const ofNodes = groupOf(
      "nodes",
      nodeEntries(some, this.#ids),
      nodes.length,
    );
    const ofEdges = groupOf(
      "edges",
      edgeEntries(lines, this.#keyOf),
      edges.length,
    );
    return [
      { ...ofNodes, from: 0 },
      { ...ofEdges, from: ofNodes.entries.length },
    ].filter(({ total }) => total > 0);
  }
}
