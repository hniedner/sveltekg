// Room for the head of an arrow on a line along ranks. The library draws it over the last part of `t` (path-one.ts), as
// large a part as the head is of the line's length. Along the straight piece at the target `t` goes evenly. Where that is
// too short for the head, as with two boxes close to each other, the head would shrink to almost nothing: so there the
// bent piece before it ends faster than it would by itself.
import type { Ranks } from "./graph.ts";

/** The way from the source, along the axis and across; the half sides of the target; how long the head is */
export interface Headed {
  readonly way: readonly [along: number, over: number];
  readonly half: readonly [along: number, over: number];
  readonly head: number;
}
type Bent = Pick<Ranks, "from" | "to" | "even" | "lean">;

/** Of t: for the straight piece at the source, for the change to an even pace, and as much as is even at least */
export const PARTS = { start: 0.04, change: 0.04, even: 0.4 };
/** How fast the bent piece begins at least */
export const SLOWEST = 0.2;

const STEPS = 48;
// So much of a head looks whole, and the less the end is hurried, the nearer are the vertices of the bend
const ENOUGH = 0.9;
const [FASTEST, HALVINGS] = [64, 12];

const within = (least: number, value: number, most: number) =>
  Math.max(least, Math.min(most, value));

interface Spot {
  /** How far along the axis, as a share, and how far back from the target along the line */
  readonly along: number;
  readonly far: number;
  readonly x: number;
  readonly y: number;
  /** In sizes of the target: from 1 on it is outside */
  readonly out: number;
}

function placeOf({ from, to, lean = 0 }: Bent, { way }: Headed, along: number) {
  const at = within(0, (along - from) / (to - from), 1);
  const over = (1 - lean) * at * at * (3 - 2 * at) + lean * along;
  return [Math.abs(way[0]) * (1 - along), Math.abs(way[1]) * (1 - over)];
}

// From the target back to the source
function walked(bent: Bent, headed: Headed): Spot[] {
  const { from, to } = bent;
  const steps = Array.from(
    { length: STEPS + 1 },
    (_, i) => to - ((to - from) * i) / STEPS,
  );
  let [x, y, far] = [0, 0, 0];
  return [1, ...steps, 0].map((along) => {
    const [nextX, nextY] = placeOf(bent, headed, along);
    far += Math.hypot(nextX - x, nextY - y);
    [x, y] = [nextX, nextY];
    const out = Math.max(x / headed.half[0], y / headed.half[1]);
    return { along, far, x, y, out };
  });
}

// The first place where it is so much; none where it nowhere is
function spotAt(line: Spot[], least: number, sizeOf: (spot: Spot) => number) {
  const next = line.findIndex((spot) => sizeOf(spot) >= least);
  if (next < 1) return undefined;
  const [a, b] = [line[next - 1], line[next]];
  const share = (least - sizeOf(a)) / (sizeOf(b) - sizeOf(a));
  const at = (what: "along" | "far" | "x" | "y") =>
    a[what] + share * (b[what] - a[what]);
  return { along: at("along"), far: at("far"), x: at("x"), y: at("y") };
}

// Of the head: where the line leaves the target, and where it is far enough from there, straight on, as it may turn
function headOn(line: Spot[], length: number) {
  const tip = spotAt(line, 1, ({ out }) => out);
  if (!tip) return undefined;
  const base = spotAt(line, length, ({ far, x, y }) =>
    far < tip.far ? 0 : Math.hypot(x - tip.x, y - tip.y),
  );
  return base && { tip, base };
}

// How much of t is between a place and the target, as the shader has it
function leftBy({ from, to, even = 0 }: Bent, line: Spot[]) {
  const [whole, straight] = [line[STEPS + 2].far, line[1].far];
  const first = whole - line[STEPS + 1].far;
  const part = straight / whole;
  const evenly = Math.min(part, Math.max(PARTS.even, even));
  const end = evenly + Math.min(PARTS.change, part - evenly);
  const share = 1 - end - (first > 0 ? PARTS.start : 0);
  const level = straight / (1 - to);
  const slow = within(
    SLOWEST,
    (level * (to - from)) / (whole - first - straight),
    1,
  );
  const ahead = (far: number) => {
    const more = far / whole - evenly;
    return more <= 0
      ? far / whole
      : evenly + (more * (end - evenly)) / (part - evenly);
  };
  // The spline of the shader the other way round
  const behind = (along: number, fast: number) => {
    const at = (along - from) / (to - from);
    const by = slow - at * (slow + fast - 2);
    const p = (2 * at) / (by + Math.sqrt(by * by + 4 * (1 - by) * at));
    return end + share * (1 - p);
  };
  return {
    slow,
    left: ({ along, far }: Pick<Spot, "along" | "far">, fast: number) =>
      along >= to ? ahead(far) : behind(along, fast),
  };
}

// The least between two numbers from which on it holds, if it does at the greater one
function leastOf(from: number, to: number, holds: (value: number) => boolean) {
  let [less, more] = [from, to];
  for (let i = 0; i < HALVINGS; i += 1) {
    const middle = Math.sqrt(less * more);
    if (holds(middle)) more = middle;
    else less = middle;
  }
  return more;
}

/** How fast the bent piece is to end, for the head to be as long as it is told; 0 where it is by itself */
export function hurried(bent: Bent, headed: Headed): number {
  if (headed.head === 0) return 0;
  const line = walked(bent, headed);
  const seen = headOn(line, ENOUGH * headed.head);
  if (!seen || seen.base.along >= bent.to) return 0;
  const { tip, base } = seen;
  const { slow, left } = leftBy(bent, line);
  const most = headed.head / line[STEPS + 2].far;
  const holds = (fast: number) => left(base, fast) - left(tip, fast) <= most;
  return holds(slow) ? 0 : leastOf(slow, FASTEST, holds);
}
