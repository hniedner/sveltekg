// The rings of the radial layout as nodes are opened: whichever nodes that is, most of the picture stays.
import { expect, test } from "vitest";
import { median } from "../../../test/graphs.ts";
import { TREES } from "../../../test/ringed.ts";
import { Positions } from "./positions.ts";

/** How many new children the node of a number gets */
type Opened = readonly [node: number, children: number];

test.each<[string, string, number, readonly Opened[]]>([
  [
    "the later one of two, which gets many more",
    "branches of very uneven depth and width",
    200,
    [
      [25, 1],
      [37, 8],
    ],
  ],
  [
    "two that get as many",
    "branches of very uneven depth and width",
    200,
    [
      [25, 7],
      [37, 7],
    ],
  ],
  [
    "two where all stand close",
    "a star of stars",
    130,
    [
      [7, 2],
      [49, 4],
    ],
  ],
])(
  "most nodes stay near where they stood as nodes are opened: %s",
  (_, shape, size, opened) => {
    const data = TREES[shape](size);
    const positions = new Positions();
    const draw = (graph: typeof data) =>
      new Map(positions.update(graph, "radial", { center: ["n0"] }).positions);
    const before = draw(data);
    const added = opened.flatMap(([node, count]) =>
      Array.from({ length: count }, (_, i) => [`new${node}-${i}`, `n${node}`]),
    );
    const after = draw({
      nodes: [...data.nodes, ...added.map(([id]) => ({ id, label: id }))],
      edges: [
        ...data.edges,
        ...added.map(([source, target]) => ({ source, target, type: "is_a" })),
      ],
    });
    const moves = data.nodes.map(({ id }) => {
      const [from, to] = [before.get(id)!, after.get(id)!];
      return Math.hypot(to.x - from.x, to.y - from.y);
    });
    // Two nodes of a ring are 60 apart
    expect(median(moves)).toBeLessThan(40);
  },
);
