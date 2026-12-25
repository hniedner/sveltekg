// What only touches a name is not under it: a line along its side, a name that stands just beside it. Random numbers
// never hit these exactly.
import { expect, test } from "vitest";
import {
  boundsIn,
  lastMeeting,
  lastThrough,
  leavesThrough,
  type Box,
  type Placed,
} from "./through.ts";

const GROWN = { from: 0, to: Infinity, at: 1, by: 0 };

// A name of 60 by 16 whose middle is so far from its node: free of it are 32 pixels to either side and 7 up and down
const off = (x0: number, y0: number): Box => ({
  ...{ x0, y0, x1: 0, y1: 0 },
  ...{ w: 60, h: 16 },
});

test.each([
  ["lower", off(40, 7), 1, 0],
  ["upper", off(40, -7), 1, 0],
  ["left", off(32, 40), 0, 1],
  ["right", off(-32, 40), 0, 1],
])(
  "a line that leaves its node along the %s side of the name is not through it",
  (_, name, x, y) => {
    expect(leavesThrough(x, y, name, 1)).toBe(false);
    // A pixel nearer and it is
    const nearer = off(
      name.x0 - Math.sign(name.x0),
      name.y0 - Math.sign(name.y0),
    );
    expect(leavesThrough(x, y, nearer, 1)).toBe(true);
  },
);

// The name's left side is straight over its node, and the line begins or ends between the two
const OVER_SIDE = boundsIn(off(32, 17), GROWN);

test.each([
  ["begins", { px: 0, py: 5, qx: -100, qy: 5 }],
  ["ends", { px: -100, py: 5, qx: 0, qy: 5 }],
])(
  "a line that %s in line with a name's side and leads away from it is at no zoom through it",
  (_, piece) => {
    expect(lastThrough(piece, OVER_SIDE)).toBe(0);
    const across = { ...piece, qx: -piece.qx, px: -piece.px };
    expect(lastThrough(across, OVER_SIDE)).toBeGreaterThan(1);
  },
);

// 40 wide and 16 high: two of them are just free of each other 48 pixels apart sideways, or 17 apart upwards
const placed = (x0: number, y0: number, x = 0, y = 0): Placed => ({
  ...{ x0, y0, x1: 0, y1: 0 },
  ...{ w: 40, h: 16, x, y },
});

// Two numbers that should be one, as they come out of reckoning a place in two ways
const [MORE, LESS] = [0.1 + 0.2, 0.3];

test.each([
  ["right of the other, their nodes on one spot", placed(48, 0), placed(0, 0)],
  ["left of the other, their nodes on one spot", placed(-48, 0), placed(0, 0)],
  ["over the other, their nodes on one spot", placed(0, 17), placed(0, 0)],
  ["under the other, their nodes on one spot", placed(0, -17), placed(0, 0)],
  [
    "right of the other, their nodes a rounding error apart",
    placed(48, 0, MORE),
    placed(0, 0, LESS),
  ],
  [
    "over the other, their nodes a rounding error apart",
    placed(0, 17, 0, MORE),
    placed(0, 0, 0, LESS),
  ],
])("a name just %s never meets it", (_, one, other) => {
  expect(lastMeeting(one, other, GROWN)).toBe(0);
  // A pixel nearer and they meet at every zoom, or as good as
  const nearer = {
    x0: one.x0 - Math.sign(one.x0),
    y0: one.y0 - Math.sign(one.y0),
  };
  expect(lastMeeting({ ...one, ...nearer }, other, GROWN)).toBeGreaterThan(1e9);
});
