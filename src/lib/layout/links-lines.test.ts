// The pairs of nodes that edges join, and the points of a line that goes round.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { pointOn } from "./line.ts";
import { edgesOf } from "./links.ts";

test("each two nodes that edges join are one pair, and an edge from a node to itself is none", () => {
  const ids = ["a", "b", "c", "d", "e"];
  const both = ids.flatMap((from) => ids.map((to) => `${from}>${to}`));
  const pairs = edgesOf(graph(ids.join(" "), both.join(" "))).map((pair) =>
    [...pair].sort().join(),
  );
  const wanted = ids.flatMap((_, i) =>
    ids.slice(i + 1).map((__, j) => [i, i + 1 + j].join()),
  );
  expect(pairs.sort()).toEqual(wanted);
});

test("equal shares of the way round are equal steps along it", () => {
  const [from, to] = [
    { x: 40, y: 0 },
    { x: 100, y: 300 },
  ];
  const points = Array.from({ length: 201 }, (_, i) =>
    pointOn({ round: 0.5 }, from, to, i / 200),
  );
  const steps = points
    .slice(1)
    .map(({ x, y }, i) => Math.hypot(x - points[i].x, y - points[i].y));
  const usual = steps.reduce((sum, step) => sum + step, 0) / steps.length;
  // Shorter only where a step cuts a corner
  expect(Math.max(...steps)).toBeLessThan(1.01 * usual);
  expect(steps.filter((step) => step < 0.99 * usual).length).toBeLessThan(3);
  expect(points[0]).toEqual(from);
  expect(points.at(-1)!.x).toBeCloseTo(to.x);
  expect(points.at(-1)!.y).toBeCloseTo(to.y);
});
