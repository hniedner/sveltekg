// The name of a hovered short line, which stands beside it, among the names of the nodes.
import { expect, test } from "vitest";
import { stage, withFonts } from "../../test/label-stage.ts";

withFonts();

// A short line from a to b, and at its left another node for each of these heights, in pixels above the line, whose name
// runs along the line there
function namedAt(...heights: number[]) {
  const others = heights.map((_, i) => ({ id: `n${i}`, label: "a neighbour" }));
  const nodes = [{ id: "a", label: "" }, { id: "b", label: "" }, ...others];
  const edges = [{ source: "a", target: "b", label: "is" }];
  const places = new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 50, y: 0 }],
    ...heights.map((y, i) => [`n${i}`, { x: -40, y }] as const),
  ]);
  const it = stage({ nodes, edges }, places);
  it.setShare(0.5);
  const before = it.texts();
  it.hoverEdge(0);
  return { ...it, before, line: it.spot("a").y };
}

test.each<[string, number[], number]>([
  ["above it, where no name is", [], -1],
  ["below it, where the name of a node is above", [20], 1],
  ["above it, where the name of a node is below", [-20], -1],
  ["above it, where names of nodes are on both sides", [20, -20], -1],
])("the name of a short line stands %s", (_, heights, side) => {
  const it = namedAt(...heights);
  expect(it.before).toHaveLength(heights.length);
  expect(Math.sign(it.text("is")!.y - it.line)).toBe(side);
});
