// The hierarchy whichever way it runs: several graphs apart from each other, one picture turned round, one direction for
// all, and the order kept as the graph grows.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import type { GraphEdge } from "../types.ts";
import { drawHierarchy, type Direction } from "./hierarchy.ts";
import { pointOn } from "./line.ts";
import { Positions } from "./positions.ts";
import type { Place, Places } from "./place.ts";

const seen = (width: number, height = 720) => ({
  width: (text: string) => 7 * text.length,
  line: 16,
  view: { width, height },
});

const data = (edges: readonly GraphEdge[]): GraphData => ({
  nodes: [
    ...new Set(edges.flatMap(({ source, target }) => [source, target])),
  ].map((id) => ({ id, label: `The name of ${id}` })),
  edges,
});

// `count` children of a node, named after it
const under = (parent: string, count: number): GraphEdge[] =>
  Array.from({ length: count }, (_, i) => ({
    source: `${parent}.${i}`,
    target: parent,
    type: "is_a",
  }));

const family = (root: string, children: number, each: number) => [
  ...under(root, children),
  ...under(root, children).flatMap(({ source }) => under(source, each)),
];

// Trees of several sizes, none joined to another
const APART = [2, 5, 1, 3, 1, 4].map((size, i) => under(`t${i}`, size));

test.each<[Direction, number]>([
  ["BT", 1280],
  ["LR", 1280],
  ["BT", 390],
])(
  "%s in a view %i wide: separate graphs stand clear of each other, with their names",
  (direction, width) => {
    const { places, names } = drawHierarchy(
      data(APART.flat()),
      { direction },
      seen(width),
    );
    const boxes = APART.map((edges) => {
      const own = data(edges).nodes.flatMap(({ id }) => {
        const [{ x, y }, { side, width: long }] = [
          places.get(id)!,
          names.get(id)!,
        ];
        const to =
          side === "left" ? [-1] : side === "right" ? [1] : [-0.5, 0.5];
        return [{ x, y }, ...to.map((share) => ({ x: x + share * long, y }))];
      });
      const [xs, ys] = [own.map(({ x }) => x), own.map(({ y }) => y)];
      return {
        ...{ left: Math.min(...xs), right: Math.max(...xs) },
        ...{ low: Math.min(...ys), high: Math.max(...ys) },
      };
    });
    const met = boxes.flatMap((a, i) =>
      boxes
        .slice(i + 1)
        .filter(
          (b) =>
            a.left <= b.right &&
            b.left <= a.right &&
            a.low <= b.high &&
            b.low <= a.high,
        )
        .map(() => i),
    );
    expect(met).toEqual([]);
  },
);

test.each<Direction>(["BT", "LR"])(
  "%s: many separate graphs make a picture that is wider for its height in a wide view than in a high one",
  (direction) => {
    const many = Array.from({ length: 24 }, (_, i) => under(`g${i}`, 1));
    const shape = (width: number, height: number) => {
      const { places } = drawHierarchy(
        data(many.flat()),
        { direction },
        seen(width, height),
      );
      const all = [...places.values()];
      const span = (of: number[]) => Math.max(...of) - Math.min(...of);
      return span(all.map(({ x }) => x)) / span(all.map(({ y }) => y));
    };
    expect(shape(1600, 500)).toBeGreaterThan(1.5 * shape(500, 1600));
  },
);

// Children that are joined to each other too, by edges that do not rank: near ones, far ones past others, two twice
const near = (source: string, target: string) => ({
  ...{ source: `root.${source}`, target: `root.${target}` },
  type: "near",
});
const JOINED: GraphEdge[] = [
  ...family("root", 6, 2),
  ...[near("0", "1"), near("1", "0"), near("2", "0"), near("0", "5")],
  ...[near("1", "4"), near("1.0", "1.1"), near("0.0", "3.1")],
];

