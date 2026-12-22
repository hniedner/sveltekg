import { UndirectedGraph } from "graphology";
import type { GraphData } from "../data.ts";
import { forceAtlas2, noverlap } from "./libraries.js";
import { onCircle, type Places } from "./place.js";

// Beyond these a layout would hold the page up for seconds (docs/decisions/002-graph-stack.md)
const iterations = (order: number) => (order > 2000 ? 120 : 250);
const overlapPasses = (order: number) => Math.min(50, Math.ceil(1e5 / order));

/**
 * ForceAtlas2, then a pass against overlap. It starts from a circle in the order of the data, so the same data give the
 * same places; nodes that start on one point would never part.
 */
export function force({ nodes, edges }: GraphData): Places {
  const { length } = nodes;
  if (length === 0) return new Map();
  const graph = new UndirectedGraph<{ x: number; y: number; size: number }>();
  const keys = new Map(nodes.map(({ id }, index) => [id, String(index)]));
  const start = onCircle({ x: 0, y: 0 }, 10 * Math.sqrt(length), length);
  start.forEach((place, index) =>
    graph.addNode(String(index), { ...place, size: 10 }),
  );
  for (const { source, target } of edges)
    if (source !== target) graph.mergeEdge(keys.get(source), keys.get(target));
  forceAtlas2.assign(graph, {
    iterations: iterations(length),
    settings: {
      ...forceAtlas2.inferSettings(graph),
      barnesHutOptimize: length > 500,
      // Heeding sizes from the start keeps nodes from passing each other, and the graph a tangle: a tree of 200 nodes
      // kept 8,744 crossings instead of 2 (measured). The pass below parts what overlaps
      adjustSizes: false,
    },
  });
  noverlap.assign(graph, {
    maxIterations: overlapPasses(length),
    settings: { margin: 4, ratio: 1, expansion: 1.1 },
  });
  return new Map(
    nodes.map(({ id }, index) => {
      const { x, y } = graph.getNodeAttributes(String(index));
      return [id, { x, y }];
    }),
  );
}
