import type { GraphData } from "../data.ts";
import type { GraphEdge, LayoutOptions } from "../types.ts";
import { newRankedGraph, rank } from "./libraries.js";
import { placeNew } from "./place-new.js";
import type { Places } from "./place.ts";

// Whether an edge ranks its nodes: every edge does when no types are named; a loop never does
const ranks =
  (types: readonly string[] | undefined) =>
  ({ source, target, type = "" }: GraphEdge) =>
    source !== target && (types === undefined || types.includes(type));

/** Ranks along the edges; a node without a ranking edge goes near a neighbour, or in rows below the ranks */
export function hierarchy(
  data: GraphData,
  { hierarchyTypes, direction = "BT" }: LayoutOptions,
): Places {
  const edges = data.edges.filter(ranks(hierarchyTypes));
  const ranked = new Set(
    edges.flatMap(({ source, target }) => [source, target]),
  );
  // dagre looks its keys up in plain objects, so they are numbers and not ids from the data
  const ids = data.nodes.map(({ id }) => id).filter((id) => ranked.has(id));
  const keys = new Map(ids.map((id, index) => [id, String(index)]));
  const graph = newRankedGraph();
  graph.setGraph({ rankdir: direction, nodesep: 110, ranksep: 120 });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const key of keys.values())
    graph.setNode(key, { width: 20, height: 20 });
  for (const { source, target } of edges)
    graph.setEdge(keys.get(source)!, keys.get(target)!);
  rank(graph);
  const places = new Map(
    ids.map((id, index) => {
      const { x, y } = graph.node(String(index));
      // dagre's y grows downwards
      return [id, { x, y: -y }];
    }),
  );
  return placeNew(data, places);
}
