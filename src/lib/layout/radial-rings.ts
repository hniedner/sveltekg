// The radial layout of many nodes: rings round the middle by the steps from it, each as large as its nodes need to stand
// apart, and each node as near to the direction of the one it hangs on as that allows.
import type { GraphData } from "../data.ts";
import type { LayoutOptions } from "../types.ts";
import { bent } from "./bends.js";
import type { Drawn } from "./drawn.ts";
import { familyOf, parentsOf, type Kin } from "./kin.js";
import type { Place, Places } from "./place.ts";
import { Spread } from "./ranks/spread.js";
import { radiiOf, ROOM } from "./rings.js";

const TURN = 2 * Math.PI;

/** A node with the one it hangs on, and how many places it is from the middle of its siblings */
interface Twig {
  readonly kin: Pick<Kin, "id" | "children">;
  readonly parent?: string;
  readonly off: number;
}

const angleOf = ({ x, y }: Place) => Math.atan2(y, x);

// The nodes that hang on one, in the order in which they stood round it, new ones last
function beyond({ kin }: Twig, before?: Places): Twig[] {
  const own = before?.get(kin.id);
  const from = own ? angleOf(own) : 0;
  const turnOf = ({ id }: Kin) => {
    const stood = before?.get(id);
    if (!stood) return TURN;
    const by = angleOf(stood) - from;
    return by - TURN * Math.round(by / TURN);
  };
  const children = [...kin.children].sort((a, b) => turnOf(a) - turnOf(b));
  return children.map((child, i) => {
    return { kin: child, parent: kin.id, off: i - (children.length - 1) / 2 };
  });
}

// A ring that hangs on none: in the order in which it stood, new ones last, as a circle is walked from its left
function ringOf(all: readonly Twig["kin"][], before?: Places): Twig[] {
  const stood = ({ id }: Twig["kin"]) => {
    const place = before?.get(id);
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

// The angles nearest to these that are so far apart, round a circle: of three rounds the one in the middle
function apart(wishes: readonly number[], room: number): number[] {
  const all = [-TURN, 0, TURN].flatMap((turn) =>
    wishes.map((wish) => wish + turn),
  );
  const gaps = all.slice(1).map((_, i) => ({ from: i, to: i + 1, room }));
  const even = all.map(() => 1);
  const found = new Spread([...all.keys()], gaps).to(all, even);
  return [...found.slice(wishes.length, 2 * wishes.length)];
}

/** `before`: where the nodes stood on such rings; those next to the middle keep their directions */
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
  const angles = new Map<string, number>();
  const places = new Map<string, Place>();
  const radii = radiiOf(rings.map(({ length }) => length));
  rings.forEach((twigs, ring) => {
    const radius = radii[ring];
    const room = ROOM / (radius || 1);
    // The first ring that goes round is even, or as it stood with new nodes after the others
    const isFirst = ring === 0 || radii[ring - 1] === 0;
    const evenly = (id: string, i: number) => {
      const stood = before?.get(id);
      if (stood) return angleOf(stood);
      return before ? TURN / 2 : (TURN * i) / twigs.length;
    };
    const wishes = twigs.map(({ kin, parent, off }, i) =>
      isFirst || !parent ? evenly(kin.id, i) : angles.get(parent)! + off * room,
    );
    apart(wishes, room).forEach((angle, i) => {
      const { id } = twigs[i].kin;
      angles.set(id, angle);
      places.set(id, {
        x: radius * Math.cos(angle),
        y: radius * Math.sin(angle),
      });
    });
  });
  return {
    ...{ places, apart: ROOM, names: new Map() },
    ...{ lines: bent(data, places), parents: parentsOf(family) },
  };
}
