// How large and in which proportions a force graph is seen: stretched towards the view's shape, but not out of its own.
import { expect, test } from "vitest";
import { boxOf, type Place } from "./place.ts";
import {
  asSeen,
  disc,
  lying,
  seenIn,
  type Lying,
} from "../../../test/made-places.ts";
import { distance, random } from "../../../test/graphs.ts";

// Many short edges that all lead up, beside each other over a broad and shallow ground: seen as it lies
function broad(count: number, wide: number, high: number): Lying {
  const next = random(count);
  const feet = Array.from({ length: count / 2 }, (_, i) => ({
    x: (wide * i) / (count / 2 - 1),
    y: (high - 30) * next(),
  }));
  return lying(
    feet.flatMap(({ x, y }) => [
      { x, y },
      // Not quite upright, so that the lean says which way is up
      { x: x + 1, y: y + 30 },
    ]),
    feet.map((_, i) => [2 * i, 2 * i + 1]),
  );
}

// Which side of the line from a to b a third point lies on
const side = (a: Place, b: Place, c: Place) =>
  Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

test.each<[string, Lying]>([
  ["a disc", lying(disc(30))],
  ["a disc with another seed", lying(disc(40, 7))],
  ["a broad and shallow graph", broad(30, 1200, 60)],
  ["a graph whose edges lead one way", broad(30, 300, 600)],
])(
  "%s is seen as it is: turned, not mirrored, and at most twice as much stretched one way as the other",
  (_, graph) => {
    const { at } = asSeen(graph);
    const [from, to] = [[...graph.places.values()], [...at.values()]];
    const stretch: number[] = [];
    const mirrored: string[] = [];
    for (let i = 2; i < from.length; i += 1)
      for (let j = 1; j < i; j += 1) {
        stretch.push(distance(to[i], to[j]) / distance(from[i], from[j]));
        if (side(from[0], from[j], from[i]) !== side(to[0], to[j], to[i]))
          mirrored.push(`${j} ${i}`);
      }
    expect(mirrored).toEqual([]);
    expect(Math.max(...stretch) / Math.min(...stretch)).toBeLessThan(2);
  },
);

test("a small round graph is seen broader than high in a broad view, with room beside it for names", () => {
  const { wide, high } = asSeen(lying(disc(30)));
  expect(wide / high).toBeGreaterThan(1.15);
  expect(wide / high).toBeLessThan(1280 / 720);
});

test("a small round graph is seen higher than broad in a tall view", () => {
  const { wide, high } = asSeen(lying(disc(30)), seenIn(500, 900));
  expect(high / wide).toBeGreaterThan(1.15);
});

test("a graph broader than the view's shape is stretched upwards towards it, not beyond", () => {
  const graph = broad(30, 1200, 480);
  const { x, y } = boxOf(graph.places);
  const { wide, high } = asSeen(graph);
  // As it lies it is more than twice as broad as high
  expect(wide / high).toBeLessThan((0.8 * (x[1] - x[0])) / (y[1] - y[0]));
  expect(wide / high).toBeGreaterThan(1);
});

test.each(
  [
    [30, 0.4],
    [30, 1],
    [30, 3],
    [60, 0.4],
    [60, 2],
    [60, 6],
  ].map(([count, shape]) => ({ count, shape })),
)(
  "a graph of $count nodes, $shape times as broad as high, takes most of the view at full size",
  ({ count, shape }) => {
    const places = disc(count).map(({ x, y }) => ({ x: x * shape, y }));
    const { wide, high } = asSeen(lying(places));
    expect(Math.max(wide / 1280, high / 720)).toBeGreaterThan(0.6);
    // Never so large that the whole is seen much smaller than it is
    expect(Math.max(wide / 1280, high / 720)).toBeLessThan(1.2);
  },
);

test("a graph of a few nodes takes less of the view than one of many", () => {
  const side = (count: number) => {
    const { wide, high } = asSeen(lying(disc(count)));
    return Math.max(wide, high);
  };
  expect(side(4)).toBeLessThan(0.7 * side(30));
});

test("a broad graph whose edges lead one way fills the view too", () => {
  const { wide, high } = asSeen(broad(30, 1200, 480));
  expect(Math.max(wide / 1280, high / 720)).toBeGreaterThan(0.7);
  expect(Math.max(wide / 1280, high / 720)).toBeLessThan(1.2);
});
