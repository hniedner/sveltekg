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
  "a family of nine": graph(
    "top a b c d e f g h i",
    "a>top b>top c>top d>top e>top f>top g>top h>top i>top",
  ),
};
// Numbers from 0 to below 1, the same for the same seed (mulberry32)
export function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A tree as a user opens it: the first `base` nodes each under one of an earlier third, then one leaf after another,
 * picked by the seed, is expanded by `children` new ones. `at(n)` is the graph once it has n nodes, for n from `base`
 * in steps of `children`.
 */
export function expansions(
  base: number,
  children: number,
  nodes: number,
  seed: number,
): (size: number) => GraphData {
  const next = random(seed);
  const parents = Array.from({ length: base - 1 }, (_, i) => Math.floor(i / 3));
  const leaves = Array.from({ length: base }, (_, i) => i).filter(
    (i) => !parents.includes(i),
  );
  while (parents.length + 1 < nodes) {
    const [at] = leaves.splice(Math.floor(next() * leaves.length), 1);
    for (let child = 0; child < children; child += 1)
      leaves.push(parents.push(at));
  }
  return (size) => ({
    nodes: Array.from({ length: size }, (_, i) => ({
      id: `n${i}`,
      label: `n${i}`,
    })),
    edges: parents.slice(0, size - 1).map((parent, i) => ({
      source: `n${i + 1}`,
      target: `n${parent}`,
      type: "is_a",
    })),
  });
}

/**
 * A tree like a terminology's: a few families are very wide, and one node in ten has a second parent. A parent comes
 * before its children in the data
 */
export function terminology(size: number): GraphData {
  const next = random(size);
  // A parent is here twice more for each child it has, so the wide families grow wider
  const drawn = [0];
  const edges: GraphData["edges"][number][] = [];
  for (let i = 1; i < size; i += 1) {
    const parent =
      next() < 0.6
        ? drawn[Math.floor(next() * drawn.length)]
        : Math.floor(next() * i * 0.3);
    drawn.push(parent, parent);
    edges.push({ source: `n${i}`, target: `n${parent}` });
    const second = Math.floor(next() * i);
    if (next() < 0.1 && second !== parent)
      edges.push({ source: `n${i}`, target: `n${second}` });
  }
  return {
    nodes: Array.from({ length: size }, (_, i) => ({ id: `n${i}`, label: "" })),
    edges,
  };
}

// Which side of the line through a and b a point lies on
const side = (a: Place, b: Place, point: Place) =>
  Math.sign((b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x));

/** How many pairs of edges that share no node cross */
export function crossings(
  { edges }: GraphData,
  places: ReadonlyMap<string, Place>,
): number {
  const at = spot(places);
  const lines = edges.map(({ source, target }) => ({
    ends: [source, target],
    from: at(source),
    to: at(target),
  }));
  let count = 0;
  lines.forEach((one, index) => {
    for (const other of lines.slice(index + 1))
      if (
        !other.ends.some((end) => one.ends.includes(end)) &&
        side(one.from, one.to, other.from) * side(one.from, one.to, other.to) <
          0 &&
        side(other.from, other.to, one.from) *
          side(other.from, other.to, one.to) <
          0
      )
        count += 1;
  });
  return count;
}

export const median = (values: number[]): number =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
