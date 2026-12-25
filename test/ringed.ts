// Made-up graphs of more than a hundred nodes for the rings of the radial layout, and what is wrong in their pictures.
import type { GraphData } from "../src/lib/data.ts";
import type { Place, Places } from "../src/lib/layout/place.ts";
import { random, spot } from "./graphs.ts";

const dataOf = (pairs: readonly (readonly [number, number])[]): GraphData => {
  const size = 1 + Math.max(...pairs.flat());
  return {
    nodes: Array.from({ length: size }, (_, i) => ({
      id: `n${i}`,
      label: `n${i}`,
    })),
    edges: pairs.map(([from, to]) => ({
      source: `n${from}`,
      target: `n${to}`,
      type: "is_a",
    })),
  };
};

/** Round `n0`; each other node hangs on an earlier one */
const treeOf = (size: number, parentOf: (node: number) => number) =>
  dataOf(
    Array.from(
      { length: size - 1 },
      (_, i) => [i + 1, parentOf(i + 1)] as const,
    ),
  );

/** Trees round `n0`, of about so many nodes */
export const TREES: Record<string, (size: number) => GraphData> = {
  "each with four children, the last rank begun at one side": (size) =>
    treeOf(size, (i) => Math.floor((i - 1) / 4)),
  "one large family among small ones": (size) =>
    treeOf(size, (i) => (i <= 10 ? 0 : i <= 20 ? i - 10 : 3)),
  "a star of stars": (size) => {
    const many = Math.round(Math.sqrt(size));
    return treeOf(size, (i) => (i <= many ? 0 : 1 + ((i - 1) % many)));
  },
  "branches of very uneven depth and width": (size) => {
    const next = random(9);
    return treeOf(size, (i) => Math.floor(next() ** 2 * i));
  },
  "a few very wide families": (size) => {
    const next = random(5);
    const drawn = [0];
    return treeOf(size, (i) => {
      const parent =
        next() < 0.6
          ? drawn[Math.floor(next() * drawn.length)]
          : Math.floor(next() * i * 0.3);
      drawn.push(parent, parent);
      return parent;
    });
  },
};

/** Four long chains round the middle, and all others on the end of one of them, `n120` */
export const farHub = (size: number): GraphData =>
  treeOf(size, (i) => (i <= 120 ? Math.max(0, i - 4) : 120));

/** So many neighbours of `n0`, and so many more that hang on the first of them */
export const twoHubs = (first: number, second: number): GraphData =>
  treeOf(1 + first + second, (i) => (i <= first ? 0 : 1));

/** One to three parents to a node, and circles by them */
export function manyParents(size: number, seed = 4): GraphData {
  const next = random(seed);
  return dataOf(
    Array.from({ length: size - 1 }, (_, i) => i + 1).flatMap((node) => {
      const parents = Array.from({ length: 1 + Math.floor(next() * 3) }, () =>
        Math.floor(next() * node * 0.5),
      );
      return [...new Set(parents)].map((parent) => [node, parent] as const);
    }),
  );
}

export const radiusOf = (places: Places): number =>
  Math.max(...[...places.values()].map(({ x, y }) => Math.hypot(x, y)));

function away({ x, y }: Place, a: Place, b: Place): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const along = ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy);
  const share = Math.max(0, Math.min(1, along));
  return Math.hypot(x - a.x - share * dx, y - a.y - share * dy);
}

/** The straight lines that touch the dot of a node that is not theirs */
export function overDots({ edges }: GraphData, places: Places): string[] {
  const at = spot(places);
  return edges.flatMap(({ source, target }) =>
    [...places]
      .filter(
        ([id, place]) =>
          id !== source &&
          id !== target &&
          away(place, at(source), at(target)) < 10,
      )
      .map(([id]) => `${source}-${target} over ${id}`),
  );
}

/** How near the two nearest nodes are */
export function nearest(places: Places): number {
  const all = [...places.values()].sort((a, b) => a.x - b.x);
  let least = Infinity;
  all.forEach((one, i) => {
    for (let j = i + 1; j < all.length && all[j].x - one.x < least; j += 1)
      least = Math.min(least, Math.hypot(all[j].x - one.x, all[j].y - one.y));
  });
  return least;
}

/** Without some of its nodes */
export const without = (
  { nodes, edges }: GraphData,
  isGone: (id: string) => boolean,
): GraphData => ({
  nodes: nodes.filter(({ id }) => !isGone(id)),
  edges: edges.filter(({ source, target }) => ![source, target].some(isGone)),
});

/** A family in few words: a number is so many nodes without children, a list is one node and its family */
export type Spec = readonly (number | Spec)[];

/** The tree round `n0` of which `spec` names the children; the nodes are numbered as they are read */
export function familiesOf(spec: Spec): GraphData {
  const parents: number[] = [];
  const add = (parent: number, family: Spec): void =>
    family.forEach((member) => {
      const alike = typeof member === "number" ? member : 1;
      for (let i = 0; i < alike; i += 1) {
        parents.push(parent);
        if (typeof member !== "number") add(parents.length, member);
      }
    });
  add(0, spec);
  return treeOf(parents.length + 1, (node) => parents[node - 1]);
}
