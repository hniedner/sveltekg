// @vitest-environment node
// Node's hash of a number has no seed, so that whoever sends the data can choose numbers that it all puts in one place of a
// Map or a Set, and of a BigInt it takes the low 64 bits alone. Thousands of them hold a server up no longer than as many others do.
import { render } from "svelte/server";
import { expect, test } from "vitest";
import { collidingNumbers } from "../../test/long-texts.ts";
import {
  findNodes,
  GraphLegend,
  GraphView,
  type GraphEdge,
  type GraphLegendProps,
  type GraphNode,
  type GraphViewProps,
} from "./index.ts";

const MANY = 30_000;
// Where the numbers are only looked up it takes more of them to tell
const MORE = 60_000;

// Ids and types that are numbers, as a database hands them over, though the types say texts
const flat = (numbers: number[]): string[] =>
  JSON.parse(JSON.stringify(numbers)) as string[];

const TWO = [
  { id: "a", label: "Heart" },
  { id: "b", label: "Aorta" },
];
const view = (props: Partial<GraphViewProps>) =>
  render(GraphView, {
    props: { nodes: TWO, edges: [], label: "Anatomy", ...props },
  }).body;
const legend = (props: GraphLegendProps) =>
  render(GraphLegend, { props: { ontoggle: () => undefined, ...props } }).body;

const nodesOf = (ids: readonly string[]): GraphNode[] =>
  ids.map((id) => ({ id, label: "" }));
const ring = (ids: readonly string[]): GraphEdge[] =>
  ids.map((source, i) => ({ source, target: ids[(i + 1) % ids.length] }));

/** What is timed, made of these numbers; it answers with what is to be seen of them */
type Scene = (values: string[]) => () => string;

type Row = [string, number, Scene, RegExp];
const ROWS: Row[] = [
  [
    "ids of nodes with edges between them",
    MANY,
    (ids) => {
      const props = { nodes: nodesOf(ids), edges: ring(ids) };
      return () => view(props);
    },
    /30000 nodes, 30000 edges/,
  ],
  [
    "ids of nodes",
    MANY,
    (ids) => {
      const nodes = nodesOf(ids);
      return () => view({ nodes });
    },
    /30000 nodes, 0 edges/,
  ],
  [
    "types of nodes",
    MANY,
    (values) => {
      const nodes = values.map((type, i) => ({ id: `${i}`, label: "", type }));
      return () => view({ nodes });
    },
    /30000 nodes, 0 edges/,
  ],
  [
    "labels of nodes",
    MANY,
    (values) => {
      const nodes = values.map((label, i) => ({ id: `${i}`, label }));
      return () => view({ nodes });
    },
    /30000 nodes, 0 edges/,
  ],
  [
    "types of edges",
    MANY,
    (values) => {
      const edges = values.map((type) => ({
        ...{ source: "a", target: "b", type },
      }));
      return () => view({ edges });
    },
    /2 nodes, 30000 edges/,
  ],
  [
    "labels of edges",
    MORE,
    (values) => {
      const edges = values.map((label) => ({
        ...{ source: "a", target: "b", label },
      }));
      return () => view({ edges });
    },
    /2 nodes, 60000 edges/,
  ],
  [
    "sources that are no node's",
    MANY,
    (ids) => {
      const edges = ids.map((source) => ({ source, target: "a" }));
      return () => view({ edges });
    },
    /2 nodes, 0 edges/,
  ],
  [
    "targets that are no node's",
    MANY,
    (ids) => {
      const edges = ids.map((target) => ({ source: "a", target }));
      return () => view({ edges });
    },
    /2 nodes, 0 edges/,
  ],
  [
    "ids in `selected`",
    MORE,
    (selected) => () => view({ selected }),
    /2 nodes, 0 edges/,
  ],
  [
    "ids of a graph of which `showNode` hides one",
    MANY,
    (ids) => {
      const props = {
        ...{ nodes: nodesOf(ids), edges: ring(ids) },
        showNode: ({ id }: GraphNode) => id !== ids[0],
      };
      return () => view(props);
    },
    /29999 nodes, 29998 edges/,
  ],
  [
    "types of nodes in a legend",
    MANY,
    (nodeTypes) => () => legend({ nodeTypes, edgeTypes: [] }),
    /skg-toggle/,
  ],
  [
    "types of edges in a legend",
    MANY,
    (edgeTypes) => () => legend({ nodeTypes: [], edgeTypes }),
    /skg-toggle/,
  ],
  [
    "hidden types of nodes",
    MORE,
    (node) => () =>
      legend({ nodeTypes: [node[0]], edgeTypes: [], hidden: { node } }),
    /aria-pressed="false"/,
  ],
  [
    "hidden types of edges",
    MORE,
    (edge) => () =>
      legend({ nodeTypes: [], edgeTypes: [edge[0]], hidden: { edge } }),
    /aria-pressed="false"/,
  ],
  [
    "ids of nodes that are searched",
    MANY,
    (ids) => {
      const nodes = nodesOf(ids);
      return () => `found ${findNodes(nodes, "nothing of this").total}`;
    },
    /found 0/,
  ],
];

/** How long the scene takes with the hostile values and with the others, and what it answers then */
function compared(
  scene: Scene,
  hostile: () => string[],
  others: () => string[],
) {
  const timed = (values: string[]) => {
    const act = scene(values);
    const from = performance.now();
    const body = act();
    return { body, took: performance.now() - from };
  };
  timed(others());
  const plain = timed(others()).took;
  // The quicker of two: a pause of the machine's own is not in both, and the fault would be
  const [one, two] = [timed(hostile()), timed(hostile())];
  return { ...(one.took < two.took ? one : two), plain };
}

test.each(ROWS)(
  "chosen numbers as %s hold a server up no longer than others",
  (_, count, scene, seen) => {
    const others = () => Array.from({ length: count }, (_, i) => i + 1);
    const { body, took, plain } = compared(
      scene,
      () => flat(collidingNumbers(count)),
      () => flat(others()),
    );
    // By the fault it was seconds; a busy machine makes both slower
    expect(took).toBeLessThan(3 * plain + 500);
    expect(body).toMatch(seen);
  },
  60_000,
);

// An id is no BigInt, so these are what one can be. The hash of a BigInt is that of its low 64 bits
const AS_BIGINT = [
  "types of nodes",
  "labels of nodes",
  "types of edges",
  "labels of edges",
  "sources that are no node's",
  "targets that are no node's",
  "ids in `selected`",
  "types of nodes in a legend",
  "types of edges in a legend",
  "hidden types of nodes",
  "hidden types of edges",
];

test.each(ROWS.filter(([as]) => AS_BIGINT.includes(as)))(
  "BigInts equal in their low 64 bits as %s hold a server up no longer than small ones",
  (_, __, scene, seen) => {
    const bigints = (of: (i: bigint) => bigint) => () =>
      Array.from({ length: MANY }, (_, i) =>
        of(BigInt(i + 1)),
      ) as unknown as string[];
    const { body, took, plain } = compared(
      scene,
      bigints((i) => (i << 64n) + 1n),
      bigints((i) => i),
    );
    expect(took).toBeLessThan(3 * plain + 500);
    // As many of them as there are is what each scene was made for
    expect(body).toMatch(new RegExp(seen.source.replace("60000", "30000")));
  },
  60_000,
);
