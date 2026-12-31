// What the names are told to keep off besides the dots and the lines: the strokes of a line that does not hold, and the
// boxes of nodes that are boxes.
import { expect, test } from "vitest";
import { pointsOf } from "../edge-line.js";
import { Keys, toGraph, type DrawnGraph, type DrawnNode } from "../graph.ts";
import { resolveStyles } from "../style.ts";
import { graph } from "../../../test/graphs.ts";
import { readGraph } from "./graph.ts";

const [A, B] = [
  { x: 0, y: 0 },
  { x: 300, y: 400 },
];
const WIDTH = 2;

/** An arrow from a to b, which is changed by `also` before the names are told of it */
function read(also: (drawn: DrawnGraph) => void, line?: { round: number }) {
  const data = graph("a b", "a>b");
  const places = new Map([
    ["a", A],
    ["b", B],
  ]);
  const drawn = toGraph(data, resolveStyles(data, {}), places, new Keys(), {
    runOf: () => ({ line }),
    sight: { ground: "light", share: 1 },
  });
  drawn.edges().forEach((key) => drawn.setEdgeAttribute(key, "full", WIDTH));
  also(drawn);
  const naming = { order: ["a", "b"], ranks: new Map(), parents: new Map() };
  return readGraph(drawn, naming, new Map());
}

test.each([
  ["source" as const, 0, A, B, 0],
  ["target" as const, 1, B, A, 5 * WIDTH],
])(
  "the strokes at the %s of a line are kept free beside that node, on the line and clear of its dot and arrow head",
  (struckAt, node, at, other, head) => {
    const { marks, names } = read((drawn) =>
      drawn
        .edges()
        .forEach((key) =>
          drawn.mergeEdgeAttributes(key, { mark: "struck", struckAt }),
        ),
    );
    const strokes = marks.at(-1)!;
    expect(strokes).toMatchObject({ ...at, at: node });
    const away = names[node].size + head + strokes.r;
    expect(strokes.ox).toBeCloseTo(((other.x - at.x) / 500) * away);
    expect(strokes.oy).toBeCloseTo(((other.y - at.y) / 500) * away);
  },
);

test("a box is kept free as it says, and as a dot it is no larger than it is high or wide", () => {
  const box = {
    ...{ w: 80, h: 30 },
    discs: (x: number, y: number) => [{ x, y, r: 15, ox: 0, oy: 0, free: 1 }],
  } as unknown as NonNullable<DrawnNode["box"]>;
  const { covers, names } = read((drawn) =>
    drawn.updateEachNodeAttributes((_, node) =>
      node.node.id === "b" ? { ...node, box } : node,
    ),
  );
  expect(covers).toEqual([{ ...B, r: 15, ox: 0, oy: 0, free: 1, at: 1 }]);
  expect(names[1].size).toBe(15);
});

test("the strokes at the source of a line that goes round stand where that line leaves its node", () => {
  let points: readonly number[] = [];
  const { marks } = read(
    (drawn) =>
      drawn.forEachEdge((key, edge, ...ends) => {
        drawn.mergeEdgeAttributes(key, { mark: "struck", struckAt: "source" });
        const [from, to] = [ends[0], ends[1]].map((end) =>
          drawn.getNodeAttributes(end),
        );
        points = pointsOf(from, to, edge);
      }),
    { round: 0.5 },
  );
  expect(points.length).toBeGreaterThan(4);
  const { ox, oy } = marks.at(-1)!;
  const [dx, dy] = [points[2] - points[0], points[3] - points[1]];
  expect(Math.cos(Math.atan2(oy, ox) - Math.atan2(dy, dx))).toBeCloseTo(1);
});
