// The room that a box takes: on the screen, among what covers the view, and for names that keep off it.
import { expect, test } from "vitest";
import { Box } from "./box.ts";
import { TOOLS } from "./tools.ts";

// A letter is 10 px wide and a line 12 px high
const width = (text: string) => 10 * text.length;
const boxOf = (lines: string[]) =>
  new Box(TOOLS, { lines, isCut: false }, undefined, width, 12);
// 88 by 42 px
const WIDE = boxOf(["abcdef", "gh"]);
// 38 by 78 px
const HIGH = boxOf(["a", "b", "c", "d", "e"]);

const at = (x: number, y: number) => ({ x, y });
const TEXT = { width, height: 12, cut: (text: string) => text, most: 60 };

test.each([
  ["over it, where there is room", 200, "above", 175.5],
  ["over it, where there is just room", 36.5, "above", 12],
  ["under it, where there is no room over it", 36, "below", 60.5],
])("the whole name of a box is written %s", (_, y, side, middle) => {
  const where = { at: at(100, y), share: 0.5 };
  expect(WIDE.stand("aaaaa bbbbb", TEXT, where)).toMatchObject({
    ...{ x: 100, y: middle },
    spot: { side, lines: ["aaaaa", "bbbbb"] },
  });
});

// At half its size 44 by 21 px, and the cover is from 100 to 140 and from 50 to 70
const COVER = { x: 100, y: 50, width: 40, height: 20 };

test.each([
  ["in its middle", 120, 60, 80.5],
  ["just over its left side", 78.1, 60, 80.5],
  ["just over its right side", 161.9, 60, 80.5],
  ["just over its top", 120, 39.6, 80.5],
  ["just over its bottom", 120, 80.4, 80.5],
  ["touching it from the left", 78, 60, undefined],
  ["touching it from the right", 162, 60, undefined],
  ["touching it from above", 120, 39.5, undefined],
  ["touching it from below", 120, 80.5, undefined],
])(
  "a box %s lies under what covers the view, or not, and is told how far down its middle has to go",
  (_, x, y, down) => {
    expect(WIDE.under(at(x, y), 0.5, COVER)).toBe(down);
  },
);

test("the bounds of a graph reach around a box, and stay where they reach further already", () => {
  const point = { x: [0, 0], y: [0, 0] } as const;
  const bounds = WIDE.widen({ x: [...point.x], y: [...point.y] }, at(10, -5));
  expect(bounds).toEqual({ x: [-34, 54], y: [-26, 16] });
  const far = { x: [-500, 500], y: [-500, 500] } as const;
  expect(WIDE.widen({ x: [...far.x], y: [...far.y] }, at(10, -5))).toEqual(far);
});

// At half its size its sides are 22 px and 10.5 px from its middle, which is at 100, 100
test.each<[string, [number, number][], number]>([
  ["to the right", [[200, 100]], 22],
  ["to the left", [[0, 100]], 22],
  ["upwards", [[100, 0]], 10.5],
  ["aslant, out through the top side", [[140, 70]], 17.5],
  ["that ends inside of it", [[105, 100]], 5],
  [
    "that goes down and then up and out",
    [
      [100, 105],
      [100, 0],
    ],
    20.5,
  ],
  [
    "that turns inside of it",
    [
      [110, 100],
      [110, 0],
    ],
    20.5,
  ],
  [
    "that turns on a side and goes along it",
    [
      [122, 100],
      [122, 200],
    ],
    32.5,
  ],
  [
    "that has more pieces once it is out",
    [
      [200, 100],
      [200, 200],
    ],
    22,
  ],
])("of a way %s the part in the box is measured", (_, way, long) => {
  const places = [[100, 100] as const, ...way].map(([x, y]) => at(x, y));
  expect(WIDE.covered(places, 0.5)).toBeCloseTo(long, 8);
});

const rounded = (discs: ReturnType<typeof WIDE.discs>) =>
  discs.map((disc) => ({
    ...disc,
    ...{ ox: Math.round(disc.ox), oy: Math.round(disc.oy) },
    r: Math.round(disc.r),
  }));

test("a wide box is covered by discs side by side, and a high one by discs one over the other", () => {
  const disc = (ox: number, oy: number, r: number) => ({
    ...{ x: 3, y: 4, ox, oy, r, free: 2 },
  });
  expect(rounded(WIDE.discs(3, 4))).toEqual([
    disc(-29, 0, 26),
    disc(0, 0, 26),
    disc(29, 0, 26),
  ]);
  expect(rounded(HIGH.discs(3, 4))).toEqual([
    disc(0, -26, 23),
    disc(0, 0, 23),
    disc(0, 26, 23),
  ]);
});
