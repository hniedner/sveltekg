// What the names are told of a drawn graph: its arrows, a node that much of it is joined to, and who makes way.
import { expect, test } from "vitest";
import { Keys, toGraph, type DrawnEdge } from "../graph.ts";
import type { Naming } from "../layout/naming.ts";
import { resolveStyles } from "../style.ts";
import { readGraph } from "./graph.ts";
import { givesWay } from "./named.ts";
import { graph } from "../../../test/graphs.ts";

// The nodes in a row, 100 apart; `widths`: of the edges, in their order
function read(
  ids: string,
  edges: string,
  widths: number[] = [],
  ranks: Naming["ranks"] = new Map(),
  {
    parents = new Map<string, string>(),
    sizes = [] as number[],
    struckAt = undefined as DrawnEdge["struckAt"],
  } = {},
) {
  const data = graph(ids, edges);
  const places = new Map(
    data.nodes.map(({ id }, i) => [id, { x: 100 * i, y: 40 * i }]),
  );
  const drawn = toGraph(data, resolveStyles(data, {}), places, new Keys(), {
    runOf: () => ({}),
    sight: { ground: "light", share: 1 },
  });
  drawn.edges().forEach((key, i) => {
    drawn.setEdgeAttribute(key, "full", widths[i] ?? 1);
    if (struckAt !== undefined)
      drawn.mergeEdgeAttributes(key, { mark: "struck", struckAt });
  });
  drawn.nodes().forEach((key, i) => {
    if (sizes[i]) drawn.setNodeAttribute(key, "size", sizes[i]);
  });
  const naming: Naming = { order: ids.split(" "), ranks, parents };
  const { names, marks } = readGraph(drawn, naming, new Map());
  const byLabel = new Map(names.map((name) => [name.label, name]));
  return { name: (id: string) => byLabel.get(id)!, marks };
}

test("what is kept free for the head of an arrow lies before its node, towards where the arrow comes from", () => {
  const { name, marks } = read("a b", "a>b");
  const [{ x, y, ox, oy, r }] = marks;
  expect([x, y]).toEqual([name("b").x, name("b").y]);
  const [dx, dy] = [name("a").x - x, name("a").y - y];
  // On the line to the other node, clear of its own
  expect(ox * dy - oy * dx).toBeCloseTo(0);
  expect(ox * dx + oy * dy).toBeGreaterThan(0);
  expect(Math.hypot(ox, oy) - r).toBeGreaterThanOrEqual(name("b").size - 0.001);
});

test.each([
  ["target", -1],
  ["source", 1],
] as const)(
  "of a line that is struck near its %s the place of the strokes is kept free too",
  (struckAt, way) => {
    expect(read("a b", "a>b").marks).toHaveLength(1);
    const { name, marks } = read("a b", "a>b", [], undefined, { struckAt });
    expect(marks).toHaveLength(2);
    const [head, { x, y, ox, oy, r }] = marks;
    const at = name(struckAt === "target" ? "b" : "a");
    expect([x, y]).toEqual([at.x, at.y]);
    // From the node towards the other one, beyond the head of the arrow
    const far = (way * (ox * 100 + oy * 40)) / Math.hypot(100, 40);
    const before = struckAt === "target" ? 2 * head.r : 0;
    expect(far - r).toBeCloseTo(at.size + before);
  },
);

test("of a line that is struck half way the place there is kept free", () => {
  const { name, marks } = read("a b", "a>b", [], undefined, { struckAt: 0.5 });
  const [, { x, y, ox, oy }] = marks;
  const [a, b] = [name("a"), name("b")];
  expect([x + ox, y + oy]).toEqual([(a.x + b.x) / 2, (a.y + b.y) / 2]);
});

test("a wider line has a larger head, and its node is as far from it as that is long", () => {
  const thin = read("a b", "a>b", [1]);
  const wide = read("a b", "a>b", [4]);
  expect(wide.marks[0].r).toBeCloseTo(4 * thin.marks[0].r);
  expect(wide.name("b").heads).toBeCloseTo(4 * thin.name("b").heads);
  expect(thin.name("b").heads).toBeGreaterThanOrEqual(2 * thin.marks[0].r);
  expect(thin.name("a").heads).toBe(0);
});

test.each([
  ["first", [4, 1]],
  ["last", [1, 4]],
])(
  "of the arrows that end at a node the widest, here the %s, tells how far the heads reach",
  (_, widths) => {
    const { name } = read("a b c", "a>c b>c", widths);
    expect(name("c").heads).toBeCloseTo(
      read("a b", "a>b", [4]).name("b").heads,
    );
  },
);

test.each([
  ["half of the others", false, "a>b a>c"],
  ["more than half of the others", true, "a>b a>c a>d"],
])("a node joined to %s is one to name: %s", (_, isMarked, edges) => {
  // Five nodes, so that two are half of the others
  const { name } = read("a b c d e", edges);
  expect(name("a").marked).toBe(isMarked);
  expect(name("b").marked).toBe(false);
});

test("a node that the layout ranks lower makes way for one ranked higher, and not the other way", () => {
  const ranks = new Map([
    ["a", 1],
    ["b", 2],
  ]);
  const { name } = read("a b", "", [], ranks);
  expect(givesWay(name("b"), name("a"), 1)).toBe(true);
  expect(givesWay(name("a"), name("b"), 1)).toBe(false);
});

test.each([
  ["a quarter larger than the usual one", 10, true],
  ["not quite a quarter larger", 9.9, false],
])("a node %s is one to name: %s", (_, size, isMarked) => {
  const { name } = read("a b c", "", [], new Map(), { sizes: [8, 8, size] });
  expect(name("c").marked).toBe(isMarked);
});

test.each([
  ["none", 0, { leads: false, family: false }],
  ["one", 1, { leads: true, family: false }],
  ["two", 2, { leads: true, family: false }],
  ["three", 3, { leads: true, family: true }],
])(
  "a node with %s under it leads others, or heads a family",
  (_, count, as) => {
    const under = ["b", "c", "d"].slice(0, count);
    const parents = new Map(under.map((id) => [id, "a"]));
    const { name } = read("a b c d", "", [], new Map(), { parents });
    expect(name("a")).toMatchObject(as);
  },
);
