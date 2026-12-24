// An edge that closes a circle leads back over the ranks: its line has a lane beside the nodes there, as any other.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { SHAPES, VIEWS, type ViewName } from "../../../test/made-up.ts";
import { apartDots, runThrough } from "../../../test/picture-checks.ts";
import { wholeView } from "../../../test/whole-view.ts";
import type { GraphData } from "../data.ts";

const DATA = {
  "three nodes in a circle": graph("a b c", "a>b c>a b>c"),
  "20 nodes with circles": SHAPES.dense(20),
  "48 nodes with circles": SHAPES.dense(48),
  "101 nodes with circles": SHAPES.dense(101),
  "200 nodes with circles": SHAPES.dense(200),
};
type Name = keyof typeof DATA;

test.each(
  (Object.keys(DATA) as Name[]).flatMap((name) =>
    (Object.keys(VIEWS) as ViewName[]).flatMap((view) =>
      (["BT", "RL"] as const).map(
        (direction) => [name, view, direction] as const,
      ),
    ),
  ),
)("%s, %s view, %s: no line runs through a dot", (name, view, direction) => {
  const { lines, dots } = wholeView(DATA[name], {
    view: VIEWS[view],
    layout: "hierarchy",
    options: { direction },
  });
  expect(runThrough(lines(), dots())).toEqual([]);
  expect(apartDots(dots())).toEqual([]);
});

// Of three edges one does not rank: some of those join two nodes of one rank
const mixed = ({ nodes, edges }: GraphData): GraphData => ({
  nodes,
  edges: edges.map((edge, i) => ({
    ...edge,
    type: i % 3 === 1 ? "uses" : "is_a",
  })),
});

test.each(
  (["twoParents", "dense"] as const).flatMap((shape) =>
    [48, 101, 200].flatMap((size) =>
      (Object.keys(VIEWS) as ViewName[]).flatMap((view) =>
        (["BT", "RL"] as const).map(
          (direction) => [shape, size, view, direction] as const,
        ),
      ),
    ),
  ),
)(
  "%s of %i nodes with edges within ranks, %s view, %s: no line runs through a dot",
  (shape, size, view, direction) => {
    const { lines, dots } = wholeView(mixed(SHAPES[shape](size)), {
      view: VIEWS[view],
      layout: "hierarchy",
      options: { direction, hierarchyTypes: ["is_a"] },
    });
    expect(runThrough(lines(), dots())).toEqual([]);
  },
);
