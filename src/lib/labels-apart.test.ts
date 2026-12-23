// What lies under the labels of a whole graph, whose nodes have them on every side: no edge of their own node, no other
// label and no other node, at any zoom. On which side one label stands is for labels-sides.test.ts.
import { expect, test } from "vitest";
import { random } from "../../test/graphs.ts";
import {
  boxes,
  crosses,
  sideOf,
  ZOOMS,
  type Box,
} from "../../test/label-sides.ts";
import { SIZE, stage, withFonts } from "../../test/label-stage.ts";

withFonts();

// Sixty nodes strewn over a square, each joined to one of those before it that is near
function strewn(seed: number) {
  const next = random(seed);
  const nodes = Array.from({ length: 60 }, (_, i) => ({
    id: `n${i}`,
    label: `Node ${i}`,
  }));
  const places = new Map(
    nodes.map(({ id }) => [id, { x: next() * 1200, y: -next() * 1200 }]),
  );
  const far = (a: string, b: string) => {
    const [from, to] = [places.get(a)!, places.get(b)!];
    return Math.hypot(from.x - to.x, from.y - to.y);
  };
  const edges = nodes.slice(1).map(({ id }, i) => {
    const near = nodes
      .slice(0, i + 1)
      .sort((a, b) => far(a.id, id) - far(b.id, id));
    return {
      source: id,
      target: near[Math.floor(next() * 2) % near.length].id,
    };
  });
  const on = stage({ nodes, edges }, places);
  // All of it is in view, also from close by
  on.resize(40_000, 40_000);
  on.pan(1000, 1000);
  return { on, nodes, edges };
}
const SEEDS = [1, 2, 3, 4];
const idOf = ({ text }: Box) => text.replace("Node ", "n");
// What `found` tells of a label among all that are drawn, at each zoom: the first few of it
const atEachZoom = (
  { on }: ReturnType<typeof strewn>,
  found: (box: Box, all: Box[]) => string[],
) =>
  ZOOMS.flatMap((zoom) => {
    on.zoomTo(zoom);
    return boxes(on).flatMap((box, _, all) =>
      found(box, all).map((what) => `${box.text} ${what}, at ${zoom}`),
    );
  }).slice(0, 3);

test.each(SEEDS)(
  "in a graph with labels on every side none at rest is crossed by an edge of its node, but on a ground (seed %i)",
  (seed) => {
    const graph = strewn(seed);
    const { on, edges } = graph;
    const crossed = atEachZoom(graph, (box) =>
      box.hasGround
        ? []
        : edges
            .filter(({ source, target }) =>
              [source, target].includes(idOf(box)),
            )
            .filter(({ source, target }) =>
              crosses(on.spot(source), on.spot(target), box),
            )
            .map(({ source, target }) => `under ${source}>${target}`),
    );
    expect(crossed).toEqual([]);
    const sides = boxes(on).map((box) => sideOf(box, on.spot(idOf(box))));
    expect([...new Set(sides)].sort()).toEqual(["above", "below", "right"]);
  },
);

const overlap = (a: Box, b: Box) =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1e-6 &&
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1e-6;
test.each(SEEDS)(
  "no label lies over another one or another node, whatever their sides, at any zoom (seed %i)",
  (seed) => {
    const graph = strewn(seed);
    const { on, nodes } = graph;
    const covered = atEachZoom(graph, (box, all) => [
      ...all
        .filter((other) => other !== box && overlap(box, other))
        .map(({ text }) => `over ${text}`),
      ...nodes
        .filter(({ id }) => {
          const { x, y } = on.spot(id);
          const beside = Math.max(box.left - x, x - box.right, 0);
          const over = Math.max(box.top - y, y - box.bottom, 0);
          return id !== idOf(box) && Math.hypot(beside, over) < SIZE - 1e-6;
        })
        .map(({ label }) => `over the node of ${label}`),
    ]);
    expect(covered).toEqual([]);
    // Close enough most have their label
    expect(boxes(on).length).toBeGreaterThan(45);
  },
);

test("a label below a node and one above the node under it do not meet, however far apart the two are", () => {
  // Pairs far beside each other. The upper node of each has an edge to the right, the lower one also one down
  const pairs = Array.from({ length: 80 }, (_, i) => ({
    ids: [`${i} upper`, `${i} lower`, `${i} right`, `${i} down`],
    x: 2000 * i,
    y: -37 * i,
    apart: 10 + 3 * i,
  }));
  const on = stage(
    {
      nodes: pairs.flatMap(({ ids: [upper, lower, ...others] }) => [
        { id: upper, label: upper },
        { id: lower, label: lower },
        ...others.map((id) => ({ id, label: "" })),
      ]),
      edges: pairs.flatMap(({ ids: [upper, lower, right, down] }) => [
        { source: upper, target: right },
        { source: lower, target: right },
        { source: lower, target: down },
      ]),
    },
    new Map(
      pairs.flatMap(({ ids: [upper, lower, right, down], x, y, apart }) => [
        [upper, { x, y }],
        [lower, { x, y: y - apart }],
        [right, { x: x + 1000, y: y - apart / 2 }],
        [down, { x, y: y - apart - 1000 }],
      ]),
    ),
  );
  on.resize(4_000_000, 100_000);
  const met = ZOOMS.flatMap((zoom) => {
    on.zoomTo(zoom);
    const drawn = new Map(boxes(on).map((box) => [box.text, box]));
    return pairs
      .map(({ ids }) => ids.slice(0, 2).map((id) => drawn.get(id)))
      .filter(([a, b]) => a && b && overlap(a, b))
      .map(([a]) => `${a!.text} at ${zoom}`);
  });
  expect(met.slice(0, 3)).toEqual([]);
  const sides = boxes(on).map(
    (box) => `${box.text.split(" ")[1]} ${sideOf(box, on.spot(box.text))}`,
  );
  expect([...new Set(sides)].sort()).toEqual(["lower above", "upper below"]);
});
