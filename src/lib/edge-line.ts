import type { DrawnEdge, DrawnNode, Ranks } from "./graph.ts";
import { cornersOf, pointOn, type Line } from "./layout/line.js";
import type { Place } from "./layout/place.ts";

/** What is drawn of an edge's line */
export type Drawn = Partial<
  Pick<DrawnEdge, "path" | "curvature" | "ranks" | "round">
>;

// The middle of a bent line is half as far aside as its control point, and at the other side: the library counts to the
// left of the way
const bendOf = ({ path, round, curvature = 0 }: Drawn): Line => {
  if (path === "round" && round !== undefined) return { round };
  return { bend: path === "curved" ? -curvature / 2 : 0 };
};

// Which of its lines an edge has: a curve of the application's own goes before one along the ranks
const ranksOf = ({ path, ranks }: Drawn): Ranks | undefined =>
  path === "ranks" ? ranks : undefined;

/** Of the way: so near a node lines along the ranks come to it from beside the others (path-one.ts) */
export const CLOSE = 0.08;

// From 0 at both ends of the way to 1 between them, without a corner
function besideAt(share: number): number {
  const at = Math.min(1, Math.max(0, Math.min(share, 1 - share) / CLOSE));
  return at * at * (3 - 2 * at);
}

// How far it is beside the others between its ends, along its axis and across it
function besideBy(
  { along, aside, beside }: Ranks,
  from: Place,
  to: Place,
): { readonly along: number; readonly over: number } {
  const [x, y] = [to.x - from.x, to.y - from.y];
  if (!beside)
    return { along: 0, over: aside * Math.abs(along === "x" ? x : y) };
  const long = Math.hypot(x, y);
  return { along: beside.along * long, over: beside.over * long };
}

/** Whether it is beside others with the same ends */
export const isAside = ({ aside, beside }: Ranks): boolean =>
  aside !== 0 || beside !== undefined;

/** The place on the line at a share of its way, in the graph */
export function placeOn(
  drawn: Drawn,
  from: Place,
  to: Place,
  share: number,
): Place {
  const ranks = ranksOf(drawn);
  const { x, y } = pointOn(ranks ?? bendOf(drawn), from, to, share);
  if (!ranks) return { x, y };
  const { along } = ranks;
  const at = besideAt(share);
  const by = besideBy(ranks, from, to);
  return along === "x"
    ? { x: x + at * by.along, y: y + at * by.over }
    : { x: x + at * by.over, y: y + at * by.along };
}

// Up to the first share the library finds the side of a box by itself (path-one.ts); beyond the last there is no head to see
const SHARES = Array.from({ length: 26 }, (_, i) => (45 + 2 * i) / 100);

type End = Place & Pick<DrawnNode, "box">;

const isSame = (a: Place, b: Place) => a.x === b.x && a.y === b.y;

const isInBox = ({ x, y }: Place, { box, ...middle }: End): boolean =>
  box !== undefined &&
  Math.abs(x - middle.x) < box.w / 2 &&
  Math.abs(y - middle.y) < box.h / 2;

/**
 * How much of a line is in the box at its end, as a share of its way: no less than it is and hardly more, and only where
 * that is nearly half or more
 */
export function coveredBy(
  drawn: Drawn,
  from: Place,
  to: End,
): number | undefined {
  const first = SHARES.find(
    (share) => !isInBox(placeOn(drawn, from, to, 1 - share), to),
  );
  return isSame(from, to) || drawn.path === "round" || first === SHARES[0]
    ? undefined
    : (first ?? SHARES.at(-1));
}

const flipped = ({ x, y }: Place): Place => ({ x, y: -y });

/** The middle of an edge on the screen, where y grows downwards, or the place at another share of its way */
export const middleOf = (
  from: Place,
  to: Place,
  line: Drawn,
  share = 0.5,
): Place => flipped(placeOn(line, flipped(from), flipped(to), share));

// Loops after the twelfth are as large as that: hundreds of them, each around the others, would cover the graph
const LAST = 11;

/**
 * How far the loops of a node reach from its middle, in its radii: the `index`th of them, around those before it. By the
 * drawing library's own measure a loop is hardly seen, and one with a wide line not at all: its arrow head has no room
 */
export const reachOf = (size: number, width: number, index: number): number =>
  2 + (10 * width + Math.min(index, LAST) * (10 + 2 * width)) / size;

/** The tip of a loop, up and to the right of its node, from which it is so many pixels */
export function tipOf({ x, y }: Place, reach: number): Place {
  const beside = reach * Math.SQRT1_2;
  return { x: x + beside, y: y - beside };
}

// Of a curve, straight from one to the next
const PIECES = 8;

const evenly = (from: number, to: number): number[] =>
  Array.from(
    { length: PIECES + 1 },
    (_, i) => from + ((to - from) * i) / PIECES,
  );

/** The shares of the way between which a line along the ranks is as good as straight, with those in its bent part */
export function sharesAlong(ranks: Ranks, bent: readonly number[]) {
  const ends = isAside(ranks) ? [CLOSE, 1 - CLOSE] : [];
  return [...new Set([0, ...ends, ...bent, 1])].sort((a, b) => a - b);
}

// The shares of the way between which it is as good as straight
function sharesOf(drawn: Drawn): number[] {
  const ranks = ranksOf(drawn);
  if (ranks) return sharesAlong(ranks, evenly(ranks.from, ranks.to));
  return drawn.path === "curved" && drawn.curvature ? evenly(0, 1) : [0, 1];
}

/** The points of an edge's line in the graph, whose y grows upwards: x and y in turn */
export const pointsOf = (from: Place, to: Place, line: Drawn): number[] =>
  line.path === "round" && line.round !== undefined
    ? cornersOf(line.round, from, to).flatMap(({ x, y }) => [x, y])
    : sharesOf(line).flatMap((share) => {
        const { x, y } = placeOn(line, from, to, share);
        return [x, y];
      });

// How far a bent line gets along one axis: from its ends and its middle, where the curve would turn
function turnOf(from: number, middle: number, to: number): number {
  const pull = 2 * middle - (from + to) / 2;
  const bend = from - 2 * pull + to;
  const at = bend === 0 ? 0 : (from - pull) / bend;
  return at > 0 && at < 1 ? from - (from - pull) * at : from;
}

/** The place in the graph up to which a bent line lies beyond both its ends, along each axis; its beginning where it does not */
export function bulgeOf(from: Place, to: Place, line: Drawn): Place {
  const { x, y } = placeOn(line, from, to, 0.5);
  return { x: turnOf(from.x, x, to.x), y: turnOf(from.y, y, to.y) };
}
