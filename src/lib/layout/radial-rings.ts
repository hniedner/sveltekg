// The radial layout of many nodes: rings round the middle by the steps from it, each node as near to the direction of the
// one it hangs on as there is room, and all as small as that allows without a line of the tree across another.
import type { GraphData } from "../data.ts";
import type { LayoutOptions } from "../types.ts";
import { bent } from "./bends.js";
import type { Drawn } from "./drawn.ts";
import { familyOf, parentsOf, type Family, type Kin } from "./kin.js";
import type { Place, Places } from "./place.ts";
import { calmest, stoodRadii, type Stood } from "./radial-calm.js";
import { directionsOf } from "./radial-directions.js";
import {
  needsOf,
  TURN,
  widened,
  type Rings,
  type Wide,
} from "./radial-needs.js";
import { GAP, radiiOf, ROOM } from "./rings.js";

// Where the rings have too little room all grow by so much, and that is halved so often to come near the least
const [FURTHER, HALVED] = [1.5, 5];
// Rings that were so many times as large as they have to be are drawn anew
const FAR = 1.5;
// Rather than make the rings so many times as large as their nodes need them, the lines of a node far out with a very large
// family cross those in the middle
const MOST = 2.5;

/** By number: the nodes, and how many places each is from the middle of its siblings */
interface Tree extends Rings {
  readonly ids: readonly string[];
  readonly offs: readonly number[];
}

const NOWHERE = { x: 0, y: 0 };
// From -half a turn to below half a turn
const within = (angle: number) => angle - TURN * Math.round(angle / TURN);
const angleOf = ({ x, y }: Place) => within(Math.atan2(y, x));

// Siblings are in the order in which they stood round their parent, new ones last
function treeOf({ middle, rest }: Family, before?: Places): Tree {
  const all: Pick<Kin, "id" | "children">[] = [];
  const offs: number[] = [];
  const parents: number[] = [];
  const angleAt = (id: string) => angleOf(before?.get(id) ?? NOWHERE);
  const add = (kin: readonly (typeof all)[number][], parent = -1, from = 0) => {
    const turnOf = ({ id }: (typeof all)[number]) =>
      before?.has(id) ? within(angleAt(id) - from) : TURN;
    const siblings = [...kin].sort((a, b) => turnOf(a) - turnOf(b));
    siblings.forEach((one, i) => {
      all.push(one);
      offs.push(i - (kin.length - 1) / 2);
      parents.push(parent);
    });
  };
  add(middle);
  const starts = [0];
  // Grows while it is walked
  for (const [node, { id, children }] of all.entries()) {
    if (node === starts.at(-1)) starts.push(all.length);
    add(children, node, angleAt(id));
  }
  // What nothing leads to is outermost
  add(rest.map((id) => ({ id, children: [] })));
  if (rest.length > 0) starts.push(all.length);
  return { ids: all.map(({ id }) => id), offs, starts, parents };
}

// Where it stood. A new node stands beside its siblings beyond their parent; the first ring that goes round is even, with
// new nodes after the others, and so is one that hangs on none
function wishesOf(
  { starts, parents, offs }: Tree,
  radii: readonly number[],
  stood?: Stood,
): number[] {
  const wishes: number[] = [];
  const evenly = (share: number) => TURN * (stood ? 0.5 : share);
  const near = (wish: number, place: Place | undefined, from = 0) =>
    place ? from + within(angleOf(place) - from) : wish;
  radii.forEach((radius, ring) => {
    const [start, end] = starts.slice(ring);
    // One in the middle has no direction
    const inside = radii[ring - 1] ? wishes : [];
    for (let node = start; node < end; node += 1) {
      const from = inside[parents[node]] as number | undefined;
      const wish =
        from === undefined
          ? evenly((node - start) / (end - start))
          : from + (offs[node] * ROOM) / radius;
      wishes.push(near(wish, stood?.[node], from));
    }
  });
  return wishes;
}

/** Rings of a size, and where the nodes stand on them, at a share of the way between all pushed one way and the other */
interface Fit {
  readonly radii: readonly number[];
  readonly placesFor: (share: number) => Place[];
}

const rimOf = ({ radii }: Fit): number => radii.at(-1)!;

/** Of the least of the sizes at which all have room */
function fitted(at: (size: number) => Fit | undefined): Fit {
  let [small, size] = [1, 1];
  let found = at(size);
  while (!found) {
    small = size;
    size *= FURTHER;
    found = at(size);
  }
  for (let i = 0; i < HALVED && small < size; i += 1) {
    const between = Math.sqrt(small * size);
    const tighter = at(between);
    if (tighter) [found, size] = [tighter, between];
    else small = between;
  }
  return found;
}

// On rings of the least of the sizes at which all have room, but at least as large as `kept`
function fitOf(tree: Tree, kept: readonly number[], stood?: Stood): Fit {
  const { starts } = tree;
  const counts = starts.slice(1).map((end, ring) => end - starts[ring]);
  const on = (radii: readonly number[], wide: Wide): Fit | undefined => {
    const wishes = wishesOf(tree, radii, stood);
    const found = directionsOf(tree, needsOf(tree, radii, wide), wishes);
    if (!found) return undefined;
    const [one, other] = found;
    const placesFor = (share: number) =>
      radii.flatMap((radius, ring) =>
        Array.from({ length: counts[ring] }, (_, i) => {
          const node = starts[ring] + i;
          const angle = share * one[node] + (1 - share) * other[node];
          return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
        }),
      );
    return { radii, placesFor };
  };
  const sized = (size: number) => {
    let last = -Infinity;
    return radiiOf(counts, size).map((radius, ring) => {
      // What is alone in the middle stays there
      last = Math.max(last + GAP, radius, ring === 0 ? 0 : (kept[ring] ?? 0));
      return last;
    });
  };
  const rim = MOST * radiiOf(counts).at(-1)!;
  const clear = fitted((size) => on(widened(tree, sized(size)), "apart"));
  if (rimOf(clear) <= rim) return clear;
  // Wider rings make room for families, but may be more than two of them need that hang on each other
  const close = fitted((size) => on(sized(size), "apart"));
  const less = rimOf(close) < rimOf(clear) ? close : clear;
  if (rimOf(less) <= rim) return less;
  const across = fitted((size) => on(sized(size), "across"));
  return rimOf(across) < rimOf(less) ? across : less;
}

// The rings are as large as they were, or larger where that is too small, unless much smaller ones do for one of them
function grown(tree: Tree, stood: Stood): readonly Place[] {
  const kept = stoodRadii(tree, stood);
  const less = fitOf(tree, [], stood);
  const isFar = kept.some(
    (radius, ring) => ring > 0 && radius > FAR * less.radii[ring],
  );
  const fit = isFar ? less : fitOf(tree, kept, stood);
  return calmest(fit.placesFor, tree, stood);
}

/** `before`: where the nodes stood on such rings; most of them keep their places */
export function drawRings(
  data: GraphData,
  center: readonly string[],
  options: LayoutOptions,
  before?: Places,
): Drawn {
  const family = familyOf(data, center, options, false);
  const tree = treeOf(family, before);
  const found = before
    ? grown(
        tree,
        tree.ids.map((id) => before.get(id)),
      )
    : fitOf(tree, []).placesFor(0.5);
  const places = new Map(tree.ids.map((id, node) => [id, found[node]]));
  return {
    ...{ places, apart: ROOM, names: new Map() },
    ...{ lines: bent(data, places), parents: parentsOf(family) },
  };
}
