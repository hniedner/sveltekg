// The rings of a large radial layout: what hangs further out has its share of the circle, so that a tree is read without
// one line across another.
import { describe, expect, test } from "vitest";
import {
  crossings,
  distance,
  graph,
  median,
  spot,
} from "../../../test/graphs.ts";
import {
  farHub,
  manyParents,
  nearest,
  overDots,
  radiusOf,
  TREES,
  twoHubs,
} from "../../../test/ringed.ts";
import type { GraphData } from "../data.ts";
import { arrange } from "./layout.ts";
import type { Places } from "./place.ts";
import { Positions } from "./positions.ts";

const lay = (data: GraphData, center = ["n0"]) =>
  arrange(data, "radial", { center });

// The radius of the picture if each ring were only as large as its nodes need it, 60 to each, and 120 from the next
function leastRadius(data: GraphData): number {
  const steps = [0];
  data.edges.forEach(({ source, target }) => {
    steps[Number(source.slice(1))] = steps[Number(target.slice(1))] + 1;
  });
  const counts: number[] = [];
  for (const step of steps) counts[step] = (counts[step] ?? 0) + 1;
  return counts
    .slice(1)
    .reduce(
      (radius, count) => Math.max(radius + 120, (count * 60) / (2 * Math.PI)),
      0,
    );
}

const drawnTree = (name: string, size: number) => {
  const data = TREES[name](size);
  return { data, ...lay(data) };
};

describe.each(Object.keys(TREES))("a tree of %s", (name) => {
  test.each([120, 500, 1200])(
    "of %i nodes has no line across another or over a foreign dot, and all its lines are straight",
    (size) => {
      const { data, places, lines } = drawnTree(name, size);
      expect(crossings(data, places)).toBe(0);
      expect(overDots(data, places)).toEqual([]);
      expect(lines!.filter((line) => "bend" in line && line.bend)).toEqual([]);
    },
  );

  test.each([120, 500, 1200])("of %i nodes keeps its dots apart", (size) => {
    // Along the ring they are 60 apart
    expect(nearest(drawnTree(name, size).places)).toBeGreaterThan(59);
  });
});

// How many times as large as its rings alone would need it, without a look at the lines
test.each([
  ["each with four children, the last rank begun at one side", 1.5],
  ["a star of stars", 1.01],
  ["one large family among small ones", 2.4],
  ["branches of very uneven depth and width", 1.5],
  ["a few very wide families", 1.7],
])(
  "a tree of %s is drawn at most %d times as large as its rings",
  (name, most) => {
    for (const size of [120, 500]) {
      const { data, places } = drawnTree(name, size);
      expect(radiusOf(places) / leastRadius(data)).toBeLessThan(most);
    }
  },
);

test("only the lines of a very large family far out may cross others, and only where the picture would be more than two and a half times as large as its rings", () => {
  const data = farHub(520);
  const { places } = lay(data);
  expect(radiusOf(places) / leastRadius(data)).toBeLessThan(2.5);
  expect(crossings(data, places)).toBeGreaterThan(0);
  const edges = data.edges.filter(({ target }) => target !== "n120");
  expect(edges).toHaveLength(120);
  expect(crossings({ nodes: data.nodes, edges }, places)).toBe(0);
  expect(nearest(places)).toBeGreaterThan(59);
});

test.each([
  [90, 15],
  [80, 25],
  [70, 40],
  [60, 50],
  [50, 60],
  [30, 90],
  [20, 200],
  [100, 100],
])(
  "two joined nodes with families of %i and %i have no line across another, and the picture is at most twice as large as its rings",
  (first, second) => {
    const data = twoHubs(first, second);
    const { places } = lay(data);
    expect(crossings(data, places)).toBe(0);
    expect(radiusOf(places) / leastRadius(data)).toBeLessThan(2);
  },
);

// The edges by which each node hangs on the one that reaches it first
const treeIn = (data: GraphData, parents: ReadonlyMap<string, string>) => ({
  nodes: data.nodes,
  edges: [...parents].map(([source, target]) => ({ source, target })),
});

test.each([120, 500])(
  "where %i nodes have several parents, the lines to those that reach them first do not cross",
  (size) => {
    const data = manyParents(size);
    const { places, parents } = lay(data);
    expect(parents!.size).toBe(size - 1);
    expect(crossings(treeIn(data, parents!), places)).toBe(0);
    expect(nearest(places)).toBeGreaterThan(59);
  },
);

test("round two nodes, with a part that nothing leads to: no lines cross, and that part is outermost", () => {
  const tree = TREES["a few very wide families"](300);
  const alone = graph("a b c", "a>b b>c c>a");
  const data = {
    nodes: [...alone.nodes, ...tree.nodes],
    edges: [...alone.edges, ...tree.edges],
  };
  const { places, parents } = lay(data, ["n0", "n2"]);
  expect(crossings(treeIn(data, parents!), places)).toBe(0);
  const far = (id: string) => Math.hypot(places.get(id)!.x, places.get(id)!.y);
  const reached = Math.max(...tree.nodes.map(({ id }) => far(id)));
  for (const { id } of alone.nodes) expect(far(id)).toBeGreaterThan(reached);
});

test.each(Object.keys(TREES))(
  "a tree of %s that grows node by node has no crossing, and most of it stays where it is",
  (name) => {
    const full = TREES[name](260);
    const at = (size: number): GraphData => ({
      nodes: full.nodes.slice(0, size),
      edges: full.edges.slice(0, size - 1),
    });
    const positions = new Positions();
    const draw = (size: number): Places =>
      new Map(
        positions.update(at(size), "radial", { center: ["n0"] }).positions,
      );
    let before = draw(200);
    for (let size = 205; size <= 260; size += 5) {
      const after = draw(size);
      expect(crossings(at(size), after)).toBe(0);
      const [was, is] = [spot(before), spot(after)];
      const moves = [...before.keys()].map((id) => distance(was(id), is(id)));
      // Of what the picture is across
      expect(median(moves)).toBeLessThan(0.05 * 2 * radiusOf(after));
      before = after;
    }
  },
);
