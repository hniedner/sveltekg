// Two nodes in the middle of many: what hangs on them stands on rings, and no line of the tree runs through another node.
import { expect, test } from "vitest";
import { runThrough } from "../../../test/picture-checks.ts";
import { distance } from "../../../test/graphs.ts";
import { arrange } from "./layout.ts";

const ids = (name: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${name}${i}`);

// Under one of the two: three large families, and many nodes of its own
const FAMILIES = [19, 23, 27];
const edges = [
  ...FAMILIES.flatMap((count, i) => [
    { source: `family${i}`, target: "one" },
    ...ids(`in${i}-`, count).map((source) => ({
      source,
      target: `family${i}`,
    })),
  ]),
  ...ids("own", 27).map((source) => ({ source, target: "one" })),
];
const nodes = ["one", "other", ...edges.map(({ source }) => source)].map(
  (id) => ({ id, label: id }),
);

test.each([
  ["the first", ["one", "other"]],
  ["the second", ["other", "one"]],
])(
  "with the families under %s of two nodes in the middle, no line runs through a node",
  (_, center) => {
    const { places, parents } = arrange({ nodes, edges }, "radial", { center });
    const dots = nodes.map(({ id }) => ({ id, r: 10, ...places.get(id)! }));
    const lines = [...parents!].map(([source, target]) => ({
      source,
      target,
      through: [places.get(source)!, places.get(target)!],
    }));
    expect(runThrough(lines, dots)).toEqual([]);
  },
);

// Over a hundred asked for in the middle are one ring, with no other round it
test("two nodes that join such a ring stand apart from all others", () => {
  const center = ids("n", 104);
  const grown = (count: number) => ({
    nodes: center.slice(0, count).map((id) => ({ id, label: id })),
    edges: [],
  });
  const before = arrange(grown(102), "radial", { center });
  const { places } = arrange(
    grown(104),
    "radial",
    { center },
    undefined,
    before,
  );
  const all = [...places.values()];
  const apart = all.flatMap((a, i) =>
    all.slice(i + 1).map((b) => distance(a, b)),
  );
  expect(all).toHaveLength(104);
  expect(Math.min(...apart)).toBeGreaterThan(20);
});
