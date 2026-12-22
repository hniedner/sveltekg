// Graphs and places for the layout tests, in few words. Synthetic data.
import type { GraphData } from "../src/lib/data.ts";

/** `ids` and `edges` are words apart; an edge is `source>target` or `source>target:type` */
export function graph(ids: string, edges = ""): GraphData {
  return {
    nodes: ids.split(" ").map((id) => ({ id, label: id })),
    edges: edges
      .split(" ")
      .filter(Boolean)
      .map((word) => {
        const [source, rest] = word.split(">");
        const [target, type] = rest.split(":");
        return { source, target, type };
      }),
  };
}

type Place = { readonly x: number; readonly y: number };

/** The place of a node that must have one */
export const spot =
  (at: ReadonlyMap<string, Place>) =>
  (id: string): Place => {
    const place = at.get(id);
    if (!place) throw new Error(`no place for ${id}`);
    return place;
  };

export const distance = (a: Place, b: Place): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** Thirty ids */
export const numbered = Array.from({ length: 30 }, (_, i) => `n${i}`);

/** Shapes of data that every layout, and every walk over its places, must take */
export const SHAPES: Record<string, GraphData> = {
  "one node": graph("a"),
  "two nodes without edges": graph("a b"),
  "a tree": graph("a b c d e", "b>a c>a d>b e>b"),
  "a cycle": graph("a b c", "a>b b>c c>a"),
  "a loop and parallel edges": graph("a b", "a>a a>b a>b b>a"),
  "two components": graph("a b c d e", "a>b c>d d>e"),
  "30 isolated nodes": graph(numbered.join(" ")),
  "ids named like built-ins": graph(
    "__proto__ constructor",
    "__proto__>constructor",
  ),
};
