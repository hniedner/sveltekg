// A graph whose ids, types, labels and ends are all values that nothing else uses (test/foreign-keys.ts): numbers,
// BigInts, texts of digits only and long texts. An id is no BigInt, which is refused as one.
import type { GraphEdge, GraphNode, GraphViewProps } from "../src/lib/index.ts";
import { bigint, digits, number, text } from "./foreign-keys.ts";

const IDS = [number, text, digits];
const OTHERS = [number, text, digits, bigint];

/** The kinds in turn, so that each use of an id has all of them */
export const id = (i: number) => IDS[i % IDS.length](i);
export const TYPES = OTHERS.map((of, i) => of(100 + i));
const TYPE_WORDS = OTHERS.map((of, i) => of(110 + i));
const typeAt = (i: number) => TYPES[i % TYPES.length];
/** Of no node */
export const GONE = OTHERS.map((of, i) => of(90 + i));
/** Of every kind, as labels of nodes, of menu items and names of layouts */
export const WORDS = OTHERS.map((of, i) => of(80 + i));

export const nodes: GraphNode[] = Array.from({ length: 8 }, (_, i) => ({
  id: id(i),
  // Every second one a value of the next kind
  label: i % 2 ? `Node ${i}` : OTHERS[i / 2](200 + i),
  type: typeAt(i),
}));

const ENDS = [
  // A tree, two edges beside each other, a loop and a way back
  ...[
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 4],
    [2, 5],
    [5, 6],
    [6, 7],
  ],
  ...[
    [0, 1],
    [3, 3],
    [4, 0],
  ],
];
export const edges: GraphEdge[] = [
  ...ENDS.map(([from, to], i) => ({
    ...{ source: id(from), target: id(to), type: typeAt(i) },
    label: i % 3 ? TYPE_WORDS[i % TYPE_WORDS.length] : undefined,
  })),
  ...GONE.flatMap((gone) => [
    { source: gone, target: id(0) },
    { source: id(0), target: gone },
  ]),
  { source: GONE[1], target: GONE[0] },
];

/** With two nodes there twice */
export const doubled = [...nodes, nodes[0], nodes[1]];
/** The same in another order */
export const turned = {
  nodes: [...nodes].reverse().map((node) => ({ ...node })),
  edges: [...edges].reverse().map((edge) => ({ ...edge })),
};
/** Grown by two nodes, and without one */
export const grown = {
  nodes: [
    ...nodes.slice(0, 7),
    ...[8, 9].map((i) => ({ id: id(i), label: "", type: typeAt(i) })),
  ],
  edges: [
    ...edges,
    { source: id(1), target: id(8), type: TYPES[2] },
    { source: id(2), target: id(9), type: TYPES[3] },
  ],
};

const byType = <Of>(of: (index: number) => Of) =>
  Object.fromEntries(TYPES.map((type, i) => [type, of(i)]));
const words = byType((i) => ["Organ", "Vessel", "Region", "Part"][i]);
const colors = byType((i) => ({ color: `#${String(i + 1).repeat(6)}` }));

export const props = {
  ...{ nodes: doubled, edges, label: "Anatomy" },
  typeLabels: { node: words, edge: words },
  graphStyle: { nodeTypes: colors, edgeTypes: colors },
  selected: [id(0), id(1), id(2), ...GONE],
  spotlight: id(0),
  pointedNode: id(2),
  showNode: (node: GraphNode) => node.id !== id(4),
  showEdge: (edge: GraphEdge) => edge.target !== id(7),
} satisfies Partial<GraphViewProps<GraphNode>>;
