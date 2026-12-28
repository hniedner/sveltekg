// The names in a view that is closer than the whole graph, of a graph with lines in most of the places that its layout has
// kept for names: they are placed as they are for the drawing.
import { expect, test } from "vitest";
import { Keys, toGraph } from "./graph.ts";
import { runsOf } from "./layout/drawn.ts";
import { drawHierarchy } from "./layout/hierarchy.ts";
import { namingOf } from "./layout/naming.ts";
import { boxOf } from "./layout/place.ts";
import { NEARLY } from "./names/named.ts";
import { readGraph } from "./names/graph.ts";
import { finished } from "./names/parts.ts";
import { Placing } from "./names/place.ts";
import { phasesOf } from "./names/swell.ts";
import { resolveStyles } from "./style.ts";

const VIEW = { width: 1066, height: 384 };
const width = (of: string) => 6.4 * of.length;
const text = { width, height: 16, cut: (of: string) => of, most: 320 };

// Made-up packages, each of which needs two of those before it
const NODES = Array.from({ length: 150 }, (_, i) => ({
  id: `p${i}`,
  label: `Package number ${i}`,
}));
const EDGES = NODES.flatMap(({ id }, i) =>
  [0, 97]
    .slice(0, i)
    .map((more) => (Math.imul(i + more, 2654435761) >>> 0) % i)
    .map((to) => ({ source: id, target: `p${to}` })),
);

test("three times as close as the whole graph two of three names have come, though lines run where their layout has room", () => {
  const data = { nodes: NODES, edges: EDGES };
  const drawn = drawHierarchy(
    data,
    {},
    { width, line: text.height, view: VIEW },
  );
  const lines = {
    runOf: runsOf(data, drawn),
    sight: { ground: "light", share: 1 },
  } as const;
  const styles = resolveStyles(data, {});
  const made = toGraph(data, styles, drawn.places, new Keys(), lines);
  const graph = readGraph(made, namingOf(data, drawn), new Map());
  const { x, y } = boxOf(drawn.places);
  const whole = Math.min(
    VIEW.width / (x[1] - x[0]),
    VIEW.height / (y[1] - y[0]),
  );
  const zooms = {
    far: whole / 4,
    whole,
    phases: phasesOf(() => 1, whole, 150),
  };
  const zoom = 3 * whole;
  const placing = new Placing(graph, zooms, text, { shows: () => true });
  const named = [...finished(placing.to(zoom)).values()].filter(
    ({ from }) => from <= zoom * NEARLY,
  );
  expect(named.length).toBeGreaterThan(100);
});
