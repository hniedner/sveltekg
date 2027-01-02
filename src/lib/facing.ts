// A line that leaves a node at the side that faces the other one, level or upright, and comes to that at its facing side:
// the way `horizontal` or `vertical` of an application's style, in every layout. It goes by where its nodes stand alone,
// and without a leap: as the room between the two sides goes, the straight pieces at its ends do, and then it leans over
// into the straight line that it is where neither side faces the other.
import type { DrawnNode, Ranks } from "./graph.ts";
import { hurried } from "./head-room.js";

type Axis = Ranks["along"];
type End = Pick<DrawnNode, "x" | "y" | "size" | "box" | "isScaled">;

// Among boxes one unit of a layout is a pixel at 1:1, as all is drawn to scale. Beyond a side so much is straight, with
// the head of the arrow on it, in a room of so much at least; in one of less than the last it leans
const [STEM, ROOM, LEAST] = [20, 64, 24];
// Dots keep their size, whatever a unit is: there it is a share of the way, and it leans where it is so much steeper than
// level, up to where it is as good as upright
const PART = 0.3;
const [LEVEL, UPRIGHT] = [0.05, 0.01];
// The bent piece is no less, and does not begin or end nearer to a node
const [BENT, NEAR] = [0.05, 0.1];
// Of the way, under a wide box at its end and the head of its arrow
const MOST_EVEN = 0.75;

// By which it is divided, in units of the layout
const LEAST_WAY = 1e-9;

const within = (least: number, value: number, most: number) =>
  Math.max(least, Math.min(most, value));

const eased = (share: number) => {
  const at = within(0, share, 1);
  return at * at * (3 - 2 * at);
};

const halfOf = ({ box, size }: End, along: Axis) =>
  box ? (along === "x" ? box.w : box.h) / 2 : size;

// Where the bent piece is, between two others, so that there is always one
function bentIn(from: number, to: number) {
  const middle = within(NEAR + BENT, (from + to) / 2, 1 - NEAR - BENT);
  return {
    from: within(0, from, middle - BENT),
    to: within(middle + BENT, to, 1),
  };
}

function amongBoxes(along: Axis, source: End, target: End, run: number) {
  const [half, other] = [halfOf(source, along), halfOf(target, along)];
  const free = Math.max(0, run - half - other);
  const stem = Math.min(1, free / ROOM) * STEM;
  const bent = bentIn((half + stem) / run, 1 - (other + stem) / run);
  return {
    ...bent,
    even: Math.min(MOST_EVEN, (other + stem) / run),
    lean: 1 - eased(free / LEAST),
  };
}

const amongDots = (run: number, over: number) => ({
  ...{ from: PART, to: 1 - PART },
  lean: 1 - eased((run / (over || run || 1) - UPRIGHT) / (LEVEL - UPRIGHT)),
});

// To the side of it, as a share of its length: up from a level line that leads to the right, and square to one that leans
function besideOf(wx: number, wy: number, apart: number, lean: number) {
  const long = Math.hypot(wx, wy);
  // Two on almost one point have no way either
  if (apart === 0 || long < LEAST_WAY) return undefined;
  const x = (-lean * wy) / long;
  const y = (1 - lean) * Math.sign(wx) + (lean * wx) / long;
  const by = apart / (long * Math.hypot(x, y));
  return { along: x * by, over: y * by };
}

/**
 * `apart`: how far to its left it is beside others between the same two nodes, and `head`: how long the head of its arrow
 * is, both in units of the layout. Dots stay as large as they are at every scale, so for them nothing is known of the head
 */
export function facing(
  along: Axis,
  source: End,
  target: End,
  apart: number,
  head = 0,
): Ranks {
  const over = along === "x" ? "y" : "x";
  const [wx, wy] = [target[along] - source[along], target[over] - source[over]];
  const run = Math.max(Math.abs(wx), LEAST_WAY);
  const way = source.isScaled
    ? amongBoxes(along, source, target, run)
    : amongDots(Math.abs(wx), Math.abs(wy));
  const half = [halfOf(target, along), halfOf(target, over)] as const;
  const headed = {
    way: [wx, wy],
    half,
    head: source.isScaled ? head : 0,
  } as const;
  return {
    ...{ along, ...way, aside: 0, apart },
    beside: besideOf(wx, wy, apart, way.lean),
    hurried: hurried(way, headed),
  };
}
