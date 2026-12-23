// Where new nodes stand among those that have a place, also among places that no layout of the package answers, but one
// of the application's own may.
import { expect, test } from "vitest";
import type { Place } from "./place.ts";
import { placeNew } from "./place-new.ts";
import { distance, graph, random, spot } from "../../../test/graphs.ts";

const isFinitePlace = ({ x, y }: Place) =>
  Number.isFinite(x) && Number.isFinite(y);

test("among nodes that all stand on one point, new ones get places of their own, and soon", () => {
  const old = Array.from({ length: 1000 }, (_, i) => `a${i}`);
  const added = old.map((_, i) => `b${i}`);
  const data = graph(
    [...old, ...added].join(" "),
    old.map((id, i) => `${id}>b${i}`).join(" "),
  );
  const places = placeNew(data, new Map(old.map((id) => [id, { x: 0, y: 0 }])));
  const spots = added.map((id) => places.get(id)!);
  expect(new Set(spots.map(({ x, y }) => `${x} ${y}`)).size).toBe(1000);
});

test("where the numbers are too coarse to tell two places apart, a new node still gets one, and soon", () => {
  // So close that the usual distance vanishes beside the far one's, however many circles are tried
  const before = new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 1e-20, y: 0 }],
    ["c", { x: 2e-20, y: 0 }],
    ["far", { x: 1e9, y: 1e9 }],
  ]);
  const places = placeNew(graph("a b c far new", "new>far"), before);
  expect(isFinitePlace(places.get("new")!)).toBe(true);
});

const placed = (places: Place[]) =>
  new Map(places.map((place, i) => [`old${i}`, place]));

// The new node "new" on the first of the old ones
function added(places: Place[], gap?: number): Place {
  const before = placed(places);
  const data = graph([...before.keys(), "new"].join(" "), "new>old0");
  return spot(placeNew(data, before, gap))("new");
}

test.each<[string, number, Place[]]>([
  [
    "two nodes",
    1000,
    [
      { x: 3000, y: 1000 },
      { x: 2000, y: 1000 },
    ],
  ],
  [
    "a row with one node far out",
    10,
    [
      { x: 1030, y: 500 },
      { x: 1020, y: 500 },
      { x: 20, y: 500 },
      { x: 1010, y: 500 },
      { x: 1000, y: 500 },
    ],
  ],
])(
  "a new node on one of %s, which are usually %i apart, stands off somewhat less than half of that, away from the others",
  (_, usual, places) => {
    const [anchor] = places;
    const { x, y } = added(places);
    expect(y).toBeCloseTo(anchor.y);
    expect((x - anchor.x) / usual).toBeGreaterThan(0.4);
    expect((x - anchor.x) / usual).toBeLessThan(0.5);
  },
);

test("beside a single node, which says nothing of a usual distance, a new one gets a place too", () => {
  const place = added([{ x: 5, y: 5 }]);
  expect(isFinitePlace(place)).toBe(true);
  expect(place).not.toEqual({ x: 5, y: 5 });
});

test("however crowded it is, a new node keeps more than half the gap from every other", () => {
  const gap = 20;
  const close: string[] = [];
  for (let seed = 1; seed <= 40; seed += 1) {
    const next = random(seed);
    const old = Array.from({ length: 60 }, () => ({
      x: 120 * next() - 60,
      y: 120 * next() - 60,
    }));
    const place = added(old, gap);
    old.forEach((other, i) => {
      if (distance(place, other) <= gap / 2) close.push(`${seed}: old${i}`);
    });
  }
  expect(close).toEqual([]);
});

// The others stand two by two across the first, which is so the middle: the first spot tried is to its right
test("a spot just half the gap from another node is taken, and one that is a little further from all is free", () => {
  const middle = { x: 0, y: 0 };
  const taken = added([middle, { x: 30, y: 0 }, { x: -30, y: 0 }], 20);
  expect(distance(taken, { x: 30, y: 0 })).toBeGreaterThan(10);
  const around = [
    [29, -8],
    [17, 29],
    [17, -29],
  ].flatMap(([x, y]) => [
    { x, y },
    { x: -x, y: -y },
  ]);
  expect(distance(added([middle, ...around], 20), middle)).toBeCloseTo(20);
});

test("nodes that hang on nothing stand well below the rest and as well apart", () => {
  const before = placed([
    { x: 0, y: 0 },
    { x: 100, y: 50 },
  ]);
  const at = spot(placeNew(graph("old0 old1 m n o"), before, 20));
  const rest = ["m", "n", "o"].map(at);
  for (const [i, place] of rest.entries()) {
    expect(place.y).toBeLessThan(-20);
    for (const other of rest.slice(i + 1))
      expect(distance(place, other)).toBeGreaterThan(20);
  }
});
