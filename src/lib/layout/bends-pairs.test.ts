// Lines bent round nodes: of several edges between the same two only one is, so that they do not lie on each other.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { bent } from "./bends.ts";

test.each([
  ["the same way", "a>b a>b"],
  ["both ways", "a>b b>a"],
])("of two edges between two nodes, %s, one stays straight", (_, edges) => {
  const places = new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 400, y: 0 }],
    ["between", { x: 200, y: 1 }],
  ]);
  const [first, second] = bent(graph("a b between", edges), places);
  expect(first).not.toEqual({ bend: 0 });
  expect(second).toEqual({ bend: 0 });
});
