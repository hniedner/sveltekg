// One graph that hangs together in ranks: under whom a node stands, how its lines run, and the room that it keeps.
import { expect, test } from "vitest";
import { graph } from "../../../../test/graphs.ts";
import { SHAPES } from "../../../../test/made-up.ts";
import type { GraphData } from "../../data.ts";
import { drawHierarchy, type Direction } from "../hierarchy.ts";

const drawIn = (data: GraphData, direction: Direction = "BT") =>
  drawHierarchy(
    data,
    { hierarchyTypes: ["is_a"], direction },
    {
      width: (text) => 6.6 * text.length,
      line: 16,
      view: { width: 1280, height: 720 },
    },
  );

test.each([15, 30, 50, 90])(
  "of %i nodes, one with several parents stands under the nearest of those in the nearest rank",
  (size) => {
    const data = SHAPES.twoParents(size);
    const { places, parents } = drawIn(data);
    for (const { id } of data.nodes) {
      const over = data.edges
        .filter(({ source }) => source === id)
        .map(({ target }) => places.get(target)!);
      if (over.length === 0) continue;
      const at = places.get(id)!;
      // The first rank is at the top, where y is largest
      const lowest = Math.min(...over.map(({ y }) => y));
      const away = over
        .filter(({ y }) => y === lowest)
        .map(({ x }) => Math.abs(x - at.x));
      const parent = places.get(parents.get(id)!)!;
      expect([parent.y, Math.abs(parent.x - at.x)]).toEqual([
        lowest,
        Math.min(...away),
      ]);
    }
  },
);

test("a node stands under the parent that it ranks under, also where another node that it is linked to is nearer", () => {
  const data = graph(
    "top p q a b c",
    "p>top:is_a q>top:is_a a>p:is_a b>p:is_a c>p:is_a c>q:uses",
  );
  const { places, parents } = drawIn(data);
  const aside = (id: string) => places.get(id)!.x;
  expect(Math.abs(aside("c") - aside("q"))).toBeLessThan(
    Math.abs(aside("c") - aside("p")),
  );
  expect(parents.get("c")).toBe("p");
});

test("a hierarchy that is too high for the view has its branches farther apart, to fill its width", () => {
  const between = (long: number) => {
    const chain = (of: string) =>
      Array.from({ length: long }, (_, i) => `${of}${i}`);
    const [a, b] = [chain("a"), chain("b")];
    const edges = [a, b].flatMap((ids) =>
      ids.map((id, i) => `${id}>${i > 0 ? ids[i - 1] : "p"}:is_a`),
    );
    const { places } = drawIn(
      graph(["p", ...a, ...b].join(" "), edges.join(" ")),
    );
    return Math.abs(places.get("a0")!.x - places.get("b0")!.x);
  };
  expect(between(30)).toBeGreaterThan(2 * between(3));
});

test("a graph that is a little too high for the view is drawn about that much longer, no more", () => {
  const leaves = Array.from({ length: 40 }, (_, i) => `l${i}`);
  const { nodes, edges } = graph(
    ["r", ...leaves].join(" "),
    leaves.map((id) => `${id}>r:is_a`).join(" "),
  );
  const data = {
    edges,
    nodes: nodes.map((node) =>
      node.id === "r" ? { ...node, label: "w ".repeat(45) } : node,
    ),
  };
  // Side by side: from the root to the farthest leaf, and how high the leaves stand
  const sizeIn = (height: number) => {
    const { places } = drawHierarchy(
      data,
      { hierarchyTypes: ["is_a"], direction: "RL" },
      {
        width: (text) => 6.6 * text.length,
        line: 16,
        view: { width: 1280, height },
      },
    );
    const span = (of: number[]) => Math.max(...of) - Math.min(...of);
    const all = [...places.values()];
    return [span(all.map(({ x }) => x)), span(all.map(({ y }) => y))];
  };
  const [[long], [longer, high]] = [sizeIn(800), sizeIn(720)];
  // What the view keeps free above and below
  expect(longer).toBeLessThan((long * high) / (720 - 60));
});

