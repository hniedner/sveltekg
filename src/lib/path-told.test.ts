// What the drawing library is told of each edge for the lines of the package's own, which its shaders draw: in browsers
// site/browser/layouts.spec.ts and moving-lines.spec.ts.
import { expect, test } from "vitest";
import type { DrawnEdge } from "./graph.ts";
import { RANKS } from "./path-ranks.ts";
import { ROUND } from "./path-round.ts";

const told = (of: Partial<DrawnEdge>) =>
  Object.fromEntries(
    Object.entries({ ...RANKS, ...ROUND }).map(([name, value]) => [
      name,
      value(of as DrawnEdge),
    ]),
  );

const ranks = { from: 0.25, to: 0.75, aside: 0.1, apart: 5 };
const RANKED = { rankFrom: 0.25, rankTo: 0.75, rankAside: 0.1 };

test.each<[string, Partial<DrawnEdge>, Record<string, number>]>([
  ["along x", { ranks: { ...ranks, along: "x" } }, { ...RANKED, rankAxis: 0 }],
  ["along y", { ranks: { ...ranks, along: "y" } }, { ...RANKED, rankAxis: 1 }],
  ["round", { round: 0.5 }, { round: 0.5 }],
])("what an edge %s is told of its line", (_, edge, values) => {
  expect(told(edge)).toMatchObject(values);
});

test("an edge without a line of a layout is told numbers all the same, which the shaders need", () => {
  for (const value of Object.values(told({})))
    expect(value).toEqual(expect.any(Number));
});
