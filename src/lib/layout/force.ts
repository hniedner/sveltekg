import { UndirectedGraph } from "graphology";
import type { GraphData } from "../data.ts";
import { forceAtlas2, forceStep } from "./libraries.js";
import { onCircle, type Place, type Places } from "./place.js";

// Beyond these a layout would take many seconds (docs/decisions/002-graph-stack.md)
const iterations = (order: number) => (order > 2000 ? 120 : 250);
// To settle what has changed in a graph that stood already (docs/decisions/002-graph-stack.md)
const AGAIN = 30;
const overlapPasses = (order: number) =>
  Math.min(200, Math.ceil(1.4e5 / order));

const SIZE = 10;
// Nodes that are nearer than the first are pushed to the second, so that a pass that moves few is the last
const [NEAR, REACH] = [27, 28];
// So much further than that: then it takes fewer passes
const MORE = 1.3;
// The fields of a node in the array of ForceAtlas2: x and y come first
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

  // The library for this never comes to an end on trees: a node between two others goes to and fro. By x only those next
  // to a node in the order can be near
  #part(): void {
    const order = [...this.#index.values()].sort(
      (a, b) => this.#place(a)[0] - this.#place(b)[0],
    );
    let isDone = true;
    order.forEach((node, at) => {
      const [x] = this.#place(node);
      for (let i = at + 1; i < order.length; i += 1) {
        if (this.#place(order[i])[0] - x >= REACH) break;
        if (this.#push(node, order[i])) isDone = false;
      }
    });
    this.#passes = isDone ? 0 : this.#passes - 1;
  }

  // Two nodes away from each other, if they are too near; one that is held stays, and the other goes all the way
  #push(one: number, other: number): boolean {
    const [a, b] = [this.#place(one), this.#place(other)];
    const [x, y] = [b[0] - a[0], b[1] - a[1]];
    const far = Math.sqrt(x * x + y * y);
    const [first, second] = [one, other].map((n) => +!this.#held.has(n));
    if (far >= NEAR || first + second === 0) return false;
    // From one point they part to the sides
    const [right, up] = far > 0 ? [x / far, y / far] : [1, 0];
    const by = (MORE * (REACH - far)) / (first + second);
    a.set([a[0] - first * by * right, a[1] - first * by * up]);
    b.set([b[0] + second * by * right, b[1] + second * by * up]);
    return true;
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