test("where lines run through a rank that has room, the room goes to its nodes and not between the lines", () => {
  // Two chains, the second with two leaves of one node, joined by links that run through several ranks
  const { nodes, edges } = graph(
    "n0 n1 n2 n3 n4 n5 n6 n7 n8 n9 n10 n11",
    "n1>n0:is_a n2>n1:is_a n3>n2:is_a n5>n4:is_a n6>n5:is_a n7>n5:is_a n8>n7:is_a n9>n8:is_a n10>n9:is_a n11>n10:is_a n0>n3:uses n10>n2:uses n9>n2:uses n0>n2:uses n0>n1:uses",
  );
  const data = {
    edges,
    nodes: nodes.map((node, i) => ({ ...node, label: `name ${i}` })),
  };
  const { places } = drawHierarchy(
    data,
    { hierarchyTypes: ["is_a"], direction: "BT" },
    {
      width: (text) => 6.6 * text.length,
      line: 16,
      view: { width: 289, height: 392 },
    },
  );
  const all = [...places.values()].map(({ x }) => x);
  const apart = Math.abs(places.get("n7")!.x - places.get("n6")!.x);
  expect(apart).toBeGreaterThan(
    (2 / 3) * (Math.max(...all) - Math.min(...all)),
  );
});

test("in a view so low that all is seen small, a rank with room spreads over the width of the picture", () => {
  const { nodes, edges } = graph(
    "n0 n1 n2 n3 n4 n5 n6 n7 n8 n9 n10",
    "n1>n0:is_a n2>n0:is_a n3>n0:is_a n4>n0:is_a n5>n0:is_a n6>n1:is_a n7>n1:is_a n8>n1:is_a n9>n1:is_a n10>n1:is_a n9>n2:is_a",
  );
  const data = {
    edges,
    nodes: nodes.map((node, i) => ({ ...node, label: String(i) })),
  };
  const { places } = drawHierarchy(
    data,
    { hierarchyTypes: ["is_a"], direction: "BT" },
    {
      width: (text) => 6.6 * text.length,
      line: 16,
      view: { width: 818, height: 203 },
    },
  );
  const spanOf = (ids: string[]) => {
    const all = ids.map((id) => places.get(id)!.x);
    return Math.max(...all) - Math.min(...all);
  };
  const row = ["n1", "n2", "n3", "n4", "n5"];
  expect(spanOf(row)).toBeGreaterThan(
    0.95 * spanOf(data.nodes.map(({ id }) => id)),
  );
});

test("an edge between two of one rank is bent, so that it is told from the ranks", () => {
  const data = graph("p a b", "a>p:is_a b>p:is_a a>b:uses");
  const line = drawIn(data).lines[2];
  expect("bend" in line && line.bend !== 0).toBe(true);
});

test.each([
  ["BT", "y"],
  ["TB", "y"],
  ["LR", "x"],
  ["RL", "x"],
] as const)(
  "direction %s: edges run straight along %s, the axis of the ranks, before and after they go over",
  (direction, axis) => {
    const data = graph("p a b c", "a>p:is_a b>p:is_a c>a:is_a c>b:is_a");
    const axes = drawIn(data, direction).lines.map((line) =>
      "along" in line ? line.along : undefined,
    );
    expect(axes).toEqual([axis, axis, axis, axis]);
  },
);

test("graphs that stand one below the other have room between them for a name over each node", () => {
  const { places } = drawIn(graph("a b c d", "b>a:is_a d>c:is_a"), "LR");
  const [a, c] = ["a", "c"].map((id) => places.get(id)!.y);
  // Over each of the two: half a dot, a line of text and the space around it
  expect(Math.abs(a - c)).toBeGreaterThan(2 * (16 + 10 + 4));
});

test("graphs that stand side by side have room between them for the names beside their nodes", () => {
  const long = "a name that takes much more room than a dot";
  // The first and largest has a row of its own, the others share one
  const { nodes, edges } = graph(
    "r r1 r2 a b c d",
    "r1>r:is_a r2>r:is_a b>a:is_a d>c:is_a",
  );
  const data = {
    nodes: nodes.map(({ id }) => ({ id, label: `${id} ${long}` })),
    edges,
  };
  const { places, names } = drawIn(data);
  expect(places.get("a")!.y).toBe(places.get("c")!.y);
  const [left, right] = ["a", "c"]
    .map((id) => ({ x: places.get(id)!.x, room: names.get(id)!.width }))
    .sort((one, other) => one.x - other.x);
  // Its name, and the two half dots
  expect(right.x - left.x).toBeGreaterThan(left.room + 2 * 10);
});
