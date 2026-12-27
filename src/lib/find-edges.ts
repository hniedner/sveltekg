// The edges as a search finds and writes them.
import { edgeKeys, givenOf, knownAs, type GraphData } from "./data.js";
import { fold, ranked, rankIn } from "./find.js";
import { kept, seenIn, written } from "./label-text.js";
import { textOfType } from "./type-labels.js";
import type { GraphEdge, GraphNode } from "./types.ts";

/** The text of a node in a list: its label, or its id where that shows nothing */
export const titleOf = ({ label, id }: GraphNode): string =>
  seenIn(label) ? label : idTextOf(id);
export const idTextOf = (id: string): string => kept(String(givenOf(id)));

/** An edge as it reads in a list */
export interface EdgeLine {
  /** The same for the same edge, also in other data */
  readonly key: string;
  readonly edge: GraphEdge;
  readonly from: string;
  readonly relation: string;
  readonly to: string;
  /** The words for its type where its label stands in their place */
  readonly type: string;
  /** Its type is why it is found, and not to be seen otherwise */
  readonly isByType: boolean;
}

interface Folded {
  readonly line: EdgeLine;
  readonly from: string;
  readonly to: string;
  readonly label: string;
  readonly type: string;
  readonly whole: string;
}

type Words = Readonly<Record<string, string>> | undefined;

// What many edges have is made once
function once<Made>(make: (text: string) => Made): (text: string) => Made {
  const made = new Map<string, Made>();
  return (text) => {
    const key = knownAs(text);
    const there = made.get(key) ?? make(text);
    made.set(key, there);
    return there;
  };
}

/** What tells the edges apart, for as long as a search is on the page */
export type EdgeKeys = ReturnType<typeof edgeKeys>;

/** Each edge once, as it is drawn: real data often have one several times */
export function foldEdges(
  { nodes, edges }: GraphData,
  words: Words,
  keyOf: EdgeKeys,
): Folded[] {
  const names = new Map(nodes.map((node) => [node.id, written(titleOf(node))]));
  const folded = once(fold);
  const seen = new Set<string>();
  const lineOf = (edge: GraphEdge, key: string): Folded => {
    const own = seenIn(edge.label) ? kept(edge.label!) : "";
    const type = textOfType(words, edge.type) ?? "";
    const [from, to] = [names.get(edge.source)!, names.get(edge.target)!];
    const relation = own || type;
    return {
      line: {
        key,
        edge,
        from,
        relation,
        to,
        type: own && type,
        isByType: false,
      },
      from: folded(from),
      to: folded(to),
      label: folded(own),
      type: folded(type),
      whole: [from, relation, to].map(folded).filter(Boolean).join(" "),
    };
  };
  return edges.flatMap((edge) => {
    const key = keyOf(edge, edge.type, edge.label);
    if (seen.has(key)) return [];
    seen.add(key);
    return [lineOf(edge, key)];
  });
}

// Across the whole line, but not in the name of a node alone, which would bring all its edges
const runsAcross = ({ whole, from, to }: Folded, wanted: string) =>
  whole.includes(wanted) && !from.includes(wanted) && !to.includes(wanted);

function rankOf(it: Folded, wanted: string): number | undefined {
  const rank = rankIn(it.label, wanted);
  if (rank !== undefined) return rank;
  if (it.type.includes(wanted)) return 3;
  return runsAcross(it, wanted) ? 4 : undefined;
}

/** All edges that match, the best first */
export const edgesFor = (
  edges: readonly Folded[],
  wanted: string,
): EdgeLine[] =>
  ranked(edges, (it) => rankOf(it, wanted)).map(({ line, label, type }) => ({
    ...line,
    isByType: type.includes(wanted) && !label.includes(wanted),
  }));
