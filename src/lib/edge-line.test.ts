// Against the drawing library's own lines: site/browser/labels.spec.ts
import { expect, test } from "vitest";
import { middleOf, reachOf, tipOf } from "./edge-line.ts";

const from = { x: 0, y: 100 };
const to = { x: 200, y: 100 };

test.each([
  ["a straight one", { path: "line", curvature: 0.4 }, false, 100],
  ["a curved one", { path: "curved", curvature: 0.4 }, false, 60],
  [
    "one of several, whatever its path",
    { path: "line", curvature: 0.4 },
    true,
    60,
  ],
  ["one the library does not know yet", {}, false, 100],
])("the middle of an edge: %s", (_, line, isOneOfMany, y) => {
  expect(middleOf(from, to, line, isOneOfMany)).toEqual({ x: 100, y });
});

test("the tip of a loop is up and to the right of its node", () => {
  const { x, y } = tipOf({ x: 50, y: 60 }, 40);
  expect(x - 50).toBeCloseTo(60 - y, 10);
  expect(Math.hypot(x - 50, y - 60)).toBeCloseTo(40, 10);
});

test("a loop reaches beyond its node, further with a wider line, and further than the loops before it", () => {
  const pixels = (size: number, width: number, index = 0) =>
    size * reachOf(size, width, index);
  // Room for the arrow head, five times as wide as the line and as long (measured: at 6 px and 40 it is not drawn)
  expect(pixels(10, 6) - 10).toBeGreaterThan(60);
  expect(pixels(10, 2)).toBeLessThan(50);
  expect(pixels(40, 2)).toBeGreaterThan(50);
  expect(pixels(10, 6, 1) - pixels(10, 6)).toBeGreaterThan(6);
});
