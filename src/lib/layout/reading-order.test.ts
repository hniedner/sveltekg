// How the layouts put what the data say in order: which way it is read, and which edges say nothing.
import { expect, test } from "vitest";
import { drawHierarchy } from "./hierarchy.ts";
import { layOut } from "./layout.ts";
import { crossings, distance, graph, spot } from "../../../test/graphs.ts";

const LAYOUTS = [
  "force",
  "hierarchy",
  "radial",
  "concentric",
  "grid",
  "auto",
] as const;

test.each(LAYOUTS)("%s of no nodes has no places", (name) => {
  expect(layOut({ nodes: [], edges: [] }, name, {}).size).toBe(0);
});

test("a grid is read as a text is: from left to right, then downwards", () => {
  const places = layOut(graph("d a c e b"), "grid", {});
  const read = [...places].sort(
    ([, a], [, b]) => Math.sign(b.y - a.y) || a.x - b.x,
  );
  expect(read.map(([id]) => id)).toEqual(["d", "a", "c", "e", "b"]);
});

test("a star looks the same radial and concentric: the points go round the same way", () => {
  // So many that radial puts them on a ring
  const ids = Array.from({ length: 120 }, (_, i) => `n${i}`);
  const star = graph(
    `hub ${ids.join(" ")}`,
    ids.map((id, i) => (i % 2 ? `${id}>hub` : `hub>${id}`)).join(" "),
  );
  const concentric = spot(layOut(star, "concentric", {}));
  for (const [id, place] of layOut(star, "radial", {}))
    expect(distance(concentric(id), place)).toBeLessThan(1e-6);
});

test.each(["force", "hierarchy"] as const)(
  "%s: an edge from a node to itself moves nothing",
  (name) => {
    const ids = "alone a b c d";
    const edges = "b>a c>a d>b";
    expect([
      ...layOut(graph(ids, `alone>alone ${edges} b>b`), name, {}),
    ]).toEqual([...layOut(graph(ids, edges), name, {})]);
  },
);

test.each([
  ["BT", "x", 1],
  ["TB", "x", 1],
  ["LR", "y", -1],
  ["RL", "y", -1],
] as const)(
  "a hierarchy with direction %s has siblings in the order of the data, along %s (%i)",
  (direction, axis, sign) => {
    const ids = ["m", "a", "z", "k"];
    const data = graph(
      `top ${ids.join(" ")}`,
      ids.map((id) => `${id}>top`).join(" "),
    );
    const at = spot(layOut(data, "hierarchy", { direction }));
    const read = [...ids].sort((a, b) => sign * (at(a)[axis] - at(b)[axis]));
    expect(read).toEqual(ids);
  },
);

// The line of that edge needs room of its own beside the others, so the places are not the very same
test("in a cycle the edge that closes it ranks nothing: the others lead from below to above", () => {
  const { places } = drawHierarchy(graph("a b c d e", "a>b b>c d>c e>b c>a"), {
    direction: "BT",
  });
  const heightOf = (id: string) => places.get(id)!.y;
  for (const [below, above] of ["ab", "bc", "dc", "eb"])
    expect(heightOf(below)).toBeLessThan(heightOf(above));
});

test("a hierarchy draws a node under the parent just above it, not under one further up that comes first", () => {
  const data = graph(
    "top one two three low",
    "low>top one>top two>top three>top low>three",
  );
  expect(drawHierarchy(data, {}).parents.get("low")).toBe("three");
});

// Each has a drawing without crossings, which the order of the data does not give
test.each([
  ["a child of two families", "c>a d>b e>b e>a"],
  ["a child that comes first and leads to a later parent", "d>a d>c e>a"],
  ["a child of a node and of that node's parent", "b>a c>a d>b e>a e>b"],
  ["a pull from below", "c>a d>c d>b e>c f>e f>d"],
  ["a branch beside a leaf", "c>b c>a d>c e>b"],
  ["a longer branch beside a leaf", "c>b c>a d>b e>d"],
  [
    "families that are put in order one after another",
    "c>a d>c d>b e>c e>a f>c g>c h>d h>b i>c",
  ],
])("a hierarchy draws %s without crossing edges", (_, edges) => {
  const ids = [...new Set(edges.match(/\w/g))].sort();
  const data = graph(ids.join(" "), edges);
  expect(crossings(data, layOut(data, "hierarchy", {}))).toBe(0);
});
