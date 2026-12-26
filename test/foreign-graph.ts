// A graph whose ids, types, labels and ends are all values that nothing else uses (test/foreign-keys.ts).
import type { GraphEdge, GraphNode, GraphViewProps } from "../src/lib/index.ts";
import { number, text } from "./foreign-keys.ts";

/** Numbers and texts in turn, so that each use of an id or a type has both */
export const id = (i: number) => (i % 2 ? text(i) : number(i));
export const TYPES = [number(100), text(101)];
const TYPE_WORDS = [number(102), text(103)];
/** Of no node */
export const GONE = [number(90), text(91)];

export const nodes: GraphNode[] = Array.from({ length: 8 }, (_, i) => ({
  ...{ id: id(i), label: i % 3 ? `Node ${i}` : number(200 + i) },
  type: TYPES[i % 2],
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
    ...{ source: id(from), target: id(to), type: TYPES[i % 2] },
    label: i % 3 ? TYPE_WORDS[i % 2] : undefined,
  })),
  { source: GONE[0], target: id(0) },
  { source: id(0), target: GONE[1] },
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
    ...[8, 9].map((i) => ({ id: id(i), label: "", type: TYPES[i % 2] })),
  ],
  edges: [
    ...edges,
    { source: id(1), target: id(8), type: TYPES[0] },
    { source: id(2), target: id(9), type: TYPES[1] },
  ],
};

const words = { [TYPES[0]]: "Organ", [TYPES[1]]: "Vessel" };
const colors = {
  [TYPES[0]]: { color: "#111111" },
  [TYPES[1]]: { color: "#222222" },
};

export const props = {
  ...{ nodes: doubled, edges, label: "Anatomy" },
  typeLabels: { node: words, edge: words },
  graphStyle: { nodeTypes: colors, edgeTypes: colors },
  selected: [id(0), id(1), GONE[0], GONE[1]],
  spotlight: id(0),
  pointedNode: id(2),
  showNode: (node: GraphNode) => node.id !== id(4),
  showEdge: (edge: GraphEdge) => edge.target !== id(7),
} satisfies Partial<GraphViewProps<GraphNode>>;
