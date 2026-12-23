// How the layouts put what the data say in order: which way it is read, and which edges say nothing.
import { expect, test } from "vitest";
import { layOut } from "./layout.ts";
import {
  crossings,
  distance,
  graph,
  numbered,
  spot,
} from "../../../test/graphs.ts";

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
  const star = graph("hub a b c d e", "a>hub b>hub hub>c hub>d e>hub");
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

test("of a cycle a hierarchy leaves out the edge that closes it, and ranks along the others", () => {
  const open = "a>b b>c d>c e>b";
  expect([
    ...layOut(graph("a b c d e", `${open} c>a`), "hierarchy", {}),
  ]).toEqual([...layOut(graph("a b c d e", open), "hierarchy", {})]);
});

test("a hierarchy draws a node under the parent just above it, not under one further up that comes first", () => {
  const data = graph(
    "top one two three low",
    "low>top one>top two>top three>top low>three",
  );
  const at = spot(layOut(data, "hierarchy", {}));
  expect(at("low").x).toBeCloseTo(at("three").x);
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

test("what stands beside a block of leaves is a full column away from each of its rows", () => {
  const leaves = numbered.slice(0, 9);
  const data = graph(
    `top left right ${leaves.join(" ")} l m r`,
    `left>top right>top l>left m>left ${leaves.map((id) => `${id}>right`).join(" ")} r>top`,
  );
  const at = spot(layOut(data, "hierarchy", {}));
  const xs = leaves.map((id) => at(id).x);
  const column = at("m").x - at("l").x;
  expect(Math.min(...xs) - at("m").x).toBeGreaterThan(column - 1e-6);
  expect(at("r").x - Math.max(...xs)).toBeGreaterThan(column - 1e-6);
});