test.each<[Direction, Direction]>([
  ["BT", "TB"],
  ["RL", "LR"],
])(
  "data turned round and asked for %s's opposite, %s, give the same picture, its lines too",
  (direction, opposite) => {
    const turned = JOINED.map(({ source, target, type }) => ({
      ...{ source: target, target: source, type },
    }));
    const draw = (edges: GraphEdge[], way: Direction) =>
      drawHierarchy(
        { nodes: data(JOINED).nodes, edges },
        { direction: way, hierarchyTypes: ["is_a"] },
        seen(1280),
      );
    const [one, other] = [draw(JOINED, direction), draw(turned, opposite)];
    expect(other.places).toEqual(one.places);
    // A turned line starts where the other ends
    const points = (
      { places, lines }: typeof one,
      edges: GraphEdge[],
      share: (i: number) => number,
    ) =>
      edges.flatMap(({ source, target }, edge) =>
        [1, 2, 3].flatMap((i) => {
          const { x, y } = pointOn(
            lines[edge],
            places.get(source)!,
            places.get(target)!,
            share(i / 4),
          );
          return [x, y];
        }),
      );
    const there = points(one, JOINED, (share) => share);
    expect(there.every(Number.isFinite)).toBe(true);
    points(other, turned, (share) => 1 - share).forEach((at, i) => {
      expect(at).toBeCloseTo(there[i], 0);
    });
  },
);

test.each<Direction>(["BT", "LR"])(
  "%s: the highest of separate graphs stands above all the others",
  (direction) => {
    const { places } = drawHierarchy(
      data([under("low", 1), under("high", 8), under("other", 1)].flat()),
      { direction },
      seen(1280),
    );
    const heights = (name: string) =>
      [...places].filter(([id]) => id.startsWith(name)).map(([, p]) => p.y);
    expect(Math.min(...heights("high"))).toBeGreaterThan(
      Math.max(...heights("low"), ...heights("other")),
    );
  },
);

// Further parents, so that the fewest crossings are had by another order than that of the data
const CROSSED: GraphEdge[] = "b>a c>b d>b e>b d>a e>a d>c d>f"
  .split(" ")
  .map((words) => {
    const [source, target] = words.split(">");
    return { source, target };
  });

test.each([
  ["a b c d e f", ["b", "d", "e"]],
  ["a d b e c f", ["d", "b", "e"]],
])(
  "nodes that stood as %s stay in this order, also where a new drawing would cross fewer lines",
  (before, kept) => {
    const draw = (before?: Places) =>
      drawHierarchy(data(CROSSED), { direction: "BT" }, seen(1280), before)
        .places;
    const order = (places: Places) =>
      ["b", "d", "e"].sort((a, b) => places.get(a)!.x - places.get(b)!.x);
    const stood = new Map(
      before.split(" ").map((id, i) => [id, { x: 100 * i, y: 0 }]),
    );
    expect(order(draw(stood))).toEqual(kept);
    expect(order(draw())).not.toEqual(["b", "d", "e"]);
  },
);

test("a direction that is chosen is one of the two that have parents on top or at the left", () => {
  for (const width of [1280, 390])
    expect(["BT", "RL"]).toContain(
      drawHierarchy(data(family("root", 3, 2)), {}, seen(width)).direction,
    );
});

// A long chain is seen larger one node below the other, a wide fan in columns
const CHAIN = (length: number) =>
  Array.from({ length }, (_, i) => ({
    source: `c${i + 1}`,
    target: `c${i}`,
    type: "is_a",
  }));
const FAN = (size: number) => under("fan", size);

test.each<[string, GraphEdge[], GraphEdge[]]>([
  ["a fan", CHAIN(20), FAN(40)],
  ["a chain", FAN(8), CHAIN(30)],
])(
  "of several graphs the largest, here %s, decides the direction of all",
  (_, small, large) => {
    const way = (edges: GraphEdge[]) =>
      drawHierarchy(data(edges), {}, seen(820)).direction;
    expect(way(small)).not.toBe(way(large));
    expect(way([...small, ...large])).toBe(way(large));
  },
);

test.each<[Direction, number]>([
  ["BT", 1280],
  ["RL", 1280],
  ["BT", 390],
])(
  "%s in a view %i wide: a graph that grows keeps the order of its families, also when the data are listed the other way round",
  (direction, width) => {
    const before = family("root", 4, 3);
    const after = [
      ...[...before].reverse(),
      { source: "new", target: "root.0", type: "is_a" },
    ];
    const positions = new Positions();
    positions.seen = () => seen(width);
    const [was, is] = [before, after].map((edges): Places => {
      positions.update(data(edges), "hierarchy", { direction });
      positions.settle(true);
      return new Map(positions.follow());
    });
    // Along a rank, or down the one column or the columns that lie
    const isDown = direction === "RL" || width < 500;
    const along = ({ x, y }: Place) => (isDown ? -y : x);
    const order = (places: Places) =>
      under("root", 4)
        .map(({ source }) => source)
        .sort((a, b) => along(places.get(a)!) - along(places.get(b)!));
    expect(order(is)).toEqual(order(was));
  },
);
