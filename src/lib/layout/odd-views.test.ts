// A hierarchy in a view without a size, as one that is hidden, and in one that is too narrow for any name.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { SHAPES } from "../../../test/made-up.ts";
import type { GraphData } from "../data.ts";
import { drawHierarchy } from "./hierarchy.ts";
import { UNSEEN } from "./seen.ts";

const drawIn = (data: GraphData, width: number, height: number) =>
  drawHierarchy(data, {}, { ...UNSEEN, view: { width, height } });

// Many that hang together with no other, which go beside and below each other
const pairs = Array.from({ length: 30 }, (_, i) => i);
const APART = graph(
  pairs.map((i) => `a${i} b${i}`).join(" "),
  pairs.map((i) => `b${i}>a${i}:is_a`).join(" "),
);

test.each([
  [0, 0],
  [1280, 0],
  [0, 720],
])("a view of %d x %d is taken for the usual one", (width, height) => {
  for (const data of [SHAPES.twoParents(20), APART])
    expect(drawIn(data, width, height)).toEqual(
      drawHierarchy(data, {}, UNSEEN),
    );
});

const chain = graph(
  "a b c d e",
  "b>a:is_a c>b:is_a d>c:is_a e>d:is_a c>a:is_a",
);
const LONG: GraphData = {
  ...chain,
  nodes: chain.nodes.map(({ id }) => ({
    id,
    label: `${id} with a name for which no narrow view has room on one line`,
  })),
};

test.each([40, 130, 200, 260, 390])(
  "in one column %d pixels wide the rows stay near each other, whatever room the names have",
  (width) => {
    for (const data of [SHAPES.twoParents(20), LONG]) {
      const { places } = drawIn(data, width, 300);
      const rows = [...places.values()].map(({ y }) => y).sort((a, b) => a - b);
      const apart = rows.slice(1).map((y, i) => y - rows[i]);
      // Ten times as far as where names have room
      expect(Math.max(...apart)).toBeLessThan(300);
      expect(Math.min(...apart)).toBeGreaterThan(15);
    }
  },
);

test("a name that has no room in one column does not draw the rows apart where it can be cut", () => {
  const data = graph("a b c d", "b>a c>a d>a");
  const long = "A name that is a little too long for the view";
  const { places, names } = drawIn(
    { ...data, nodes: data.nodes.map(({ id }) => ({ id, label: long })) },
    390,
    480,
  );
  const rows = [...places.values()].map(({ y }) => y);
  expect(Math.max(...rows) - Math.min(...rows)).toBeLessThan(150);
  expect([...names.values()].every(({ only }) => only)).toBe(true);
});
