// Which node an arrow key leads to. `y` grows upwards, as in every place.
import { expect, test } from "vitest";
import { nearest, nextNode } from "./direction.ts";
import { layOut } from "./layout.ts";
import { onCircle, type Place, type Places } from "./place.ts";
import { graph, SHAPES } from "../../../test/graphs.ts";

const DIRECTIONS = ["up", "down", "left", "right"] as const;
type Direction = (typeof DIRECTIONS)[number];

// How far a step goes the asked way
const ALONG: Record<Direction, (from: Place, to: Place) => number> = {
  up: (from, to) => to.y - from.y,
  down: (from, to) => from.y - to.y,
  left: (from, to) => from.x - to.x,
  right: (from, to) => to.x - from.x,
};

const byIndex = (places: Place[]): Places =>
  new Map(places.map((place, index) => [`n${index}`, place]));

// The same numbers on every run
function random(seed: number) {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

function scattered(seed: number, count: number): Places {
  const next = random(seed);
  return byIndex(
    Array.from({ length: count }, () => ({
      x: 1000 * next(),
      y: 1000 * next(),
    })),
  );
}

// Few values to choose from, so that many share a row, a column or a place
function lattice(seed: number): Places {
  const next = random(seed);
  return byIndex(
    Array.from({ length: 30 }, () => ({
      x: Math.floor(next() * 5),
      y: Math.floor(next() * 5),
    })),
  );
}

const cluster = (x: number, y: number) =>
  Array.from({ length: 9 }, (_, i) => ({
    x: x + (i % 3),
    y: y + Math.floor(i / 3),
  }));

const line = (at: (i: number) => Place) =>
  byIndex(Array.from({ length: 12 }, (_, i) => at(i)));

// Made in the test: what runs while the file loads belongs to no test
const MADE: [string, () => Places][] = [
  ["a row", () => line((i) => ({ x: i * i, y: 3 }))],
  ["a column", () => line((i) => ({ x: 3, y: i * i }))],
  ["a circle", () => byIndex(onCircle({ x: 0, y: 0 }, 100, 17))],
  [
    "two far clusters",
    () => byIndex([...cluster(0, 0), ...cluster(100_000, 50_000)]),
  ],
  [
    "several nodes on one place",
    () =>
      byIndex([
        ...Array.from({ length: 4 }, () => ({ x: 1, y: 1 })),
        ...Array.from({ length: 3 }, () => ({ x: 2, y: 1 })),
        { x: 0, y: 0 },
      ]),
  ],
  [
    "all nodes on one place",
    () => byIndex(Array.from({ length: 5 }, () => ({ x: 7, y: 7 }))),
  ],
  ...[1, 2, 3, 4, 5, 6].map((seed): [string, () => Places] => [
    `random places, seed ${seed}`,
    () => scattered(seed, 10 * seed),
  ]),
  ...[7, 8, 9, 10, 11, 12].map((seed): [string, () => Places] => [
    `places on a lattice, seed ${seed}`,
    () => lattice(seed),
  ]),
];

const LAID_OUT = (
  ["force", "hierarchy", "radial", "concentric", "grid"] as const
).flatMap((name) =>
  Object.entries(SHAPES).map(([shape, data]): [string, () => Places] => [
    `${shape}, laid out ${name}`,
    () => layOut(data, name, {}),
  ]),
);

const ALL = [...MADE, ...LAID_OUT];

// The nodes that no sequence of arrows leads to, from each node
function unreached(places: Places): string[] {
  return [...places.keys()].flatMap((start) => {
    const seen = new Set([start]);
    for (const from of seen)
      for (const direction of DIRECTIONS) {
        const to = nextNode(places, from, direction);
        if (to !== undefined) seen.add(to);
      }
    return [...places.keys()]
      .filter((id) => !seen.has(id))
      .map((id) => `${start} never reaches ${id}`);
  });
}

test.each(ALL)("in %s every node is reached from every other", (_, places) => {
  expect(unreached(places())).toEqual([]);
});

// Steps to the node itself, to no node, or against the arrow. A node on the same place lies in no direction, so any
// arrow may lead there
function wrongSteps(places: Places): string[] {
  return [...places].flatMap(([from, here]) =>
    DIRECTIONS.flatMap((direction) => {
      const to = nextNode(places, from, direction);
      if (to === undefined) return [];
      const there = places.get(to);
      const good =
        to !== from &&
        there !== undefined &&
        (ALONG[direction](here, there) > 0 ||
          (there.x === here.x && there.y === here.y));
      return good ? [] : [`${direction} from ${from} is ${to}`];
    }),
  );
}

test.each(ALL)(
  "in %s an arrow leads to another node that lies its way",
  (_, places) => {
    expect(wrongSteps(places())).toEqual([]);
  },
);

// Four rows of four, twice as far apart sideways as downwards
const grid: Places = new Map(
  Array.from({ length: 16 }, (_, i) => [
    `${Math.floor(i / 4)}/${i % 4}`,
    { x: 20 * (i % 4), y: -10 * Math.floor(i / 4) },
  ]),
);

test("in a grid each arrow leads to the neighbour in the row or column, and nowhere beyond the edge", () => {
  const at = (row: number, column: number) =>
    grid.has(`${row}/${column}`) ? `${row}/${column}` : undefined;
  for (let row = 0; row < 4; row += 1)
    for (let column = 0; column < 4; column += 1)
      expect(
        DIRECTIONS.map((direction) =>
          nextNode(grid, `${row}/${column}`, direction),
        ),
        `up, down, left and right of ${row}/${column}`,
      ).toEqual([
        at(row - 1, column),
        at(row + 1, column),
        at(row, column - 1),
        at(row, column + 1),
      ]);
});

// A root over two children, each over two leaves; the ranks further apart than the leaves
const tree: Places = new Map(
  (
    [
      ["root", 6, 8],
      ["west", 2, 4],
      ["east", 10, 4],
      ["w1", 0, 0],
      ["w2", 4, 0],
      ["e1", 8, 0],
      ["e2", 12, 0],
    ] as const
  ).map(([id, x, y]) => [id, { x, y }]),
);

test.each<[string, Direction, string[]]>([
  ["root", "down", ["west", "east"]],
  ["west", "up", ["root"]],
  ["east", "up", ["root"]],
  ["west", "down", ["w1", "w2"]],
  ["east", "down", ["e1", "e2"]],
  ["west", "right", ["east"]],
  ["east", "left", ["west"]],
  ["w1", "up", ["west"]],
  ["e2", "up", ["east"]],
  ["w1", "right", ["w2"]],
  ["w2", "right", ["e1"]],
  ["e1", "left", ["w2"]],
])("in a tidy tree, %s and %s leads to one of %j", (from, direction, to) => {
  expect(to).toContain(nextNode(tree, from, direction));
});

test("a single node has no next one", () => {
  const places = layOut(graph("a"), "grid", {});
  expect(
    DIRECTIONS.map((direction) => nextNode(places, "a", direction)),
  ).toEqual([undefined, undefined, undefined, undefined]);
});

test.each<[Direction, string]>([
  ["up", "between"],
  ["down", "between"],
  ["left", "straight"],
  ["right", "straight"],
])(
  "a node just between two directions is one of those that lie %s only when that is up or down: the arrow leads to %s",
  (direction, to) => {
    const [x, y] = { up: [1, 1], down: [1, -1], left: [-1, 1], right: [1, 1] }[
      direction
    ];
    const isUpright = direction === "up" || direction === "down";
    const places = new Map([
      ["here", { x: 0, y: 0 }],
      ["between", { x: 10 * x, y: 10 * y }],
      ["straight", isUpright ? { x: 0, y: 100 * y } : { x: 100 * x, y: 0 }],
    ]);
    expect(nextNode(places, "here", direction)).toBe(to);
  },
);

test("nodes on one place are gone through in their order by right and down, and back by left and up", () => {
  const at = { x: 1, y: 1 };
  const places = byIndex([at, at, at, { x: 9, y: 9 }]);
  expect(
    DIRECTIONS.map((direction) => nextNode(places, "n1", direction)),
  ).toEqual(["n0", "n2", "n0", "n2"]);
});

test("of two that are as near the first in the data is the next one", () => {
  const places = byIndex([
    { x: 0, y: 0 },
    { x: 5, y: 10 },
    { x: -5, y: 10 },
  ]);
  expect(nextNode(places, "n0", "up")).toBe("n1");
});

test("from a node that is not there no arrow leads anywhere", () => {
  expect(nextNode(tree, "gone", "up")).toBeUndefined();
});

test.each<[string, Place[], string | undefined]>([
  [
    "the one that is least far away, in both directions together",
    [
      { x: 40, y: 0 },
      { x: 30, y: -28 },
      { x: 33, y: 45 },
    ],
    "n1",
  ],
  [
    "the first of two that are as near",
    [
      { x: 40, y: -30 },
      { x: 20, y: -30 },
    ],
    "n0",
  ],
  ["none where there is no node", [], undefined],
])("the node nearest to a place is %s", (_, places, id) => {
  expect(nearest(byIndex(places), { x: 30, y: -30 })).toBe(id);
});
