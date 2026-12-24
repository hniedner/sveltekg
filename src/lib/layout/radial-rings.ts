// The radial layout of many nodes: rings round the middle by the steps from it, each node as near to the direction of the
// one it hangs on as there is room, and all as small as that allows without a line of the tree across another.
import type { GraphData } from "../data.ts";
import type { LayoutOptions } from "../types.ts";
import { bent } from "./bends.js";
import type { Drawn } from "./drawn.ts";
import { familyOf, parentsOf, type Kin } from "./kin.js";
import type { Place, Places } from "./place.ts";
import { directionsOf } from "./radial-directions.js";
import { TURN, widened, type Rings } from "./radial-needs.js";
import { radiiOf, ROOM } from "./rings.js";

// Where the rings have too little room all grow by so much, and that is halved so often to come near the least
const [FURTHER, HALVED] = [1.5, 5];

/** A node with the one it hangs on, and how many places it is from the middle of its siblings */
interface Twig {
  readonly kin: Pick<Kin, "id" | "children">;
  readonly parent?: string;
  readonly off: number;
}

// From -half a turn to below half a turn
const within = (angle: number) => angle - TURN * Math.round(angle / TURN);
const NOWHERE = { x: NaN, y: NaN };
const angleOf = ({ x, y }: Place) => within(Math.atan2(y, x));

// The nodes that hang on one, in the order in which they stood round it, new ones last
function beyond({ kin }: Twig, before?: Places): Twig[] {
  const own = before?.get(kin.id);
  const from = own ? angleOf(own) : 0;
  const turnOf = ({ id }: Kin) => {
    const stood = before?.get(id);
    if (!stood) return TURN;
    return within(angleOf(stood) - from);
  };
  const children = [...kin.children].sort((a, b) => turnOf(a) - turnOf(b));
  return children.map((child, i) => {
    return { kin: child, parent: kin.id, off: i - (children.length - 1) / 2 };
  });
}

// A ring that hangs on none: in the order in which it stood, new ones last, as a circle is walked from its left
function ringOf(all: readonly Twig["kin"][], before?: Places): Twig[] {
  const stood = ({ id }: Twig["kin"]) => {
    const place = before!.get(id);
    return place ? angleOf(place) : TURN;
  };
  const ring = before ? [...all].sort((a, b) => stood(a) - stood(b)) : all;
  return ring.map((kin) => ({ kin, off: 0 }));
}

function stepsOf(middle: readonly Kin[], before?: Places): Twig[][] {
  const steps: Twig[][] = [];
  let step = ringOf(middle, before);
  while (step.length > 0) {
    steps.push(step);
    step = step.flatMap((twig) => beyond(twig, before));
  }
  return steps;
}

// The first ring that goes round is even, or as it stood with new nodes after the others, and so is one that hangs on
// none. Of the others each stands beside its siblings beyond their parent
function wishesOf(
  rings: readonly Twig[][],
  { parents }: Rings,
  radii: readonly number[],
  before?: Places,
): number[] {
  const wishes: number[] = [];
  const evenly = (id: string, share: number) => {
    const stood = before?.get(id);
    if (stood) return angleOf(stood);
    return before ? TURN / 2 : TURN * share;
  };
  rings.forEach((twigs, ring) =>
    twigs.forEach(({ kin, off }, i) => {
      const parent = parents[wishes.length];
      const isFirst = parent < 0 || radii[ring - 1] === 0;
      wishes.push(
        isFirst
          ? evenly(kin.id, i / twigs.length)
          : wishes[parent] + (off * ROOM) / radii[ring],
      );
    }),
  );
  return wishes;
}

function numbered(rings: readonly Twig[][]): Rings {
  const starts = [0];
  for (const { length } of rings) starts.push(starts.at(-1)! + length);
  const numbers = new Map(rings.flat().map(({ kin }, i) => [kin.id, i]));
  const parents = rings
    .flat()
    .map(({ parent }) => (parent === undefined ? -1 : numbers.get(parent)!));
  return { starts, parents };
}

interface Turned {
  readonly radii: readonly number[];
  readonly angles: Float64Array;
}

// Turned as a whole so that most nodes stay where they were, or have what they wished
function turnedBack(angles: Float64Array, wished: readonly number[]) {
  const by = [...angles]
    .map((angle, i) => within(angle - wished[i]))
    .filter((turn) => !Number.isNaN(turn))
    .sort((a, b) => a - b);
  const usual = by[Math.floor(by.length / 2)] ?? 0;
  return angles.map((angle) => angle - usual);
}

// The least of the sizes at which all have room
function fitted(at: (size: number) => Turned | undefined): Turned {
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

/** `before`: where the nodes stood on such rings; most of them keep their directions */
export function drawRings(
  data: GraphData,
  center: readonly string[],
  options: LayoutOptions,
  before?: Places,
): Drawn {
  const family = familyOf(data, center, options, false);
  // What nothing leads to is outermost
  const rest = family.rest.map((id) => ({ id, children: [] }));
  const rings = [...stepsOf(family.middle, before), ringOf(rest, before)];
  const ids = rings.flat().map(({ kin }) => kin.id);
  const tree = numbered(rings);
  const counts = rings.map(({ length }) => length);
  const { radii, angles } = fitted((size) => {
    const radii = widened(tree, radiiOf(counts, size));
    const wishes = wishesOf(rings, tree, radii, before);
    const found = directionsOf(tree, radii, wishes);
    if (!found) return undefined;
    const stood = before && ids.map((id) => angleOf(before.get(id) ?? NOWHERE));
    return { radii, angles: turnedBack(found, stood ?? wishes) };
  });
  const places = new Map<string, Place>();
  radii.forEach((radius, ring) => {
    for (let i = tree.starts[ring]; i < tree.starts[ring + 1]; i += 1)
      places.set(ids[i], {
        x: radius * Math.cos(angles[i]),
        y: radius * Math.sin(angles[i]),
      });
  });
  return {
    ...{ places, apart: ROOM, names: new Map() },
    ...{ lines: bent(data, places), parents: parentsOf(family) },
  };
}
