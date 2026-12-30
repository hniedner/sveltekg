// The form of a wide hierarchy: it is not one long row, and ranks that lie side by side give the names their room. The
// numbers are the layout's own units, of which a line of a name is 16 high.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { layOut } from "./layout.ts";
import { boxOf } from "./place.ts";
import { graph, spot, terminology } from "../../../test/graphs.ts";

const COLUMN = 130;
const RANK = 140;

const leaves = (count: number) =>
  Array.from({ length: count }, (_, i) => `leaf${i}`);
const under = (parent: string, ids: readonly string[]) =>
  ids.map((id) => `${id}>${parent}`).join(" ");

test("two edges of a leaf to its one parent are no second parent", () => {
  const ids = leaves(9);
  const edges = under("top", ids);
  const nodes = `top ${ids.join(" ")}`;
  expect([
    ...layOut(graph(nodes, `${edges} ${edges}`), "hierarchy", {}),
  ]).toEqual([...layOut(graph(nodes, edges), "hierarchy", {})]);
});

// Two ranks under the top, with names of so many letters
function lying(direction: "LR" | "RL", letters: number) {
  const data = graph("top a b a1 a2 b1 b2", "a>top b>top a1>a a2>a b1>b b2>b");
  const label = "x".repeat(letters);
  const nodes = data.nodes.map(({ id }) => ({ id, label }));
  return spot(layOut({ ...data, nodes }, "hierarchy", { direction }));
}

test.each([
  ["LR", 1],
  ["RL", -1],
] as const)(
  "direction %s: siblings stand one below the other, a label's height apart, and the ranks further apart for longer names",
  (direction, sign) => {
    const at = lying(direction, 20);
    const ids = ["a1", "a2", "b1", "b2"];
    expect(new Set(ids.map((id) => at(id).x.toFixed(6))).size).toBe(1);
    const ys = ids.map((id) => at(id).y).sort((a, b) => a - b);
    for (const [i, y] of ys.slice(1).entries()) {
      expect(y - ys[i]).toBeGreaterThanOrEqual(16);
      expect(y - ys[i]).toBeLessThan(32);
    }
    const between = (of: typeof at) => sign * (of("top").x - of("a").x);
    expect(between(at)).toBeGreaterThan(0);
    expect(between(lying(direction, 40))).toBeGreaterThan(between(at) + 40);
  },
);

// What the data say of each node, without a layout
function read({ nodes, edges }: GraphData) {
  const up = new Map(nodes.map(({ id }) => [id, new Set<string>()]));
  const parents = new Set<string>();
  for (const { source, target } of edges) {
    up.get(source)!.add(target);
    parents.add(target);
  }
  // Parents come first in these data
  const depth = new Map<string, number>();
  for (const [id, over] of up)
    depth.set(id, Math.max(-1, ...[...over].map((it) => depth.get(it)!)) + 1);
  return { depth, parents };
}

test.each(
  [500, 2000].flatMap((size) => [
    ["BT", size, 1] as const,
    ["TB", size, -1] as const,
  ]),
)(
  "direction %s: in a terminology of %i nodes every edge leads the same way between ranks, and no two nodes share a place",
  (direction, size, sign) => {
    const data = terminology(size);
    const places = layOut(data, "hierarchy", { direction });
    const at = spot(places);
    // Bottom to top the target is beyond the source; top to bottom the source is
    const wrong = data.edges.filter(
      ({ source, target }) => !(sign * (at(target).y - at(source).y) > 0),
    );
    const taken = new Set(
      [...places.values()].map((place) =>
        [place.x, place.y].map((value) => value.toFixed(3)).join(" "),
      ),
    );
    expect(wrong).toEqual([]);
    expect(taken.size).toBe(size);
    expect([...layOut(data, "hierarchy", { direction })]).toEqual([...places]);
  },
);

test.each([500, 2000, 5000])(
  "a terminology of %i nodes is at least three times less wide for its height than with one row to a rank",
  (size) => {
    const data = terminology(size);
    const { depth, parents } = read(data);
    // With one row each node without a child has a column of its own
    const width = COLUMN * (size - parents.size - 1);
    const height = RANK * Math.max(...depth.values());
    const { x, y } = boxOf(layOut(data, "hierarchy", {}));
    expect(width / height / ((x[1] - x[0]) / (y[1] - y[0]))).toBeGreaterThan(3);
  },
);

test("an empty text among the types that rank stands for the edges without a type: they rank as those of a type do", () => {
  const drawn = (rank: string, type?: string) => {
    const data: GraphData = {
      nodes: ["a", "b", "c", "d"].map((id) => ({ id, label: id })),
      edges: [
        { source: "a", target: "b", type },
        { source: "c", target: "b", type },
        { source: "d", target: "b", type: "near" },
      ],
    };
    return [...layOut(data, "hierarchy", { hierarchyTypes: [rank] })];
  };
  expect(drawn("")).toEqual(drawn("is_a", "is_a"));
});
