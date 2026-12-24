// Which names show from further away than the whole graph, where they stand.
import { expect, test } from "vitest";
import { isClear, showFromAway } from "./away.ts";
import type { Name, Standing, Zooms } from "./named.ts";
import { finished } from "./parts.ts";
import type { Spot } from "./spots.ts";
import { lastMeeting } from "./through.ts";
import { Under, type Mark, type Way } from "./under.ts";

const GROWN = { from: 0, to: Infinity, at: 1, by: 0 };
// Right of its node
const SPOT: Spot = {
  ...{ side: "right", lines: ["name"], w: 40, h: 16 },
  ...{ x0: 30, y0: 0, x1: 0, y1: 0 },
};
const STANDING: Standing = { ...SPOT, from: 1, ground: false };

const at = (x: number, y: number) => ({ x, y, size: 8 });
const line = (from: number, to: number, ...points: number[]): Way => ({
  ...{ from, to, points },
});

// The name of the node at 0 is 10 to 50 units right of it at zoom 1. Lines of two others run down through it
const NODES = [at(0, 0), at(20, 100), at(20, -100), at(40, 100), at(40, -100)];
const ONE = line(1, 2, 20, 100, 20, -100);
const TWO = line(3, 4, 40, 100, 40, -100);
const OWN = line(0, 1, 0, 0, 100, 0);
const HEAD: Mark = { at: 1, x: 30, y: 0, ox: 0, oy: 0, r: 5, free: 4 };

test.each<[string, typeof NODES, Way[], Mark[], number, boolean]>([
  ["nothing is", NODES, [], [], 0, true],
  ["a node is", [at(0, 0), at(30, 0)], [], [], Infinity, false],
  ["the head of an arrow is", NODES, [], [HEAD], Infinity, false],
  ["one line is, and none may be", NODES, [ONE], [], 0, false],
  ["one line is, which may be", NODES, [ONE], [], 1, true],
  ["two lines are, and one may be", NODES, [ONE, TWO], [], 1, false],
  ["two lines are, and two may be", NODES, [ONE, TWO], [], 2, true],
  ["a line of its own is, and none may be", NODES, [OWN], [], 0, false],
  [
    "a line of its own and another are, and one may be",
    NODES,
    [OWN, ONE],
    [],
    1,
    true,
  ],
])("a place is clear or not where %s under it", (_, ...rest) => {
  const [nodes, ways, marks, most, expected] = rest;
  const under = new Under(nodes, ways, marks, [GROWN]);
  expect(isClear(under, 0, STANDING, 1, most)).toBe(expected);
});

const ZOOMS: Zooms = { far: 0.1, whole: 1, phases: [GROWN] };
const name = (x: number): Name => ({
  ...{ label: "name", size: 8, heads: 0, marked: false, leads: false },
  ...{ x, y: 0, rank: 0 },
});

// The zoom from which each name shows, of those that are free from the zoom that `free` says
function fromAway(places: number[], free: number[]) {
  const standing = new Map<number, Standing>(
    places.map((_, i) => [i, STANDING]),
  );
  finished(
    showFromAway(
      places.map(name),
      standing,
      ZOOMS,
      { x: 50, y: 8 },
      (index, _, zoom) => zoom >= free[index],
    ),
  );
  return places.map((_, i) => standing.get(i)!.from);
}

// Up to which zoom two names meet that are so far apart
const meet = (apart: number) =>
  lastMeeting({ ...SPOT, x: 0, y: 0 }, { ...SPOT, x: apart, y: 0 }, GROWN);

test("names that never meet show from the furthest zoom on", () => {
  expect(fromAway([0, 10_000], [0, 0])).toEqual([0.1, 0.1]);
});

test("a name waits for the zoom at which it meets none that shows there", () => {
  // They meet far out only
  const apart = 160;
  expect(meet(apart)).toBeGreaterThan(0.1);
  expect(meet(apart)).toBeLessThan(0.6);
  const [first, second] = fromAway([0, apart], [0, 0]);
  expect(first).toBe(0.1);
  expect(second).toBeGreaterThanOrEqual(meet(apart));
  expect(second).toBeLessThan(1);
});

test("a name that shows from closer on takes no room further out", () => {
  // The first is free only close up, where the two are apart: the second shows from the furthest zoom
  const [first, second] = fromAway([0, 160], [0.5, 0]);
  expect(first).toBeGreaterThanOrEqual(0.5);
  expect(second).toBe(0.1);
});
