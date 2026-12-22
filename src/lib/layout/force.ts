import { UndirectedGraph } from "graphology";
import type { GraphData } from "../data.ts";
import { forceAtlas2, forceStep, noverlapStep } from "./libraries.js";
import { onCircle, type Place, type Places } from "./place.js";

// Beyond these a layout would take many seconds (docs/decisions/002-graph-stack.md)
const iterations = (order: number) => (order > 2000 ? 120 : 250);
const overlapPasses = (order: number) => Math.min(50, Math.ceil(1e5 / order));

const SIZE = 10;
// The fields of a node in the arrays the libraries work on: x and y first in both
const FORCE = { fields: 10, fixed: 9 };
const OVERLAP = { fields: 3 };

// The nodes on a circle in the order of the data, so the same data give the same places; nodes that start on one point
// would never part
function startOf({ nodes, edges }: GraphData, index: Map<string, number>) {
  const { length } = nodes;
  const graph = new UndirectedGraph<{ x: number; y: number; size: number }>();
  onCircle({ x: 0, y: 0 }, 10 * Math.sqrt(length), length).forEach(
    (place, at) => graph.addNode(String(at), { ...place, size: SIZE }),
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
  #apart: Float32Array | undefined;
  #iterations = 0;
  #passes = 0;
  readonly #held = new Map<number, Place>();

  constructor(data: GraphData) {
    const { length } = data.nodes;
    this.#index = new Map(data.nodes.map(({ id }, at) => [id, at]));
    const graph = startOf(data, this.#index);
    this.#settings = {
      ...forceAtlas2.inferSettings(graph),
      barnesHutOptimize: length > 500,
      // Heeding sizes from the start keeps nodes from passing each other, and the graph a tangle: a tree of 200 nodes
      // kept 8,744 crossings instead of 2 (measured). The passes afterwards part what overlaps
      adjustSizes: false,
    };
    ({ nodes: this.#nodes, edges: this.#edges } = forceStep.arrays(graph));
    if (length === 0) return;
    this.#iterations = iterations(length);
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

  #part(): void {
    this.#apart ??= Float32Array.from(
      { length: this.#index.size * OVERLAP.fields },
      (_, at) => this.#forParting(Math.floor(at / OVERLAP.fields), at),
    );
    const parted = noverlapStep(this.#apart);
    this.#passes = parted ? 0 : this.#passes - 1;
    // The library knows no fixed node
    this.#held.forEach((place, node) => this.#put(node, place));
  }

  #forParting(node: number, at: number): number {
    const field = at % OVERLAP.fields;
    return field === 2 ? SIZE : this.#nodes[node * FORCE.fields + field];
  }

  #put(node: number, { x, y }: Place): void {
    this.#nodes.set([x, y], node * FORCE.fields);
    this.#apart?.set([x, y], node * OVERLAP.fields);
  }

  /** Puts a node somewhere for good; the others go on around it */
  hold(id: string, place: Place): void {
    const node = this.#index.get(id);
    if (node === undefined) return;
    this.#held.set(node, place);
    this.#nodes[node * FORCE.fields + FORCE.fixed] = 1;
    this.#put(node, place);
  }

  /** Where the nodes stand now */
  places(): Places {
    const from = this.#apart ?? this.#nodes;
    const { fields } = this.#apart ? OVERLAP : FORCE;
    const at = (node: number): Place =>
      this.#held.get(node) ?? {
        x: from[node * fields],
        y: from[node * fields + 1],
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
