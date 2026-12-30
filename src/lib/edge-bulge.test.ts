// How far a bent line lies beyond its ends, against the line itself, and how much of that the whole view has room for.
import { expect, test } from "vitest";
import { random } from "../../test/graphs.ts";
import { staged } from "../../test/view-stage.ts";
import { bulgeOf, middleOf } from "./edge-line.ts";
import type { Place } from "./layout/place.ts";

const next = random(7);
const place = (): Place => ({ x: 400 * next() - 200, y: 400 * next() - 200 });

test.each(Array.from({ length: 12 }, (_, i) => [i % 2 === 0 ? 0.4 : -1.5, i]))(
  "a line that bends by %d reaches as far along each axis as its furthest point, line %i",
  (curvature) => {
    const [from, to] = [place(), place()];
    const line = { path: "curved", curvature } as const;
    // The middle of an edge is told on the screen, whose y grows downwards
    const flip = ({ x, y }: Place): Place => ({ x, y: -y });
    const points = Array.from({ length: 2001 }, (_, i) =>
      flip(middleOf(flip(from), flip(to), line, i / 2000)),
    );
    const bulge = bulgeOf(from, to, line);
    for (const axis of ["x", "y"] as const) {
      const all = points.map((point) => point[axis]);
      const told = [from[axis], to[axis], bulge[axis]];
      expect(Math.min(...told)).toBeCloseTo(Math.min(...all), 2);
      expect(Math.max(...told)).toBeCloseTo(Math.max(...all), 2);
    }
  },
);

test("the lines over a long and low graph have room by its length, not by its height", () => {
  const ids = ["a", "b", "c"];
  const places = new Map(
    ids.map((id, i) => [id, { x: 500 * i + 900, y: 700 }]),
  );
  const screen = { width: 1000, height: 200 };
  const across = (types: readonly string[]) => {
    const seen = staged(
      {
        nodes: ids.map((id) => ({ id, label: id })),
        edges: types.map((type) => ({ source: "a", target: "c", type })),
      },
      places,
      10,
      { screen },
    );
    return seen.it.spot("c")!.x - seen.it.spot("a")!.x;
  };
  expect(across(["one"])).toBeGreaterThan(650);
  // Of ten lines the outer ones would need more than a quarter of the length above and below the nodes: they have so much, by
  // which 500 units are to be seen in what is left of the height
  expect(across([..."abcdefghij"])).toBeCloseTo((1000 / 500) * 140, 0);
});
