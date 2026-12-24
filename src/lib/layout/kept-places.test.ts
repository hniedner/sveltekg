// What stands where it stood as a graph changes, or an application's own layout answers: the edge cases of it.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import type { GraphData } from "../data.ts";
import type { LayoutName } from "./layout.ts";
import type { Places } from "./place.ts";
import { Positions } from "./positions.ts";

// The places after each of these, one after the other
function through(
  steps: readonly GraphData[],
  layout: LayoutName,
  options = {},
): Places[] {
  const positions = new Positions();
  return steps.map((data) => {
    positions.update(data, layout, options);
    positions.settle(true);
    return new Map(positions.follow());
  });
}

const meanOf = (places: Places) => {
  const all = [...places.values()];
  return [
    all.reduce((sum, { x }) => sum + x, 0) / all.length,
    all.reduce((sum, { y }) => sum + y, 0) / all.length,
  ];
};

test("a hierarchy that gets an edge between two of its nodes keeps its middle where it was", () => {
  const ids = "a b c d e f g";
  const edges = "b>a c>a d>b e>b f>c g>f";
  const [before, after] = through(
    [graph(ids, edges), graph(ids, `${edges} g>c`)],
    "hierarchy",
  );
  const [x, y] = meanOf(before);
  expect(meanOf(after)[0]).toBeCloseTo(x, 3);
  expect(meanOf(after)[1]).toBeCloseTo(y, 3);
});

test("where a neighbour's neighbour goes and no node gets new ones, the radial layout stays", () => {
  const ids = "m a b c d e f a1 a2 a3 b1 b2 c1 c2 c3 c4 d1 e1 e2";
  const edges =
    "a>m b>m c>m d>m e>m f>m a1>a a2>a a3>a b1>b b2>b c1>c c2>c c3>c c4>c d1>d e1>e e2>e";
  const [before, after] = through(
    [
      graph(ids, edges),
      graph(ids.replace(" b1", ""), edges.replace(" b1>b", "")),
    ],
    "radial",
    { center: ["m"] },
  );
  for (const id of ["m", "c1"]) {
    expect(after.get(id)!.x).toBeCloseTo(before.get(id)!.x, 3);
    expect(after.get(id)!.y).toBeCloseTo(before.get(id)!.y, 3);
  }
});

test("a neighbour that came and was listed first stays below those that stood above it", () => {
  const edges = "a>m b>m c>m d>m";
  const [, grown, again] = through(
    [
      graph("m a b c d", edges),
      graph("m x a b c d", `x>m ${edges}`),
      graph("m x a b c d y", `x>m ${edges} y>d`),
    ],
    "radial",
    { center: ["m"] },
  );
  for (const places of [grown, again])
    expect(places.get("x")!.y).toBeLessThan(places.get("d")!.y);
});

// The guide: a place is two numbers of at most a thousand million
test.each([
  [1e9, 0],
  [0, -1e9],
])(
  "an application's own layout may answer a place as far out as %d, %d",
  (x, y) => {
    const data = graph("a b", "a>b");
    const positions = new Positions();
    const places = () =>
      new Map([
        ["a", { x: 0, y: 0 }],
        ["b", { x, y }],
      ]);
    positions.update(data, places, {});
    positions.settle(true);
    expect(positions.issues).toEqual([]);
    expect(positions.of("b")).toEqual({ x, y });
  },
);
