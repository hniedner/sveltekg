// How large something is seen in a view: distances shrink with the whole picture, names do not.
import { sidesOf, type Seen } from "../seen.js";
import { endsOf, type Reach } from "./form.js";

/** Something at a place, that reaches so far to both sides at any scale */
export interface Mark {
  readonly at: number;
  readonly wide: Reach;
}

// Beside the outermost names, in pixels, and the least that is counted with
const AROUND = 30;
const LEAST = 100;

// Where the names alone take more than the view it is the least: others are divided by it, and in one column the rows
// are as much farther apart
const LARGEST = 8;
const SMALLEST = 0.1;

const furthest = (marks: readonly Mark[], far: (mark: Mark) => number): Mark =>
  marks.reduce((most, next) => (far(next) > far(most) ? next : most));

// The whole view is no more than so much smaller for the names beside its nodes (room.ts),
// where most of them have no room in it anyway
const SMALLER = 2 / 3;
const CROWDED = 0.4;

/** The scale at which marks along one side fit into so many pixels */
export function scaleOf(
  marks: readonly Mark[],
  pixels: number,
  /** In one column all names have the same room */
  isColumn = false,
): number {
  let scale = LARGEST;
  // From one that is too large to the one at which the two outermost there just fit, until these stay the outermost
  for (let last = Infinity; scale < last;) {
    last = scale;
    const most = furthest(marks, ({ at, wide }) => at * last + wide[1]);
    const least = furthest(marks, ({ at, wide }) => wide[0] - at * last);
    const free = pixels - most.wide[1] - least.wide[0];
    scale = free > 0 ? Math.min(last, free / (most.at - least.at)) : 0;
  }
  if (isColumn) return Math.max(SMALLEST, scale);
  const [first, last] = endsOf(marks.map(({ at }) => at));
  const bare = (SMALLER * pixels) / Math.max(1, last - first);
  return Math.max(scale, Math.min(CROWDED, bare));
}

/** What of the view the graph may take. Ranks have room for names closer too, where letters have their full size */
export function roomIn(seen: Seen): Seen["view"] {
  const { width, height } = sidesOf(seen);
  return {
    width: Math.max(LEAST, width - 2 * AROUND),
    height: Math.max(LEAST, height - 2 * AROUND),
  };
}
