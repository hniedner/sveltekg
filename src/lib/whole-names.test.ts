// The whole view of a small graph with its names, which are placed as they are for the drawing.
import { expect, test } from "vitest";
import { graph } from "../../test/graphs.ts";
import { wholeView } from "../../test/whole-view.ts";
import { staged, zoomOf, type Ends } from "../../test/view-stage.ts";
import { Keys, toGraph } from "./graph.ts";
import { runsOf } from "./layout/drawn.ts";
import { drawHierarchy } from "./layout/hierarchy.ts";
import { namingOf } from "./layout/naming.ts";
import { readGraph } from "./names/graph.ts";
import { finished } from "./names/parts.ts";
import { Placing } from "./names/place.ts";
import { phasesOf } from "./names/swell.ts";
import { resolveStyles } from "./style.ts";

const VIEW = { width: 390, height: 480 };
const width = (of: string) => 6.4 * of.length;
const text = { width, height: 16, cut: (of: string) => of, most: 320 };

test("a small graph whose names fit a narrow view at full size is drawn at that, with every name", () => {
  const plain = graph("top a b c d e", "a>top b>top c>top d>top e>top");
  const data = {
    ...plain,
    nodes: plain.nodes.map(({ id }) => ({
      id,
      label: `Kind ${id} of a rather long name`,
    })),
  };
  const drawn = drawHierarchy(
    data,
    {},
    { width, line: text.height, view: VIEW },
  );
  const styles = resolveStyles(data, {});
  const seen: { it?: ReturnType<typeof staged>; named: number } = { named: 0 };
  const ends: Ends = (whole) => {
    if (!seen.it) return [];
    const { share } = seen.it.it;
    const lines = {
      runOf: runsOf(data, drawn),
      sight: { ground: "light", share: 1 },
    } as const;
    const made = toGraph(data, styles, drawn.places, new Keys(), lines);
    const names = readGraph(made, namingOf(data, drawn), new Map());
    const phases = phasesOf(share, whole, names.size);
    const zooms = { far: whole / 4, whole, phases };
    const frame = { shows: () => true, isOpen: true };
    const all = finished(new Placing(names, zooms, text, frame).to(whole));
    const shown = [...all].map(([i, spot]) => ({ ...names.names[i], ...spot }));
    seen.named = shown.length;
    return shown.map(({ x, y, side, w, h, from }) => ({
      ...{ x, y, from, up: h / 2, down: h / 2 },
      ...(side === "right"
        ? { right: w + 14, left: 0 }
        : { right: 0, left: w + 14 }),
    }));
  };
  seen.it = staged(data, drawn.places, 10, { screen: VIEW, ends });
  seen.it.it.measure(10, undefined, drawn.apart, true);
  seen.it.it.fit(drawn.places);
  expect(seen.named).toBe(6);
  expect(zoomOf(seen.it)).toBeCloseTo(1, 6);
});

// Forty nodes in rows, with so many edges from end to end of a row or, turned, of a column
function bent(count: number, ends = ["n0", "n6"]) {
  const nodes = Array.from({ length: 40 }, (_, i) => ({
    ...{ id: `n${i}`, label: `Node ${i}` },
  }));
  const [source, target] = ends;
  const edges = Array.from({ length: count }, (_, i) => ({
    ...{ source, target, type: `t${i}` },
  }));
  const view = { width: 640, height: 440 };
  return wholeView({ nodes, edges }, { layout: "grid", view });
}

test.each([
  ["above", ["n0", "n6"]],
  ["beside", ["n0", "n35"]],
])(
  "lines between the same nodes that bend beyond all nodes, %s them, are in view where the graph is whole",
  (_, ends) => {
    const places = bent(4, ends)
      .lines()
      .flatMap(({ through }) => through);
    expect(Math.min(...places.map(({ x }) => x))).toBeGreaterThan(0);
    expect(Math.min(...places.map(({ y }) => y))).toBeGreaterThan(0);
  },
);

test("a hundred lines between two nodes leave the others more than half as large as without them", () => {
  const widthOf = (count: number) => {
    const across = bent(count)
      .dots()
      .map(({ x }) => x);
    return Math.max(...across) - Math.min(...across);
  };
  expect(widthOf(100)).toBeGreaterThan(widthOf(1) / 2);
});
