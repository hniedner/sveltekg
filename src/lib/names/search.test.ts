// A line of a node's own, as the nodes are drawn smaller further out: it is under a name there where it runs through it
// with the nodes of that size, and also where it does so only once they have theirs.
import { expect, test } from "vitest";
import { strikes } from "./search.ts";
import type { Spot } from "./spots.ts";

// Nodes are dots up to a zoom of 20 and have their size from there on
const PHASES = [
  { from: 20, to: Infinity, at: 1, by: 0 },
  { from: 0, to: 20, at: 0, by: 0 },
];

// Beside its node where that is a dot, and 30 pixels higher where it has its size
const SPOT: Spot = {
  ...{ side: "right up", lines: ["name"], w: 40, h: 16 },
  ...{ x0: 30, y0: 0, x1: 0, y1: 30 },
};

test.each([
  ["level, through the name beside a dot", 100, 0, 5, true],
  ["up, through the name at the full size only", 100, 100, 5, true],
  ["up, the same with the whole in view", 100, 100, 30, true],
  ["level, past the name at the full size", 100, 0, 30, false],
  ["down, past the name at any size", 100, -100, 5, false],
])("a line that leaves its node %s", (_, qx, qy, zoom, expected) => {
  const isUnder = strikes(SPOT, zoom, PHASES);
  expect(isUnder({ px: 0, py: 0, qx, qy })).toBe(expected);
});

test("a line that runs through its own name only while the nodes grow is under it", () => {
  const growing = [
    { from: 20, to: Infinity, at: 1, by: 0 },
    { from: 0, to: 20, at: 0, by: 0.05 },
  ];
  // Below the line where the node is a dot, above it at its full size: no place that the package makes crosses over
  const rising: Spot = { ...SPOT, y0: -15 };
  const isUnder = strikes(rising, 1, growing);
  expect(isUnder({ px: 0, py: 0, qx: 100, qy: 0 })).toBe(true);
});
