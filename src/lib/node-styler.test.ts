// The style of one node at a time, by which a box is coloured and a dot's size is told to a layout: the same as the
// drawing gives it.
import { expect, test } from "vitest";
import { styleWith } from "../../test/rules-stage.ts";
import { usableData } from "./data.ts";
import { nodeStyler, resolveStyles } from "./style.ts";

test("a node has the size that a rule by column gives it, as in the drawing", () => {
  const data = usableData(
    [2, 4, 10].map((count) => ({ id: `n${count}`, label: "", count })),
    [],
  );
  const graphStyle = styleWith({
    nodeRules: [{ by: "count", domain: [0, 10], range: { size: [6, 20] } }],
  });
  const one = nodeStyler({ graphStyle, all: data });
  const drawn = resolveStyles(data, { graphStyle }).nodes.map(
    ({ size }) => size,
  );
  expect(new Set(drawn).size).toBe(3);
  expect(data.nodes.map((node) => one(node).size)).toEqual(drawn);
});
