// Where a name stands beside its node: at the side that is named, close by, and never on the dot.
import { expect, test } from "vitest";
import { blockOf, offOf, spotAt, spotsOf, type Side } from "./spots.js";

const SIDES: readonly Side[] = [
  ...["right", "left", "below", "above"],
  ...["right down", "right up", "left down", "left up"],
  ...["above right", "above left", "below right", "below left"],
] as Side[];

const BLOCK = { lines: ["Amber kettle"], w: 72, h: 16 };
const SIZES = [3, 10, 20];

// The box of a name from the middle of its node, y upwards
const boxAt = (side: Side, size: number, block = BLOCK) => {
  const { dx, dy } = offOf(spotAt(side, block, size), 1);
  return {
    x: dx,
    y: dy,
    left: dx - block.w / 2,
    right: dx + block.w / 2,
    low: dy - block.h / 2,
    high: dy + block.h / 2,
  };
};

// How far from the middle of the node the box begins
const away = ({ left, right, low, high }: ReturnType<typeof boxAt>) =>
  Math.hypot(Math.max(left, 0, -right), Math.max(low, 0, -high));

test.each(SIDES)(
  "a name %s is at that side of its node, clear of the dot and close by",
  (side) => {
    for (const size of SIZES) {
      const box = boxAt(side, size);
      // At the corners the dot is round and the box is not
      expect(away(box)).toBeGreaterThanOrEqual(size);
      expect(away(box)).toBeLessThan(size + 8);
      if (side.includes("right")) expect(box.x).toBeGreaterThan(0);
      else if (side.includes("left")) expect(box.x).toBeLessThan(0);
      else expect(box.x).toBe(0);
      if (/above|up$/.test(side)) expect(box.low).toBeGreaterThan(0);
      else if (/below|down$/.test(side)) expect(box.high).toBeLessThan(0);
      else expect(box.y).toBe(0);
    }
  },
);

test.each(["above right", "above left", "below right", "below left"] as const)(
  "a name %s is moved aside, and still reaches over its node",
  (side) => {
    const box = boxAt(side, 10);
    expect(box.left).toBeLessThan(0);
    expect(box.right).toBeGreaterThan(0);
    expect(Math.abs(box.x)).toBeGreaterThan(BLOCK.w / 10);
  },
);

test.each(["right up", "right down", "left up", "left down"] as const)(
  "a name %s is wholly beside its node and off its middle row",
  (side) => {
    const box = boxAt(side, 10);
    expect(Math.min(Math.abs(box.left), Math.abs(box.right))).toBeGreaterThan(
      5,
    );
    expect(box.left * box.right).toBeGreaterThan(0);
    expect(box.low * box.high).toBeGreaterThan(0);
  },
);

const ONE = blockOf(["amber kettle drum"], {
  width: (of) => 6 * of.length,
  height: 16,
  cut: (of) => of,
  most: 200,
});
const TWO = { lines: ["amber kettle", "drum"], w: 72, h: 32 };

test("beside a node a name is rather on one line, over and under it rather on two", () => {
  const spots = spotsOf([ONE, TWO], 5, SIDES);
  for (const side of SIDES) {
    const [first] = spots.filter((spot) => spot.side === side);
    const isAside = !/^(above|below)/.test(side);
    expect([side, first.lines.length]).toEqual([side, isAside ? 1 : 2]);
  }
});
