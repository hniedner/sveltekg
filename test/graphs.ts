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
