// How large places with names are seen: distances shrink with the whole picture, names do not.
import { expect, test } from "vitest";
import { scaleOf } from "./ranks/fit.ts";

const mark = (at: number, before: number, after: number) =>
  ({ at, wide: [before, after] }) as const;

// What the marks take in pixels at a scale
const taken = (marks: ReturnType<typeof mark>[], scale: number) =>
  Math.max(...marks.map(({ at, wide }) => at * scale + wide[1])) +
  Math.max(...marks.map(({ at, wide }) => wide[0] - at * scale));

test("long names of places inside, to both sides, fill one column's view and do not go beyond it", () => {
  // Seen small, the names inside reach further than those at the ends
  const marks = [
    mark(0, 10, 10),
    mark(150, 250, 10),
    mark(800, 10, 280),
    mark(1000, 10, 10),
  ];
  expect(taken(marks, scaleOf(marks, 600, true))).toBeCloseTo(600, 6);
});

test("two that reach equally far at the scale that just fits do not take from it", () => {
  // At 6 pixels to a unit both reach as far to the left
  const marks = [mark(100, 50, 100), mark(125, 200, 100)];
  expect(scaleOf(marks, 300, true)).toBeCloseTo(6, 6);
});

test.each([
  ["all of it", 300],
  ["more than it", 400],
])(
  "where the names alone take %s, the scale is next to nothing and still to be divided by",
  (_, wide) => {
    const marks = [mark(0, wide, 0), mark(1000, 0, 300)];
    const scale = scaleOf(marks, 600, true);
    expect(scale).toBeGreaterThan(0);
    expect(scale).toBeLessThan(0.001);
  },
);
