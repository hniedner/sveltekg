// The rings of a large radial layout as nodes and edges go: what stays keeps its room, and the picture its size.
import { describe, expect, test } from "vitest";
import {
  distance,
  graph,
  median,
  spot,
  terminology,
} from "../../../test/graphs.ts";
import {
  manyParents,
  nearest,
  radiusOf,
  TREES,
  without,
} from "../../../test/ringed.ts";
import type { GraphData } from "../data.ts";
import { arrange } from "./layout.ts";
import type { Places } from "./place.ts";
import { Positions } from "./positions.ts";

const options = { center: ["n0"] };
const FOUR = TREES["each with four children, the last rank begun at one side"];

// The places from the middle, one graph after another in one view
function drawnOf(...all: readonly GraphData[]) {
  const positions = new Positions();
  return all.map((data) => {
    positions.update(data, "radial", options);
    const { places, parents, sizes } = positions.drawn!;
    return { places, parents: parents!, isRings: !sizes };
  });
}

// Along the ring two nodes are 60 apart, straight a little less
const APART = 57;

const GRAPHS: Record<string, (seed: number) => GraphData> = {
  terminologies: (seed) => terminology(150 + 30 * seed),
  "graphs with several parents": (seed) => manyParents(150 + 30 * seed, seed),
  "trees with a few very wide families": (seed) =>
    TREES["a few very wide families"](150 + 30 * seed),
};

const CHANGES: Record<string, (data: GraphData, seed: number) => GraphData> = {
  "the middle is hidden": (data) => without(data, (id) => id === "n0"),
  "a node near the middle is hidden": (data, seed) =>
    without(data, (id) => id === `n${1 + (seed % 20)}`),
  "every seventh edge is hidden": ({ nodes, edges }) => ({
    nodes,
    edges: edges.filter((_, i) => i % 7 > 0),
  }),
};

describe.each(Object.keys(GRAPHS))("%s", (kind) => {
  test.each(Object.keys(CHANGES))(
    "where %s no two nodes come close to each other",
    (change) => {
      const all = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((seed) => {
        const before = GRAPHS[kind](seed);
        return drawnOf(before, CHANGES[change](before, seed)).slice(1);
      });
      // Where few nodes are left that can be reached they stand in columns
      const near = all
        .filter(({ isRings }) => isRings)
        .map(({ places }) => nearest(places));
      expect(near.length).toBeGreaterThan(2);
      expect(Math.min(...near)).toBeGreaterThan(APART);
    },
  );
});

test("where the middle is hidden another node takes its place, and all others stand round it", () => {
  const linked = graph("n1 n2 n3 n4", "n1>n2 n2>n3 n3>n4").edges;
  const { nodes, edges } = FOUR(300);
  const before = { nodes, edges: [...edges, ...linked] };
  const [, { places, parents }] = drawnOf(
    before,
    without(before, (id) => id === "n0"),
  );
  expect(nearest(places)).toBeGreaterThan(APART);
  const middle = [...places.keys()].filter((id) => !parents.has(id));
  expect(middle).toHaveLength(1);
  const { x, y } = places.get(middle[0])!;
  expect(Math.hypot(x, y)).toBeCloseTo(0);
});

// How far from the middle its own neighbours stand
function nearRing({ places, parents }: ReturnType<typeof drawnOf>[number]) {
  const middle = [...places.keys()].find((id) => !parents.has(id));
  const near = [...places].filter(([id]) => parents.get(id) === middle);
  return median(near.map(([, { x, y }]) => Math.hypot(x, y)));
}

test("where the middle is hidden the neighbours of the new one do not stand far off round an empty disc", () => {
  const shares = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
    const before = terminology(150 + 30 * seed);
    const after = without(before, (id) => id === "n0");
    const [fresh] = drawnOf(after);
    return nearRing(drawnOf(before, after)[1]) / nearRing(fresh);
  });
  expect(Math.max(...shares)).toBeLessThan(1.6);
});

const freshRadius = (data: GraphData) =>
  radiusOf(arrange(data, "radial", options).places);

test("a graph of which little is left is drawn about as large as one that is new", () => {
  const large = FOUR(1200);
  const small = without(large, (id) => Number(id.slice(1)) >= 130);
  const [, { places }] = drawnOf(large, small);
  expect(radiusOf(places) / freshRadius(small)).toBeLessThan(1.6);
});

const moves = (before: Places, after: Places) => {
  const [was, is] = [spot(before), spot(after)];
  return [...after.keys()].map((id) => distance(was(id), is(id)));
};

test("a graph from which a few leaves go keeps its rings, and most of its nodes stay where they are", () => {
  const large = TREES["a few very wide families"](300);
  const inner = new Set(large.edges.map(({ target }) => target));
  const leaves = large.nodes.map(({ id }) => id).filter((id) => !inner.has(id));
  const gone = new Set(leaves.slice(0, 12));
  const [before, after] = drawnOf(
    large,
    without(large, (id) => gone.has(id)),
  );
  expect(radiusOf(after.places)).toBeCloseTo(radiusOf(before.places));
  expect(median(moves(before.places, after.places))).toBeLessThan(1);
});
