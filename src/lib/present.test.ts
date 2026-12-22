import { expect, test } from "vitest";
import { present } from "./present.ts";
import { resolveStyles } from "./style.ts";

const of = (...names: string[]) => ({
  nodes: names.map((id) => ({ id, label: id })),
  edges: [],
});
const same = of("a");

test.each([
  ["the first data is shown whole", undefined, of("a"), ["show", "fit"]],
  [
    "data with a node of the earlier data leaves the view",
    of("a", "b"),
    of("b", "c"),
    ["show"],
  ],
  [
    "data without one is another graph, shown whole",
    of("a", "b"),
    of("c"),
    ["show", "fit"],
  ],
  ["the same data only takes the styles", same, same, ["restyle"]],
])("%s", (_, shown, data, expected) => {
  const calls: string[] = [];
  const drawing = {
    show: () => void calls.push("show"),
    restyle: () => void calls.push("restyle"),
    fit: () => void calls.push("fit"),
  };
  present(drawing, shown, data, resolveStyles(data, {}));
  expect(calls).toEqual(expected);
});
