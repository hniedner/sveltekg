// Names far down the list, and names that gave way: who gets a place first as the view comes closer.
import { expect, test } from "vitest";
import { name, placedIn, wall } from "../../../test/name-crowds.ts";

// So many times as close as whole at which the name with this number shows first, though arrow heads lie all round it
function firstSeen(number: number): number {
  const names = Array.from({ length: number + 1 }, (_, i) =>
    name(i === number ? "Heart" : "", 0, 0),
  );
  const heads = { x: 0, y: 0, ox: 0, oy: 0, r: 2000, free: 0 };
  const marks = [{ ...heads, at: number }];
  const at = placedIn({ names, ways: [], marks, whole: 4, isGrown: true });
  const zooms = Array.from({ length: 60 }, (_, i) => 1.1 ** i);
  return zooms.find((closer) => at(closer).has(number)) ?? Infinity;
}

test("names that wait get any place a few hundred at a time, the more important first: one far down the list waits longer", () => {
  const [high, next, low] = [100, 300, 3100].map(firstSeen);
  expect(high).toBeLessThanOrEqual(next);
  expect(next).toBeLessThan(low);
  expect(low).toBeLessThan(Infinity);
});

// Lines of a node far off that run from a place to all sides but one, at `open` degrees
const raysFrom = (x: number, open: number) =>
  Array.from({ length: 63 }, (_, i) => {
    const turn = ((open + 55 + 4 * i) * Math.PI) / 180;
    const [across, up] = [Math.cos(turn), Math.sin(turn)];
    return wall(x, 0, x + 3000 * across, 3000 * up);
  }).map((way) => ({ ...way, from: 3, to: 3 }));

test("of two names that wait for one place, the one that gave way has it first if it matters more", () => {
  // Two on one place, with room at the right alone; a third that matters more has room at the left alone, and takes it
  const names = [
    name("Amber", 0, 0, { rank: 1 }),
    name("Cedar", 0, 0, { rank: 1 }),
    name("Lower kind", 80, 0),
    name("", 1000, 1000),
  ];
  const ways = [...raysFrom(0, 0), ...raysFrom(80, 180)];
  const at = placedIn({ names, ways, whole: 1, isGrown: true });
  expect([...at(1).keys()]).toEqual([2]);
  // A little closer the third is out of the way
  expect([...at(1.8).keys()].sort()).toEqual([0, 2]);
});
