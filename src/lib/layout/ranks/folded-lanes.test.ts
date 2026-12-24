// The lines to second parents beside a hierarchy that is folded into one column, as the whole view draws them.
import { expect, test } from "vitest";
import { graph } from "../../../../test/graphs.ts";
import { scattered } from "../../../../test/made-up.ts";
import * as wrong from "../../../../test/picture-checks.ts";
import { wholeView } from "../../../../test/whole-view.ts";
import type { GraphData } from "../../data.ts";
import { drawHierarchy } from "../hierarchy.ts";

const LONG = "with a name that is long";

// `c` under so many parents, and four more below it
function underSeveral(parents: number, part = "") {
  const all = Array.from({ length: parents }, (_, i) => `${part}p${i}`);
  const chain = [0, 1, 2, 3, 4].map((i) => `${part}c${i}`);
  const top = `${part}top`;
  const { nodes, edges } = graph(
    [top, ...all, ...chain].join(" "),
    [
      ...all.flatMap((id) => [`${id}>${top}:is_a`, `${chain[0]}>${id}:is_a`]),
      ...chain.slice(1).map((id, i) => `${id}>${chain[i]}:is_a`),
    ].join(" "),
  );
  return {
    nodes: nodes.map(({ id }) => ({ id, label: `${id} ${LONG}` })),
    edges,
  };
}

test.each([3, 6, 12])(
  "%i parents of one node: their lines run side by side in the view, left of all dots",
  (parents) => {
    const drawn = wholeView(underSeveral(parents), {
      view: { width: 390, height: 480 },
      layout: "hierarchy",
      options: { hierarchyTypes: ["is_a"] },
    });
    // Those that go round have a way of four corners
    const round = drawn.lines().filter(({ through }) => through.length === 4);
    expect(round).toHaveLength(parents - 1);
    const lanes = round.map(({ through }) => through[1].x);
    expect(new Set(lanes).size).toBe(parents - 1);
    expect(Math.min(...lanes)).toBeGreaterThan(0);
    const dots = drawn.dots().map(({ x, r }) => x - r);
    expect(Math.max(...lanes)).toBeLessThan(Math.min(...dots));
  },
);

test("eleven lines side by side stand at least a pixel apart, the width of a line", () => {
  // High enough to be seen at full size
  const drawn = wholeView(underSeveral(12), {
    view: { width: 390, height: 800 },
    layout: "hierarchy",
    options: { hierarchyTypes: ["is_a"] },
  });
  const lanes = drawn
    .lines()
    .filter(({ through }) => through.length === 4)
    .map(({ through }) => through[1].x)
    .sort((a, b) => a - b);
  lanes.slice(1).forEach((x, i) => expect(x - lanes[i]).toBeGreaterThan(1));
});

// Names too long for two ranks beside each other in a narrow view
const namedBy = (ids: string, edges: string) => {
  const { nodes, ...data } = graph(ids, edges);
  return {
    ...data,
    nodes: nodes.map(({ id }) => ({ id, label: `${id} ${LONG}` })),
  };
};

const foldedOf = (ids: string, edges: string) =>
  wholeView(namedBy(ids, edges), {
    view: { width: 390, height: 480 },
    layout: "hierarchy",
    options: { hierarchyTypes: ["is_a"] },
  });

test("lines to second parents that have no row in common run at the same place", () => {
  const drawn = foldedOf(
    "top a b x c d y",
    "a>top:is_a b>top:is_a x>a:is_a x>b:is_a c>top:is_a d>top:is_a y>c:is_a y>d:is_a",
  );
  const round = drawn.lines().filter(({ through }) => through.length === 4);
  expect(round).toHaveLength(2);
  expect(round[1].through[1].x).toBeCloseTo(round[0].through[1].x, 6);
});

// From each row to the next below, in the order of the rows
const steps = (ids: string, edges: string) => {
  const ys = [...foldedOf(ids, edges).places.values()]
    .map(({ y }) => y)
    .sort((a, b) => b - a);
  return ys.slice(1).map((y, i) => ys[i] - y);
};

