// What the names of a drawing are read from: the graph as drawn, and what was chosen for it before.
import { expect, test } from "vitest";
import { Keys, toGraph } from "./graph.ts";
import type { Naming } from "./layout/naming.ts";
import { readGraph } from "./names/graph.ts";
import type { Graph, Name } from "./names/named.ts";
import { finished } from "./names/parts.ts";
import { isSame, widthsOf } from "./names/same.ts";
import { resolveStyles } from "./style.ts";
import { graph } from "../../test/graphs.ts";

function drawn(ids: string, edges = "") {
  const data = graph(ids, edges);
  const places = new Map(
    data.nodes.map(({ id }, i) => [id, { x: 100 * i, y: 40 * i }]),
  );
  return toGraph(data, resolveStyles(data, {}), places, new Keys(), {
    runOf: () => ({}),
    sight: { ground: "light", share: 1 },
  });
}

const naming = (order: string, parents: [string, string][] = []): Naming => ({
  order: order.split(" "),
  ranks: new Map(),
  parents: new Map(parents),
});

test("what is kept free for a loop reaches from the node's edge up and to the right as far as the loop", () => {
  const it = drawn("a b", "a>a");
  const key = it.findNode((_, { node }) => node.id === "a")!;
  const { size } = it.getNodeAttributes(key);
  const [{ loopRadius = 0 }] = it.mapEdges((_, edge) => edge);
  const { marks, ways } = readGraph(it, naming("a b"), new Map());
  expect(ways).toEqual([]);
  expect(marks).toHaveLength(1);
  const [{ x, y, ox, oy, r }] = marks;
  const { x: atX, y: atY } = it.getNodeAttributes(key);
  expect([x, y]).toEqual([atX, atY]);
  expect(ox).toBeGreaterThan(0);
  expect(oy).toBeCloseTo(ox);
  expect(Math.hypot(ox, oy) - r).toBeCloseTo(size);
  expect(Math.hypot(ox, oy) + r).toBeCloseTo((loopRadius / 2) * size);
});

test("of nodes that are drawn larger than most, the largest is named first", () => {
  const it = drawn("a b c d e");
  const sizes: Record<string, number> = { c: 20, e: 30 };
  it.forEachNode((key, { node }) => {
    if (node.id in sizes) it.setNodeAttribute(key, "size", sizes[node.id]);
  });
  const { names } = readGraph(it, naming("a b c d e"), new Map());
  expect(names.map(({ label }) => label)).toEqual(["e", "c", "a", "b", "d"]);
  expect(names.map(({ marked }) => marked)).toEqual([
    ...[true, true, false, false, false],
  ]);
});

test("a node that the layout names others under, but that is not drawn, is passed over", () => {
  const it = drawn("a b");
  const told = naming("gone a b", [["a", "gone"]]);
  const read = () => readGraph(it, told, new Map());
  expect(read).not.toThrow();
  const { names } = read();
  expect(names.map(({ label }) => label)).toEqual(["a", "b"]);
});

const TEXT = {
  width: (text: string) => 6 * text.length,
  height: 16,
  cut: (text: string) => text,
  most: 200,
};
const nameAt = (x: number, room: object = {}): Name =>
  ({
    ...{ label: "Name", x, y: 0, size: 10, heads: 0, rank: 0 },
    ...{ marked: false, leads: false, room },
  }) as Name;
const graphOf = (name: Name): Graph => ({
  names: [name],
  ways: [],
  marks: [],
});

function isSameAs(before: Name, now: Name): boolean {
  const old = graphOf(before);
  const by = { graph: old, rest: [], widths: finished(widthsOf(old, TEXT)) };
  return finished(isSame(graphOf(now), [], TEXT, by));
}

test.each([
  ["far from 0, another last digit", 3e6, 3e6 * (1 + 1e-12), true],
  ["near 0, twice as far", 2e-6, 4e-6, false],
])("%s of a place: the same graph, %s %s", (_, before, now, ...[same]) => {
  expect(isSameAs(nameAt(before), nameAt(now))).toBe(same);
});

test("a node of which less is told than before is another", () => {
  const room = { side: "right", lines: 1, width: 80 };
  expect(isSameAs(nameAt(1, { ...room, only: true }), nameAt(1, room))).toBe(
    false,
  );
});
