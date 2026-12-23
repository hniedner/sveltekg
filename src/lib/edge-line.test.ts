// Against the drawing library's own lines: site/browser/labels.spec.ts
import { expect, test } from "vitest";
import { middleOf, reachOf, tipOf } from "./edge-line.ts";

const from = { x: 0, y: 100 };
const to = { x: 200, y: 100 };

test.each([
  ["a straight one", { path: "line", curvature: 0.4 }, 100],
  ["a curved one", { path: "curved", curvature: 0.4 }, 60],
  ["one that says nothing of its line", {}, 100],
] as const)("the middle of an edge: %s", (_, line, y) => {
  expect(middleOf(from, to, line)).toEqual({ x: 100, y });
});

// As a layout draws them
test.each([
  [
    "along the ranks, over to the other side in its second half",
    {
      path: "ranks",
      ranks: { along: "x", from: 0.5, to: 1, aside: 0, apart: 0 },
    },
    { x: 200, y: 100 },
    { x: 100, y: 0 },
  ],
  [
    "round what stands between, to the left by half its height",
    { path: "round", round: 0.5 },
    { x: 0, y: 100 },
    { x: -50, y: 50 },
  ],
] as const)(
  "the middle of an edge is on the layout's line: %s",
  (_, line, end, middle) => {
    const at = middleOf({ x: 0, y: 0 }, end, line);
    expect(at.x).toBeCloseTo(middle.x, 10);
    expect(at.y).toBeCloseTo(middle.y, 10);
  },
);

// Left of its way there, whichever way that is: the two edges between two nodes are bent apart
test.each([
  ["down", { x: 50, y: 0 }, { x: 50, y: 200 }, { x: 90, y: 100 }],
  ["up", { x: 50, y: 200 }, { x: 50, y: 0 }, { x: 10, y: 100 }],
  ["right", { x: 50, y: 10 }, { x: 250, y: 10 }, { x: 150, y: -30 }],
  ["left", { x: 250, y: 10 }, { x: 50, y: 10 }, { x: 150, y: 50 }],
])("the middle of a curved edge that goes %s", (_, start, end, middle) => {
  const line = { path: "curved", curvature: 0.4 } as const;
  expect(middleOf(start, end, line)).toEqual(middle);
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

test("between two loops of a node there is no less room with wide lines than with thin ones", () => {
  const room = (width: number) =>
    10 * (reachOf(10, width, 1) - reachOf(10, width, 0)) - width;
  expect(room(1)).toBeGreaterThan(0);
  expect(room(6)).toBeGreaterThanOrEqual(room(1));
});