test.each([
  [
    "leaves of two relations that hang under different parents",
    "top a b a1",
    "a>top:is_a a1>a:is_a b>top:part",
  ],
  [
    "a leaf and, by another relation, a node with one below it",
    "top a b b1",
    "a>top:is_a b>top:part b1>b:part",
  ],
  [
    "a node with one below it and, over it, one of another relation whose child stands elsewhere",
    "top x y c d a b",
    "x>top:is_a y>x:is_a a>top:part b>top:uses c>y:uses c>a:uses d>y:uses d>b:uses",
  ],
])("no wider step stands between %s", (_, ids, edges) => {
  const all = steps(ids, edges);
  expect(Math.max(...all)).toBeCloseTo(Math.min(...all), 6);
});

test("the children of a node stand in the column in the order in which they stand in ranks", () => {
  // Three leaves, which are a group, and a node with a child of its own between them in the data
  const ids = "top x y z z1 w";
  const edges = "x>top:is_a y>top:is_a z>top:is_a z1>z:is_a w>top:is_a";
  const downIn = (view: { width: number; height: number }) => {
    const { places } = wholeView(namedBy(ids, edges), {
      view,
      layout: "hierarchy",
      options: { hierarchyTypes: ["is_a"] },
    });
    const at = (id: string) => places.get(id)!.y;
    return ["x", "y", "z", "w"].sort((a, b) => at(b) - at(a));
  };
  const ranks = wholeView(namedBy(ids, edges), {
    view: { width: 1280, height: 720 },
    layout: "hierarchy",
    options: { hierarchyTypes: ["is_a"], direction: "RL" },
  }).places;
  const sideBySide = ["x", "y", "z", "w"].sort(
    (a, b) => ranks.get(b)!.y - ranks.get(a)!.y,
  );
  expect(downIn({ width: 390, height: 480 })).toEqual(sideBySide);
});

test("a column that is drawn somewhat smaller for its long names still gives them their room, uncut", () => {
  const ids = Array.from({ length: 11 }, (_, i) => `n${i}`);
  const { nodes, edges } = graph(
    ids.join(" "),
    ids
      .slice(1)
      .map((id, i) => `${id}>${ids[i]}`)
      .join(" "),
  );
  // 239 pixels, in a view of 350
  const name = "w".repeat(31);
  const { names } = drawHierarchy(
    { edges, nodes: nodes.map(({ id }) => ({ id, label: name })) },
    {},
    {
      width: (text) => 7.7 * text.length,
      line: 16.8,
      view: { width: 350, height: 771 },
    },
  );
  for (const room of names.values()) expect(room.width).toBe(7.7 * 31);
});

// Two graphs beside one another, each with a node under so many parents
function twice(parents: number) {
  const [one, other] = [underSeveral(parents), underSeveral(parents, "q")];
  return {
    nodes: [...one.nodes, ...other.nodes],
    edges: [...one.edges, ...other.edges],
  };
}

const shown = (data: GraphData, width: number, height: number) =>
  wholeView(data, {
    view: { width, height },
    layout: "hierarchy",
    options: { hierarchyTypes: ["is_a"] },
  });

test.each([
  ["nineteen in one graph", 19, underSeveral(20), 390, 800],
  ["eleven in a low view", 11, underSeveral(12), 390, 480],
  ["two in each of two graphs", 2, twice(3), 390, 480],
])(
  "lines side by side stand at least a pixel apart: %s",
  (_, count, data, width, height) => {
    const lanes = shown(data, width, height)
      .lines()
      .filter(({ through }) => through.length === 4)
      .map(({ through }) => through[1].x.toFixed(2));
    const each = [...new Set(lanes)].map(Number).sort((a, b) => a - b);
    expect(each.length).toBe(count);
    each.slice(1).forEach((x, i) => expect(x - each[i]).toBeGreaterThan(1));
  },
);

test("the lines of two graphs beside one another are all in the view", () => {
  const points = shown(twice(6), 390, 800)
    .lines()
    .flatMap(({ through }) => through);
  for (const { x } of points) expect(x).toBeGreaterThanOrEqual(0);
});

test.each([1, 4, 5])(
  "in a view of 200 pixels no line runs through a dot, with links here and there (%i)",
  (seed) => {
    const drawn = shown(scattered(seed), 200, 480);
    expect(wrong.runThrough(drawn.lines(), drawn.dots())).toEqual([]);
  },
);
