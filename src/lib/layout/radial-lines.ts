// How the edges of the radial layout run, and at which side a name has room.
import type { GraphData } from "../data.ts";
import { bendsOf } from "./bends.js";
import type { Slot } from "./columns.ts";
import { pointOn, type Line } from "./line.js";
import type { NameRoom } from "./drawn.ts";
import type { Place, Places } from "./place.ts";
import type { Sizes } from "./radial-size.ts";
import { RADIUS } from "./seen.js";

// A line leaves the node nearer to the middle level for so much of its way: the name below or above it has room there, or
// all that stands above the middle
const LEVEL = 0.15;
const LONG_LEVEL = 0.5;
// How far a line between two rows of one side goes round the others: in its lengths, and at most so far
const [BENT, MOST_BENT] = [0.18, 20];
const PARTS = 12;

/** By id: the nodes beside the middle */
export type Beside = ReadonlyMap<string, Slot>;
type Parents = ReadonlyMap<string, string>;

/** The way from the middle, at 0, 0, to a node beside it below what stands above, in short straight parts */
export const curveTo = (place: Place): Place[] =>
  Array.from({ length: PARTS + 1 }, (_, i) =>
    pointOn(
      { along: "x", from: LONG_LEVEL, to: 1 },
      { x: 0, y: 0 },
      place,
      i / PARTS,
    ),
  );

/** Between two rows of one column, past the rows between them on the side of the middle, where no names are */
export function besideLine(a: Place, b: Place, next: number): Line {
  const [wide, high] = [Math.abs(a.x - b.x), Math.abs(a.y - b.y)];
  if (high < next) return { bend: 0 };
  const long = Math.hypot(wide, high);
  const far = wide / 2 + Math.min(BENT * long, MOST_BENT);
  return { bend: (a.x >= 0 === b.y > a.y ? -far : far) / long };
}

// How high above the middle, at 0, 0, a line passes it that leads from one side to the other, and how low: past its name
const [HIGH, LOW] = [2.2 * RADIUS, -4.5 * RADIUS];
// So those that come from higher up pass higher
const KEPT = 0.3;

// How a line is bent that would else come near the middle or its name
function pastMiddle(a: Place, b: Place): number {
  const share = a.x / (a.x - b.x);
  const at = a.y + (b.y - a.y) * share;
  if (a.x * b.x >= 0 || at >= HIGH || at <= LOW) return 0;
  const to = (2 * at > HIGH + LOW ? HIGH : LOW) + KEPT * at;
  return (at - to) / ((b.x - a.x) * 4 * share * (1 - share));
}

/** By the edges' order: along the tree in an S beside the middle, elsewhere straight or round a node that is in the way */
export function linesOf(
  data: GraphData,
  places: Places,
  parents: Parents,
  beside: Beside,
  { isUp, row }: Sizes,
): Line[] {
  const bends = bendsOf(data, places, {
    wish: (a, b) => [pastMiddle(a, b)],
  });
  const levelOf = (parent: string) =>
    isUp && !beside.has(parent) ? LONG_LEVEL : LEVEL;
  // Of an edge along the tree
  const over = (source: string, target: string): Line | undefined => {
    if (beside.has(source) && parents.get(source) === target)
      return { along: "x", from: 0, to: 1 - levelOf(target) };
    return beside.has(target) && parents.get(target) === source
      ? { along: "x", from: levelOf(source), to: 1 }
      : undefined;
  };
  const other = (source: string, target: string, edge: number): Line => {
    const [a, b] = [places.get(source)!, places.get(target)!];
    const isColumn = beside.has(source) && beside.has(target);
    if (isColumn && Math.abs(a.x - b.x) < 1) return besideLine(a, b, 1.1 * row);
    return { bend: bends.get(edge) ?? 0 };
  };
  return data.edges.map(
    ({ source, target }, edge) =>
      over(source, target) ?? other(source, target, edge),
  );
}

/**
 * Beside the middle names stand outwards, as wide as the view has room for, but for those of nodes from which lines lead
 * on there
 */
export function namesOf(
  beside: Beside,
  parents: Parents,
  widthAt: (id: string) => number,
): Map<string, NameRoom> {
  const inner = new Set(
    [...beside.values()].flatMap(({ kin, step }) => {
      const parent = beside.get(parents.get(kin.id) ?? "");
      return parent && parent.step < step ? parent.kin.id : [];
    }),
  );
  return new Map(
    [...beside]
      .filter(([id]) => !inner.has(id))
      .map(([id, slot]) => {
        const side = slot.side === 1 ? "right" : "left";
        return [id, { side, lines: 1, width: widthAt(id) }];
      }),
  );
}
