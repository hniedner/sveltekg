// The graph as it looks now: its styles may change, and so may what it is drawn on.
import type { GraphData } from "./data.ts";
import { followSight } from "./edge-look.js";
import { putNodes, restyle, toGraph, type Keys } from "./graph.js";
import type { RunOf } from "./layout/drawn.ts";
import type { Places } from "./layout/place.ts";
import { resolveStyles, type Styles } from "./style.js";

/** The graph that is drawn, in its styles and by how its edges are seen on the element */
export function dressed(
  container: HTMLElement,
  keys: Keys,
  share: () => number,
) {
  const empty = { nodes: [], edges: [] };
  let look = resolveStyles(empty, {});
  let graph = toGraph(empty, look, new Map());
  const sight = followSight(container, share, (now) =>
    restyle(graph, look, now),
  );
  return {
    graph: () => graph,
    /** To be called after each drawing */
    sight,
    make(data: GraphData, styles: Styles, places: Places, runOf: RunOf) {
      // Another ground restyles the graph that is there, which needs its own styles
      const seen = sight();
      look = styles;
      graph = toGraph(data, look, places, keys, { runOf, sight: seen });
      return graph;
    },
    /** The nodes stand elsewhere, and if that is told the edges run otherwise */
    place(places: Places, runOf: RunOf | undefined): void {
      putNodes(graph, places);
      if (runOf) restyle(graph, look, sight(), runOf);
    },
    /** Answers whether a label, the size of a node or the head of an arrow is another one */
    again(styles: Styles) {
      const seen = sight();
      look = styles;
      return restyle(graph, look, seen);
    },
  };
}
