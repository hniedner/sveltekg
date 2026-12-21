import { expect, test } from "vitest";
import { present } from "./present.ts";

const ids = (...names: string[]) => names.map((id) => ({ id, label: id }));

test.each([
  ["the first data is shown whole", [], ids("a"), ["show", "fit"]],
  [
    "data with a node of the earlier data leaves the view",
    ids("a", "b"),
    ids("b", "c"),
    ["show"],
  ],
  [
    "data without one is another graph, shown whole",
    ids("a", "b"),
    ids("c"),
    ["show", "fit"],
  ],
])("%s", (_, before, nodes, expected) => {
  const calls: string[] = [];
  const drawing = {
    show: () => void calls.push("show"),
    fit: () => void calls.push("fit"),
  };
  expect(present(drawing, before, { nodes, edges: [] })).toBe(nodes);
  expect(calls).toEqual(expected);
});
