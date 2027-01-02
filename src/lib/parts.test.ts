// When the drawing needs what lines with pieces in common are drawn with, from the style that an application gives.
import { expect, test } from "vitest";
import { boxStyles } from "./box/styles.ts";
import { hasParts } from "./parts.ts";
import { resolveStyles } from "./style.ts";
import type { EdgeStyle, GraphStyle } from "./types.ts";

const data = {
  nodes: ["a", "b", "c"].map((id) => ({ id, label: id, type: "term" })),
  edges: [
    { source: "a", target: "b", type: "excludes" },
    { source: "a", target: "c", type: "part_of" },
  ],
};
const RED = "#d00000";

/** Among boxes or not, with a red line and another one */
function needs(excludes: Partial<EdgeStyle>, isBoxed = true) {
  const graphStyle: GraphStyle = {
    ...(isBoxed && { nodeTypes: { term: { box: {} } } }),
    edgeTypes: { excludes, part_of: { color: RED } },
  };
  return hasParts({
    styles: resolveStyles(data, { graphStyle }),
    boxes: boxStyles({ graphStyle }, data),
  });
}

test.each([
  ["another colour", { color: "#0000d0" }],
  // Drawn in another one all the same, as the lines of a layout have two
  ["the package's own colour, said by the application", { color: "#6b7280" }],
  ["no colour of its own", {}],
  ["another colour on a dark ground", { color: { light: RED, dark: "#fff" } }],
  ["dashes", { color: RED, line: "dashed" }],
] as const)("among boxes a line with %s needs it", (_, excludes) => {
  expect(needs(excludes)).toBe(true);
});

test.each([RED, "#D00000", "rgb(208, 0, 0)"])(
  "two lines of one colour do not, where one of them is written %s",
  (color) => {
    expect(needs({ color })).toBe(false);
  },
);

test("without a box only dashes need it", () => {
  expect(needs({ color: "#0000d0" }, false)).toBe(false);
  expect(needs({ color: RED, line: "dotted" }, false)).toBe(true);
});
