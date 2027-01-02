import type { Place } from "./place.ts";

/**
 * How an edge is drawn from its source to its target. An S runs straight along one axis, goes over to the other place
 * between the shares `from` and `to` of its way, and runs straight on: `from` is less than `to`, or no point is a place.
 * A bent one has its middle so many lengths aside. One that goes round leads to the left by `round` of its height first,
 * then up or down, and back to its target. Where several run along `y` between the same two nodes, they stand at both
 * sides of where one would, or with `isLeft` only at the left of that
 */
export type Line =
  | {
      readonly along: "x" | "y";
      readonly from: number;
      readonly to: number;
      readonly isLeft?: boolean;
      /** So much of the way at its end goes straight into a wide box, under the head of its arrow too */
      readonly even?: number;
      /** From 0 to 1, how far it has gone over into the straight line between its ends */
      readonly lean?: number;
    }
  | { readonly bend: number }
  | { readonly round: number };

const eased = (t: number): number => {
  const share = Math.min(1, Math.max(0, t));
  return share * share * (3 - 2 * share);
};

const mix = (a: number, b: number, share: number) => a + (b - a) * share;

/** The corners of a line that goes round */
export function cornersOf(round: number, a: Place, b: Place): Place[] {
  const x = a.x - round * Math.abs(b.y - a.y);
  return [a, { x, y: a.y }, { x, y: b.y }, b];
}

// The place at a share of the length of what joins these
function pointAlong(corners: readonly Place[], share: number): Place {
  const long = corners
    .slice(1)
    .map(({ x, y }, i) => Math.hypot(x - corners[i].x, y - corners[i].y));
  let left = share * long.reduce((sum, each) => sum + each, 0);
  // At the very end what is left may be a trifle more than nothing
  const found = long.findIndex((each) => (left -= each) <= 0);
  const part = found < 0 ? long.length - 1 : found;
  const [from, to] = corners.slice(part, part + 2);
  const back = 1 + left / (long[part] || 1);
  return { x: mix(from.x, to.x, back), y: mix(from.y, to.y, back) };
}

/** The place at a share of the way */
export function pointOn(line: Line, a: Place, b: Place, share: number): Place {
  if ("round" in line) return pointAlong(cornersOf(line.round, a, b), share);
  const x = mix(a.x, b.x, share);
  const y = mix(a.y, b.y, share);
  if ("bend" in line) {
    const aside = 4 * share * (1 - share) * line.bend;
    return { x: x + (b.y - a.y) * aside, y: y - (b.x - a.x) * aside };
  }
  const { from, to, lean = 0 } = line;
  const over = mix(eased((share - from) / (to - from)), share, lean);
  return line.along === "x"
    ? { x, y: mix(a.y, b.y, over) }
    : { x: mix(a.x, b.x, over), y };
}
