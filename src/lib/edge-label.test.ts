// Where the label of the hovered edge stands: at the writer, on a canvas that records (test/label-stage.ts).
import { expect, test } from "vitest";
import { NEAR, stage, withFonts } from "../../test/label-stage.ts";
import { usableData } from "./data.ts";
import { graphAsText } from "./text.ts";
import type { GraphEdge } from "./types.ts";

withFonts();

// The ground of the label of the one edge, from a to b, in units of one pixel in a view of 800 by 1600
function edgeOf(
  label: string,
  spots: Record<string, [number, number]>,
  zoom = 1,
) {
  const data = {
    nodes: Object.keys(spots).map((id) => ({ id, label: "" })),
    edges: [{ source: "a", target: "b", label }],
  };
  const places = new Map(
    Object.entries(spots).map(([id, [x, y]]) => [id, { x, y }]),
  );
  const it = stage(data, places);
  it.zoomTo(zoom);
  it.hoverEdge(0);
  const drawn = it.look();
  const [plate] = drawn.filter(({ does }) => does === "plate");
  const middle = {
    x: plate.x + plate.width / 2,
    y: plate.y + plate.height / 2,
  };
  const lines = drawn.filter(({ does }) => does === "fill");
  return { middle, lines: lines.map(({ text }) => text), spot: it.spot };
}

test.each<[string, [number, number], [number, number]]>([
  ["that crosses it far from its middle", [-40_000, -10_000], [2000, 500]],
  ["of which only the very end is in view", [-99_400, -20_000], [600, 0]],
])(
  "the label of an edge %s is on the part of the line that is seen",
  (_, a, b) => {
    const { middle, spot } = edgeOf("part of", { a, b });
    const [from, to] = [spot("a"), spot("b")];
    const slope = (to.y - from.y) / (to.x - from.x);
    expect(middle.y).toBeCloseTo(to.y + slope * (middle.x - to.x), 6);
  },
);

test("a dot near the edge that the label does not cover leaves it at the middle", () => {
  const { middle, spot } = edgeOf(
    "part of",
    { a: [0, 0], b: [40, 0], near: [20, 4] },
    NEAR,
  );
  expect(middle.x).toBeCloseTo((spot("a").x + spot("b").x) / 2, 6);
  expect(middle.y).toBeCloseTo(spot("a").y, 6);
});

test("the joiners at the end of a long word are not put on a line of their own", () => {
  const label = `${"a".repeat(30)}__`;
  expect(edgeOf(label, { a: [0, 0], b: [600, 0] }).lines).toEqual([label]);
});

/** Of the one edge from a to b, as unchecked data has it: what the drawing and the graph as text call it */
function calledOf(given: object) {
  const nodes = ["a", "b"].map((id) => ({ id, label: "" }));
  const edge = { source: "a", target: "b", ...given } as GraphEdge;
  const data = usableData(nodes, [edge]);
  const places = new Map(
    data.nodes.map(({ id }, i) => [id, { x: 600 * i, y: 0 }]),
  );
  const it = stage(data, places);
  it.hoverEdge(0);
  const [{ leaving }] = graphAsText(data);
  return { drawn: it.texts(), written: leaving.map((one) => one.relation) };
}

test.each<[string, unknown]>([
  ["is empty", ""],
  ["is a blank", " "],
  ["is a zero-width space", "\u200B"],
  ["is `false`", false],
])("an edge whose label %s is called by its type", (_, label) => {
  expect(calledOf({ type: "part_of", label })).toEqual({
    drawn: ["part_of"],
    written: ["part_of"],
  });
});

test("an edge whose label is the number 0 is called 0", () => {
  expect(calledOf({ type: "part_of", label: 0 })).toEqual({
    drawn: ["0"],
    written: ["0"],
  });
});

test("the blanks around the label of an edge are not drawn with it", () => {
  expect(calledOf({ label: "  part of " }).drawn).toEqual(["part of"]);
});
