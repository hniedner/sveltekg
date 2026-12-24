// How much room the nodes of a ring need round the middle, so that what hangs on each has its share further out and no line
// is in the way of another.
import { GAP, ROOM } from "./rings.js";
import { RADIUS } from "./seen.js";

export const TURN = 2 * Math.PI;
// Between the middle of a node and a line that passes it: a little more than what bends a line (bends.ts)
const CLEAR = 1.5 * RADIUS;
// Side by side, all branches of a node would take more than they need, since they lie into each other: so much of it, and at
// most so many times what its children alone take
const [NESTED, MOST_WIDE] = [0.8, 3];
// A ring grows for that in so many steps, at most so many times in each, and as if at least so much of it were free
const [STEPS, MOST_GROWN, LEAST_FREE] = [2, 3, 0.3];

/** Nodes by number, ring after ring from the middle outwards */
export interface Rings {
  /** The first node of each ring, and at the end how many there are */
  readonly starts: readonly number[];
  /** Of each node the one it hangs on, in the ring inside, or -1. Those of one stand side by side */
  readonly parents: readonly number[];
}

/** Of each node, as angles: how far it is from the next at least, and how far from its direction its children may stand */
export interface Needs {
  readonly rooms: Float64Array;
  readonly reaches: Float64Array;
}

/** What hangs on each node, as an angle: all its branches side by side, and half of what its children alone take */
function widthsOf({ starts, parents }: Rings, radii: readonly number[]) {
  const all = new Float64Array(parents.length);
  const half = new Float64Array(parents.length);
  for (let ring = radii.length - 1; ring > 0; ring -= 1) {
    const room = ROOM / radii[ring];
    for (let node = starts[ring]; node < starts[ring + 1]; node += 1) {
      const parent = parents[node];
      if (parent < 0) continue;
      half[parent] += room / 2;
      all[parent] += Math.max(room, all[node]);
    }
  }
  return { all, half };
}

/** Where a line that starts on a ring at the angle 0, and is nearest to the middle at `turn`, comes to the ring outside */
const endOf = (turn: number, radius: number, outer: number) =>
  turn + Math.acos((radius * Math.cos(turn)) / outer);

/** Where such a line is nearest to the middle if it ends at the angle `end` */
const turnOf = (end: number, radius: number, outer: number) =>
  Math.atan2(outer * Math.sin(end), outer * Math.cos(end) - radius) - TURN / 4;

/** What families may need round their parent: only what is free there, room of their own, or to go across the middle */
export type Wide = "close" | "apart" | "across";

/**
 * The children of a node stand so far from its direction that their lines pass the next node of the ring. Where they need
 * more, that one has to be further away
 */
export function needsOf(
  rings: Rings,
  radii: readonly number[],
  wide: Wide,
): Needs {
  const { starts, parents } = rings;
  const { all, half } = widthsOf(rings, radii);
  const rooms = new Float64Array(parents.length);
  const reaches = new Float64Array(parents.length).fill(Infinity);
  let inner = 0;
  radii.forEach((radius, ring) => {
    const room = ROOM / radius;
    rooms.fill(room, starts[ring], starts[ring + 1]);
    const outer = radii[ring + 1];
    if (radius === 0 || !outer) return;
    const next = 2 * radius * Math.sin(room / 2);
    const usual = endOf(room / 2 - Math.asin(CLEAR / next), radius, outer);
    // Not into the ring inside
    const most = endOf(Math.acos((inner + CLEAR) / radius), radius, outer);
    inner = radius;
    const reachFor = {
      close: () => usual,
      apart: (node: number) => {
        const nested = Math.max(half[node], (NESTED * all[node]) / 2);
        const own = Math.min(most, nested, MOST_WIDE * half[node]);
        if (own <= usual) return usual;
        const turn = turnOf(own, radius, outer);
        rooms[node] = turn + Math.acos(Math.cos(turn) - CLEAR / radius);
        return own;
      },
      across: (node: number) => (half[node] > usual ? Infinity : usual),
    }[wide];
    for (let node = starts[ring]; node < starts[ring + 1]; node += 1)
      reaches[node] = reachFor(node);
  });
  return { rooms, reaches };
}

// At least so large that beside the nodes that need more room to both sides the others have theirs
function radiusFor(rooms: Float64Array, radius: number): number {
  const wide = rooms.filter((room) => room > ROOM / radius);
  const free = wide.reduce((left, room) => left - 2 * room, TURN);
  const others = rooms.length - 2 * wide.length;
  const needed = (others * ROOM) / Math.max(LEAST_FREE, free);
  return Math.max(radius, Math.min(MOST_GROWN * radius, needed));
}

/** The radii, larger where a few nodes of a ring need much room */
export function widened(rings: Rings, radii: readonly number[]): number[] {
  const { starts } = rings;
  let found = [...radii];
  for (let step = 0; step < STEPS; step += 1) {
    const { rooms } = needsOf(rings, found, "apart");
    let last = -Infinity;
    found = found.map((radius, ring) => {
      const own = rooms.subarray(starts[ring], starts[ring + 1]);
      last = Math.max(last + GAP, radiusFor(own, radius));
      return last;
    });
  }
  return found;
}
