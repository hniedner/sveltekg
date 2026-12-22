import { UndirectedGraph } from "graphology";
import type { GraphData } from "../data.ts";
import { forceAtlas2, forceStep, MARGIN, noverlapStep } from "./libraries.js";
import { boxOf, onCircle, type Place, type Places } from "./place.js";

// Beyond these a layout would take many seconds (docs/decisions/002-graph-stack.md)
const iterations = (order: number) => (order > 2000 ? 120 : 250);
// To settle what has changed in a graph that stood already (docs/decisions/002-graph-stack.md)
const AGAIN = 60;
const overlapPasses = (order: number) => Math.min(50, Math.ceil(1e5 / order));

const SIZE = 10;
// Where two nodes no longer overlap, with the passes' margin around each
const REACH = 2 * (SIZE + MARGIN);
// The fields of a node in the array of ForceAtlas2: x and y come first, as in that of the passes, which has a size after
const FIELDS = 10;
const FIXED = 9;

// The nodes on a circle in the order of the data, so the same data give the same places; nodes that start on one point
// would never part
const inCircle = ({ nodes: { length } }: GraphData) =>
  onCircle({ x: 0, y: 0 }, 10 * Math.sqrt(length), length);

function startOf(
  { edges }: GraphData,
  places: readonly Place[],
  index: Map<string, number>,
) {
  const graph = new UndirectedGraph<{ x: number; y: number; size: number }>();
  places.forEach((place, at) =>
    graph.addNode(String(at), { ...place, size: SIZE }),
  );
  for (const { source, target } of edges)
    if (source !== target)
      graph.mergeEdge(String(index.get(source)), String(index.get(target)));
  return graph;
}

/**
 * ForceAtlas2, then passes against overlap, one iteration at a time. The arrays are kept in between: they hold the
 * nodes' speeds, without which the graph ends as a tangle.
 */
export class ForceRun {
  readonly #index: Map<string, number>;
  readonly #settings: object;
  readonly #nodes: Float32Array;
  readonly #edges: Float32Array;
  #iterations = 0;
  #passes = 0;
  readonly #held = new Map<number, Place>();

  /** From `before` it is a short run, which moves nodes that stand well only a little */
  constructor(data: GraphData, before?: Places) {
    const { length } = data.nodes;
    this.#index = new Map(data.nodes.map(({ id }, at) => [id, at]));
    const graph = startOf(
      data,
      before ? data.nodes.map(({ id }) => before.get(id)!) : inCircle(data),
      this.#index,
    );
    this.#settings = {
      ...forceAtlas2.inferSettings(graph),
      barnesHutOptimize: length > 500,
      // Heeding sizes from the start keeps nodes from passing each other, and the graph a tangle: a tree of 200 nodes
      // kept 8,744 crossings instead of 2 (measured). The passes afterwards part what overlaps
      adjustSizes: false,
    };
    ({ nodes: this.#nodes, edges: this.#edges } = forceStep.arrays(graph));
    if (length === 0) return;
    this.#iterations = before ? AGAIN : iterations(length);
    this.#passes = overlapPasses(length);
  }

  get done(): boolean {
    return this.#iterations + this.#passes === 0;
  }

  /** The next iteration; nothing once it is done */
  step(): void {
    if (this.#iterations > 0) this.#pull();
    else if (this.#passes > 0) this.#part();
  }

  #pull(): void {
    forceStep.run(this.#settings, this.#nodes, this.#edges);
    this.#iterations -= 1;
  }

  // The library moves the later of two nodes that overlap, so the held ones come first; they stay where they are
  #part(): void {
    const free = [...this.#index.values()].filter(
      (node) => !this.#held.has(node),
    );
    const held = this.#heldAmong(free);
    const places = new Float32Array(
      [...held, ...free].flatMap((node) => [...this.#place(node), SIZE]),
    );
    const parted = noverlapStep(places);
    free.forEach((node, index) => {
      const at = (held.length + index) * 3;
      this.#nodes.set(places.subarray(at, at + 2), node * FIELDS);
    });
    this.#passes = parted ? 0 : this.#passes - 1;
  }

  // The held nodes that can overlap a free one. One far out would make a pass many times slower
  #heldAmong(free: number[]): number[] {
    const { x, y } = boxOf(
      new Map(
        free.map((node) => {
          const [x, y] = this.#place(node);
          return [String(node), { x, y }];
        }),
      ),
    );
    const within = ([low, high]: [number, number], value: number) =>
      value > low - REACH && value < high + REACH;
    return [...this.#held.keys()].filter((node) => {
      const [atX, atY] = this.#place(node);
      return within(x, atX) && within(y, atY);
    });
  }

  #place(node: number): Float32Array {
    return this.#nodes.subarray(node * FIELDS, node * FIELDS + 2);
  }

  /** Puts a node somewhere for good; the others go on around it */
  hold(id: string, place: Place): void {
    const node = this.#index.get(id);
    if (node === undefined) return;
    this.#held.set(node, place);
    this.#nodes.set([place.x, place.y], node * FIELDS);
    this.#nodes[node * FIELDS + FIXED] = 1;
  }

  /** Where the nodes stand now */
  places(): Places {
    const at = (node: number): Place => {
      const [x, y] = this.#place(node);
      return this.#held.get(node) ?? { x, y };
    };
    return new Map([...this.#index].map(([id, node]) => [id, at(node)]));
  }
}

/** The whole run at once */
export function force(data: GraphData): Places {
  const run = new ForceRun(data);
  while (!run.done) run.step();
  return run.places();
}
