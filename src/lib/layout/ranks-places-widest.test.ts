// Of names too long for their room, side by side: they are given as much as a name may have where that costs nothing.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { nameBoxes, ranked } from "../../../test/ranks-places.ts";

// Too long for two lines of the widest room
const LONG = Array.from({ length: 30 }, () => "mmmm").join(" ");
const VIEWS = [
  { width: 390, height: 480 },
  { width: 820, height: 560 },
];

test.each([
  ["a single node", graph("a")],
  ["a node and its child", graph("r a", "a>r:is_a")],
  ["a chain of three", graph("r a b", "a>r:is_a b>a:is_a")],
  ["a node and three leaves", graph("r a b c", "a>r:is_a b>r:is_a c>r:is_a")],
])("%s with long names at the ends have them at their widest", (_, shape) => {
  const data = {
    nodes: shape.nodes.map(({ id }) => ({ id, label: LONG })),
    edges: shape.edges,
  };
  for (const view of VIEWS) {
    const { names } = ranked(data, { direction: "RL" }, view);
    const ends = [...names.values()].filter(({ side }) => side !== "above");
    expect(ends.map(({ width }) => width)).toEqual(ends.map(() => 320));
  }
});

const words = (count: number) =>
  Array.from({ length: count }, () => "mmmm").join(" ");

// The names of `r`, `a` and `b`, as many words each
function named(edges: string, counts: readonly number[]) {
  const ids = "r a b".slice(0, 2 * counts.length - 1);
  const { nodes, ...rest } = graph(ids, edges);
  return {
    ...rest,
    nodes: nodes.map(({ id }, i) => ({ id, label: words(counts[i]) })),
  };
}

test("a short name over a node in the middle takes no width from the long ones at the ends", () => {
  const data = named("a>r:is_a b>a:uses", [24, 2, 20]);
  const view = { width: 820, height: 560 };
  const { names } = ranked(data, { direction: "RL" }, view);
  expect([names.get("r")!.width, names.get("b")!.width]).toEqual([320, 320]);
  expect(names.get("a")).toMatchObject({ side: "above", lines: 1 });
});

test("in a narrow view two leaves with long names have them at their widest", () => {
  const data = named("a>r:is_a b>r:is_a", [2, 20, 20]);
  const { names } = ranked(data, { direction: "RL" }, VIEWS[0]);
  expect([names.get("a")!.width, names.get("b")!.width]).toEqual([320, 320]);
});

test("in a narrow view a node and its child are not wider than the view for the sake of a long name", () => {
  const data = named("a>r:is_a", [2, 20]);
  const drawn = ranked(data, { direction: "RL" }, VIEWS[0]);
  const ends = nameBoxes(data, drawn).flatMap(({ x }) => x);
  expect(Math.max(...ends) - Math.min(...ends)).toBeLessThan(VIEWS[0].width);
});
