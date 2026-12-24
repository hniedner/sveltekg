// What a hierarchy keeps: the order of what stood as the graph grows, a parent over the middle of its family, separate
// graphs in rows, long edges clear of the dots, and leaves of two parents together.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import type { GraphEdge } from "../types.ts";
import { drawHierarchy, type Direction } from "./hierarchy.ts";
import { wholeView } from "../../../test/whole-view.ts";
import { runThrough } from "../../../test/picture-checks.ts";
import type { Places } from "./place.ts";
import { Positions } from "./positions.ts";

const seen = {
  width: (text: string) => 7 * text.length,
  line: 16,
  view: { width: 1280, height: 720 },
};

const under = (parent: string, count: number): GraphEdge[] =>
  Array.from({ length: count }, (_, i) => ({
    source: `${parent}.${i}`,
    target: parent,
    type: "is_a",
  }));

const data = (edges: readonly GraphEdge[]): GraphData => ({
  nodes: [
    ...new Set(edges.flatMap(({ source, target }) => [source, target])),
  ].map((id) => ({ id, label: id })),
  edges,
});

// Under the root so many families, with so many children each
const families = (...sizes: number[]) => [
  ...under("r", sizes.length),
  ...sizes.flatMap((size, i) => under(`r.${i}`, size)),
];

const FAMILIES = ["r.0", "r.1", "r.2", "r.3"];

// Along the ranks of this direction
const along = (places: Places, direction: Direction) => (id: string) => {
  const { x, y } = places.get(id)!;
  return direction === "BT" || direction === "TB" ? x : -y;
};

const order = (places: Places, direction: Direction) => {
  const at = along(places, direction);
  return [...FAMILIES].sort((a, b) => at(a) - at(b));
};

test.each<Direction>(["TB", "LR"])(
  "%s: families of unequal size keep their order as the graph grows, however the data are then listed",
  (direction) => {
    const before = families(1, 3, 2, 4);
    const after = [
      ...[...before].reverse(),
      { source: "new", target: "r.0", type: "is_a" },
    ];
    const positions = new Positions();
    positions.seen = () => seen;
    const [was, is] = [before, after].map((edges) => {
      positions.update(data(edges), "hierarchy", { direction });
      positions.settle(true);
      return order(new Map(positions.follow()), direction);
    });
    expect(is).toEqual(was);
  },
);

test("a parent stands over the middle of its children, also where one of them takes far more room", () => {
  const at = along(
    drawHierarchy(data(families(3, 1, 1)), { direction: "BT" }, seen).places,
    "BT",
  );
  const children = under("r", 3).map(({ source }) => at(source));
  const [least, most] = [Math.min(...children), Math.max(...children)];
  // The mean of the three is another place
  const mean = (children[0] + children[1] + children[2]) / 3;
  const middle = (least + most) / 2;
  expect(Math.abs(at("r") - middle)).toBeLessThan(Math.abs(at("r") - mean));
});

// Graphs with no edge between them, each a node with five children
const APART = ["a", "b", "c", "d"].map((root) => under(root, 5));

test("in a view too narrow for two of them side by side, separate graphs stand one below the other", () => {
  const { places } = drawHierarchy(
    data(APART.flat()),
    { direction: "BT" },
    { ...seen, view: { width: 300, height: 1400 } },
  );
  const spans = APART.map((edges) => {
    const own = data(edges).nodes.map(({ id }) => places.get(id)!);
    const [xs, ys] = [own.map(({ x }) => x), own.map(({ y }) => y)];
    return {
      ...{ left: Math.min(...xs), right: Math.max(...xs) },
      ...{ low: Math.min(...ys), high: Math.max(...ys) },
    };
  });
  for (const { left, right } of spans) {
    expect(left).toBeLessThan(spans[0].right);
    expect(right).toBeGreaterThan(spans[0].left);
  }
  const down = [...spans].sort((a, b) => b.low - a.low);
  down.slice(1).forEach(({ high }, i) => {
    expect(high).toBeLessThan(down[i].low);
  });
});

// A chain, and from its far end edges that each pass over some ranks
const DEEP = [
  ...Array.from({ length: 180 }, (_, i) => [i + 1, i]),
  ...Array.from({ length: 12 }, (_, i) => [178 - 9 * i, 172 - 9 * i]),
].map(([source, target]) => ({ source: `n${source}`, target: `n${target}` }));

test("in a deep hierarchy of under 200 nodes, an edge over several ranks runs through no dot", () => {
  const it = wholeView(data(DEEP), {
    view: seen.view,
    layout: "hierarchy",
    options: { direction: "BT" },
  });
  expect(runThrough(it.lines(), it.dots())).toEqual([]);
});

// Two leaves under the same two nodes, with the edges of one leaf listed one way round or the other
const twoHolders = (second: string) =>
  data(
    `p>r q>r x>p x>q ${second} p1>p q1>q`.split(" ").map((words) => {
      const [source, target] = words.split(">");
      return { source, target };
    }),
  );

test("leaves under the same two nodes stand the same, whichever of them the data name first", () => {
  const draw = (second: string) => {
    const { places } = drawHierarchy(
      twoHolders(second),
      { direction: "RL" },
      seen,
    );
    return ["x", "y"].map((id) => places.get(id));
  };
  expect(draw("y>q y>p")).toEqual(draw("y>p y>q"));
});

test("a small hierarchy of long names shows every one of them in a low view", () => {
  const edges = [
    ...under("r", 8),
    ...under("r", 8)
      .slice(0, 3)
      .flatMap(({ source }) => under(source, 3)),
  ];
  const { nodes } = data(edges);
  const long = nodes.map(({ id }) => ({
    id,
    label: `a longer word ${id}`,
  }));
  const { names } = wholeView(
    { nodes: long, edges },
    {
      view: { width: 700, height: 400 },
      layout: "hierarchy",
      options: { direction: "BT" },
    },
  );
  expect(names()).toHaveLength(nodes.length);
});
