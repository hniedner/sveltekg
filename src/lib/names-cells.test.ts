// What lies near a place is found without looking at all there is: the same as looking at all of it would find.
import { expect, test } from "vitest";
import { linesIn, placesIn, sizingOf, type Box } from "./names/cells.ts";
import type { Piece } from "./names/through.ts";
import { random } from "../../test/graphs.ts";

type Point = { readonly x: number; readonly y: number };

// Nodes strewn over a square far from 0, and in one of these all on one place but a few, and one far out
function places(seed: number, heap: number): Point[] {
  const next = random(seed);
  const strewn = Array.from({ length: heap ? 1000 : 400 }, (_, i) =>
    i < heap
      ? { x: 5000, y: -3000 }
      : { x: 5000 + 900 * next(), y: -3000 + 900 * next() },
  );
  return heap ? [...strewn, { x: 9e5, y: 9e5 }] : strewn;
}

const linesBetween = (at: readonly Point[], seed: number): Piece[] => {
  const next = random(seed);
  const any = () => at[Math.floor(next() * at.length)];
  return Array.from({ length: 150 }, (_, i) => {
    const from = any();
    // Most are short, some cross all, some stand upright
    const to = i % 5 ? { x: from.x + 60 * next() - 30, y: any().y } : any();
    const end = i % 7 ? to : { x: from.x, y: to.y };
    return { px: from.x, py: from.y, qx: end.x, qy: end.y };
  });
};

const boxAround = ({ x, y }: Point, far: number): Box => ({
  x: [x - far, x + far],
  y: [y - far, y + far],
});

const isIn = ({ x, y }: Point, box: Box, at: Point, far: number) =>
  x >= box.x[0] &&
  x <= box.x[1] &&
  y >= box.y[0] &&
  y <= box.y[1] &&
  Math.hypot(x - at.x, y - at.y) <= far;

// Points all along a line
const along = ({ px, py, qx, qy }: Piece): Point[] =>
  Array.from({ length: 2001 }, (_, i) => ({
    x: px + ((qx - px) * i) / 2000,
    y: py + ((qy - py) * i) / 2000,
  }));

interface Search {
  around(
    place: Point,
    within: Box,
    reach: () => number,
    visit: (thing: number) => boolean,
  ): void;
}

function found(search: Search, at: Point, far: number): number[] {
  const all: number[] = [];
  search.around(
    at,
    boxAround(at, far),
    () => far,
    (thing) => {
      all.push(thing);
      return false;
    },
  );
  return all;
}

// What of `things` a search misses, and what it tells twice
function faults(
  search: Search,
  at: readonly Point[],
  things: readonly (readonly Point[])[],
  unit = 1,
): string[] {
  const wrong: string[] = [];
  for (const [i, place] of at.entries()) {
    if (i % 40) continue;
    for (const far of [8 * unit, 70 * unit, 2000 * unit]) {
      const all = found(search, place, far);
      const told = new Set(all);
      if (told.size !== all.length) wrong.push(`twice at ${i}, ${far}`);
      const box = boxAround(place, far);
      things.forEach((points, thing) => {
        if (!told.has(thing) && points.some((p) => isIn(p, box, place, far)))
          wrong.push(`${thing} at ${i}, ${far}`);
      });
    }
  }
  return wrong;
}

test.each([
  ["evenly", 0],
  ["most of them in a heap", 600],
])("with nodes that lie %s all places and lines near are found", (_, heap) => {
  const at = places(3, heap);
  const lines = linesBetween(at, 4);
  const sizing = sizingOf(at);
  const points = at.map((place) => [place]);
  expect(faults(placesIn(at, sizing), at, points)).toEqual([]);
  expect(faults(linesIn(lines, sizing), at, lines.map(along))).toEqual([]);
});

// As an application's own layout may have them, in units of its own
test("with nodes that all lie within one unit all places and lines near are found", () => {
  const unit = 0.001;
  const at = places(3, 0).map(({ x, y }) => ({ x: x * unit, y: y * unit }));
  const lines = linesBetween(at, 4);
  const sizing = sizingOf(at);
  const points = at.map((place) => [place]);
  expect(faults(placesIn(at, sizing), at, points, unit)).toEqual([]);
  expect(faults(linesIn(lines, sizing), at, lines.map(along), unit)).toEqual(
    [],
  );
});

test("a line that is far longer than all others is found wherever it passes", () => {
  const at = places(5, 0);
  const short = at.map(({ x, y }) => ({ px: x, py: y, qx: x + 1, qy: y + 1 }));
  const lines = [...short, { px: 5000, py: -3000, qx: 8e5, qy: 7e5 }];
  const near = found(linesIn(lines, sizingOf(at)), { x: 5450, y: -2618 }, 100);
  expect(near).toContain(short.length);
});

test("a search ends where it is told that it is enough", () => {
  const at = places(6, 0);
  const lines = linesBetween(at, 7);
  const sizing = sizingOf(at);
  for (const search of [placesIn(at, sizing), linesIn(lines, sizing)])
    for (const enough of [1, 2, 9]) {
      let told = 0;
      search.around(
        at[0],
        boxAround(at[0], 2000),
        () => 2000,
        () => (told += 1) >= enough,
      );
      expect(told).toBe(enough);
    }
});
