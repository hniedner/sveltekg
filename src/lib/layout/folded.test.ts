// Ranks in a view too narrow for the names of two of them beside each other: the same picture, folded into one column.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import type { GraphData } from "../data.ts";
import { drawHierarchy, type DrawnHierarchy } from "./hierarchy.ts";
import { cornersOf } from "./line.ts";
import { Positions } from "./positions.ts";
import { UNSEEN } from "./seen.ts";

const WIDE = { width: 1280, height: 720 };
const NARROW = { width: 390, height: 480 };
const LONG = "with a name that is long";

const drawIn = (data: GraphData, view: typeof WIDE) =>
  drawHierarchy(
    data,
    { hierarchyTypes: ["is_a"], direction: view === WIDE ? "RL" : undefined },
    { width: (text) => 6.4 * text.length, line: 16, view },
  );
const named = (data: GraphData, name = LONG): GraphData => ({
  ...data,
  nodes: data.nodes.map(({ id }) => ({ id, label: `${id} ${name}` })),
});

// Two families, leaves by two relations, and `both` under a parent of each family
const DATA = named(
  graph(
    "top a b both a1 a2 b1 b2 r1 r2",
    "a>top:is_a b>top:is_a both>a:is_a both>b:is_a a1>a:is_a a2>a:is_a b1>b:is_a b2>b:is_a a2>r1:part a>r1:part a>r2:part",
  ),
);

// From the top down, as `place.y` grows upwards
const inOrder = ({ places }: DrawnHierarchy, ids: readonly string[]) =>
  [...ids].sort((one, other) => places.get(other)!.y - places.get(one)!.y);
const childrenOf = (drawn: DrawnHierarchy, data: GraphData, parent: string) =>
  inOrder(
    drawn,
    data.nodes
      .map(({ id }) => id)
      .filter((id) => drawn.parents.get(id) === parent),
  );

test("the nodes stand under the same parents as in a wide view, in the same order", () => {
  const [wide, narrow] = [drawIn(DATA, WIDE), drawIn(DATA, NARROW)];
  expect(narrow.parents).toEqual(wide.parents);
  for (const { id } of DATA.nodes)
    expect(childrenOf(narrow, DATA, id)).toEqual(childrenOf(wide, DATA, id));
});

test("each node has a row of its own, below its parent and further in", () => {
  const { places, parents, names } = drawIn(DATA, NARROW);
  const rows = [...places.values()].map(({ y }) => y).sort((a, b) => a - b);
  rows.slice(1).forEach((y, i) => expect(y - rows[i]).toBeGreaterThan(19));
  for (const [child, parent] of parents) {
    const [low, high] = [places.get(child)!, places.get(parent)!];
    expect(low.y).toBeLessThan(high.y);
    expect(low.x).toBeGreaterThan(high.x);
  }
  for (const room of names.values())
    expect(room).toMatchObject({ side: "right", lines: 1, only: true });
});

test("between leaves of two relations the gap is that of the wide view", () => {
  const data = named(
    graph("top a b c d", "a>top:is_a b>top:is_a c>top:part d>top:part"),
  );
  const gaps = [WIDE, NARROW].map((view) => {
    const drawn = drawIn(data, view);
    const ids = childrenOf(drawn, data, "top");
    const ys = ids.map((id) => drawn.places.get(id)!.y);
    return ys.slice(1).map((y, i) => Math.round(ys[i] - y));
  });
  expect(gaps[1]).toEqual(gaps[0]);
  expect(new Set(gaps[1]).size).toBe(2);
});

test("the line to a second parent runs round all nodes between, at the left", () => {
  const { places, parents, lines } = drawIn(DATA, NARROW);
  const second = DATA.edges.findIndex(
    ({ source, target }) => source === "both" && target !== parents.get("both"),
  );
  const line = lines[second];
  if (!("round" in line)) throw new Error("does not go round");
  const { source, target } = DATA.edges[second];
  const [, corner] = cornersOf(
    line.round,
    places.get(source)!,
    places.get(target)!,
  );
  for (const { x } of places.values()) expect(corner.x).toBeLessThan(x - 10);
});

test("narrow is said by the names: with short ones the same view has ranks", () => {
  const isFolded = (data: GraphData) =>
    [...drawIn(data, NARROW).names.values()].some(({ only }) => only);
  expect(isFolded(DATA)).toBe(true);
  expect(isFolded(named(DATA, ""))).toBe(false);
});

test("a graph that grows or shrinks from ranks to one column or back is shown whole, one that stays in its form is not", () => {
  const small = graph("a b c b1 c1", "b>a c>a b1>b c1>c");
  const more = graph("a b c b1 c1 d", "b>a c>a b1>b c1>c d>c1");
  // Two names in ranks beside each other that together are wider than the view
  const longOf = (id: string) => ({ id, label: `${id} `.repeat(40) });
  const long: GraphData = {
    nodes: [...more.nodes, longOf("e"), longOf("f")],
    edges: [
      ...more.edges,
      { source: "e", target: "d" },
      { source: "f", target: "e" },
    ],
  };
  const positions = new Positions();
  positions.seen = () => ({ ...UNSEEN, view: NARROW });
  const next = (data: GraphData) => {
    const { fit } = positions.update(data, "hierarchy", { direction: "BT" });
    // Side by side in their rank, or one of them in a later row
    const [b, c] = ["b", "c"].map((id) => positions.drawn!.places.get(id)!.y);
    return { fit, isColumn: b !== c };
  };
  expect(next(small)).toEqual({ fit: true, isColumn: false });
  expect(next(more)).toEqual({ fit: false, isColumn: false });
  expect(next(long)).toEqual({ fit: true, isColumn: true });
  const longer = { ...long, nodes: [...long.nodes, { id: "g", label: "g" }] };
  expect(next(longer)).toEqual({ fit: false, isColumn: true });
  expect(next(more)).toEqual({ fit: true, isColumn: false });
});
