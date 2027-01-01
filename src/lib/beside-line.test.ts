// The lines of a graph as a name beside one of them looks for the others.
import { expect, test } from "vitest";
import { coursesOf } from "./beside-line.ts";
import type { Drawn } from "./edge-line.ts";
import { Keys, toGraph } from "./graph.ts";
import type { Place } from "./layout/place.ts";
import { resolveStyles } from "./style.ts";

const ENDS: Place[][] = [
  [
    { x: 100, y: 100 },
    { x: 140, y: 190 },
  ],
  [
    { x: 300, y: 250 },
    { x: 120, y: 240 },
  ],
];

// On the screen y grows downwards
const graphToViewport = ({ x, y }: Place): Place => ({ x, y: 600 - y });

const ranks = { from: 0.3, to: 0.6, apart: 0 };

test.each<[string, Drawn]>([
  ["straight", { path: "line" }],
  ["curved", { path: "curved", curvature: 0.25 }],
  ["curved far to the other side", { path: "curved", curvature: -3 }],
  ["round others", { path: "round", round: 3.65 }],
  ["round others to the other side", { path: "round", round: -2 }],
  [
    "along the ranks",
    { path: "ranks", ranks: { ...ranks, along: "x", aside: 0.4 } },
  ],
  [
    "down the ranks",
    { path: "ranks", ranks: { ...ranks, along: "y", aside: -0.4 } },
  ],
])("a line that runs %s lies all within its bounds", (_, drawn) => {
  for (const [a, b] of ENDS) {
    const nodes = ["a", "b"].map((id) => ({ id, label: "" }));
    const data = { nodes, edges: [{ source: "a", target: "b", label: "x" }] };
    const places = new Map([
      ["a", a],
      ["b", b],
    ]);
    const graph = toGraph(data, resolveStyles(data, {}), places, new Keys());
    graph.updateEachEdgeAttributes((_key, edge) => ({ ...edge, ...drawn }));
    const sigma = { getGraph: () => graph, graphToViewport };
    const [{ bounds, points }] = coursesOf(sigma, (node) =>
      graphToViewport(graph.getNodeAttributes(node)),
    );
    for (const { x, y } of points()) {
      expect(x).toBeGreaterThanOrEqual(bounds.left - 1e-6);
      expect(x).toBeLessThanOrEqual(bounds.right + 1e-6);
      expect(y).toBeGreaterThanOrEqual(bounds.low - 1e-6);
      expect(y).toBeLessThanOrEqual(bounds.high + 1e-6);
    }
  }
});
