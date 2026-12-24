// Where the radial layout in columns puts what is not a neighbour: several nodes in the middle, what ranks above it and
// what nothing leads to; and what a graph that grows keeps of it.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { WIDEST } from "../label-text.ts";
import {
  above,
  at,
  beside,
  drawn,
  LINE,
  names,
  round,
  type Asked,
  type Picture,
  type Screen,
  WIDE,
} from "../../../test/radial-size-data.ts";
import { Positions } from "./positions.ts";
import { RADIUS } from "./seen.ts";
import { apartDots, runThrough } from "../../../test/picture-checks.ts";
import { wholeView } from "../../../test/whole-view.ts";
import { scattered, VIEWS, type ViewName } from "../../../test/made-up.ts";

const NARROW = { width: 390, height: 720 };

const plus = (
  { nodes, edges }: GraphData,
  ids: string[],
  more: GraphData["edges"] = [],
): GraphData => ({
  nodes: [...nodes, ...ids.map((id) => ({ id, label: id }))],
  edges: [...edges, ...more],
});

test("two nodes in the middle stand side by side about it, near each other, and the columns beyond both", () => {
  const data = plus(
    round({}),
    ["other", "a", "b"],
    [
      { source: "other", target: "middle", type: "near" },
      { source: "a", target: "middle", type: "has" },
      { source: "b", target: "other", type: "has" },
    ],
  );
  const picture = drawn(data, WIDE, ["middle", "other"]);
  const [first, second] = [at(picture, "middle"), at(picture, "other")];
  const [left, right] = [at(picture, "a"), at(picture, "b")];
  expect([second.x, right.x]).toEqual([-first.x, -left.x]);
  expect([first.y, second.y]).toEqual([0, 0]);
  expect(left.x).toBeLessThan(first.x);
  const between = second.x - first.x;
  expect(between).toBeGreaterThan(4 * LINE);
  expect(between).toBeLessThan(2 * (first.x - left.x));
  // One alone is in the middle itself
  expect(at(drawn(data), "middle").x).toBe(0);
});

test.each([WIDE, NARROW])(
  "what nothing leads to stands below all else, from the left edge of the picture on (view %o)",
  (view) => {
    const loose = ["loose0", "loose1", "loose2"];
    const data = plus(round({ kinds: [names(4), names(4)] }), loose);
    const picture = drawn(data, view);
    const all = [...picture.places.keys()];
    const others = all.filter((id) => !loose.includes(id));
    const lowest = Math.min(...others.map((id) => at(picture, id).y));
    const left = Math.min(...others.map((id) => at(picture, id).x));
    for (const id of loose) expect(at(picture, id).y).toBeLessThan(lowest);
    expect(Math.min(...loose.map((id) => at(picture, id).x))).toBe(left);
  },
);

test("an edge of a type that does not rank puts neither of two parents over the other", () => {
  const data = plus(
    round({ kinds: [names(3)], parents: 2 }),
    [],
    [{ source: "parent0", target: "parent1", type: "near" }],
  );
  const { places } = drawn(data);
  const ranked = new Positions();
  ranked.update(data, "radial", {
    center: ["middle"],
    hierarchyTypes: ["is_a"],
  });
  const at = ranked.follow()!;
  expect(at.get("parent0")!.y).toBe(at.get("parent1")!.y);
  // With all types ranking it does
  expect(places.get("parent0")!.y).not.toBe(places.get("parent1")!.y);
});

test.each([
  ["short", 6],
  ["long", 80],
])(
  "parents with %s names stand side by side as near as the names allow",
  (_, length) => {
    const data = round({ kinds: [names(3)], parents: 2 });
    const nodes = data.nodes.map((node) =>
      node.id.startsWith("parent")
        ? { ...node, label: node.id.padEnd(length, "x") }
        : node,
    );
    const picture = drawn({ nodes, edges: data.edges });
    const [a, b] = above(picture)
      .map(({ x }) => x)
      .sort((one, other) => one - other);
    // A name is at most so wide as one is written
    const written = Math.min(WIDEST, 7 * length);
    expect(b - a).toBeGreaterThanOrEqual(written);
    expect(b - a).toBeLessThanOrEqual(written + 4 * LINE);
  },
);

// Each node's place, to a unit
const placed = (positions: Positions) =>
  new Map(
    [...positions.follow()!].map(([id, { x, y }]) => [
      id,
      `${Math.round(x)}, ${Math.round(y)}`,
    ]),
  );

function grown(...graphs: GraphData[]): Positions {
  const positions = new Positions();
  for (const data of graphs)
    positions.update(data, "radial", { center: ["middle"] });
  positions.settle(true);
  return positions;
}

const kinds = (...lengths: number[][]) => round({ kinds: lengths });

test("a graph that grows keeps its columns where they are, though longer names now ask for other ones", () => {
  const family = (last: number): GraphData =>
    round({
      kinds: [
        [...names(3, 3), last],
        [...names(3, 3), last],
      ],
      deep: [2, 2],
    });
  const large = plus(
    family(40),
    ["new"],
    [{ source: "new", target: "k0-1", type: "is_a" }],
  );
  const before = grown(family(3)).follow()!.get("k0-step1")!.x;
  const after = grown(family(3), large).follow()!;
  expect(after.get("k0-step1")!.x).toBe(before);
  expect(after.get("new")!.x).toBe(before);
});

test("a graph in one column that grows stays in one, however few names two would cut by then", () => {
  const small = kinds(names(2, 60), names(2, 60));
  const large = kinds([...names(2, 60), ...names(12, 4)], names(2, 60));
  const positions = new Positions();
  positions.seen = () => ({
    width: (text) => 7 * text.length,
    line: 16,
    view: { width: 640, height: 720 },
  });
  const isBelow = [small, large].map((data) => {
    positions.update(data, "radial", { center: ["middle"] });
    positions.settle(true);
    // All of one column is below the middle, two stand about it
    const at = positions.follow()!;
    return [...at.values()].every(({ y }) => y <= at.get("middle")!.y);
  });
  expect(isBelow).toEqual([true, true]);
});

test.each<[string, Asked, Asked]>([
  [
    "rings to columns",
    { kinds: [names(62), names(62)] },
    { kinds: [names(35), names(35)] },
  ],
  [
    "columns to rings",
    { kinds: [names(40), names(40)] },
    { kinds: [names(62), names(62)] },
  ],
])("where %s take the place of the other form, it is drawn anew", (_, a, b) => {
  expect(placed(grown(round(a), round(b)))).toEqual(placed(grown(round(b))));
});

// One parent over the middle, and so many that hang on that parent alone
function family(more: number): GraphData {
  const ids = Array.from({ length: more }, (_, i) => `side${i}`);
  return plus(
    round({ kinds: [names(2)], parents: 1 }),
    ids,
    ids.map((source) => ({ source, target: "parent0", type: "is_a" })),
  );
}

const isOver = (positions: Positions) => {
  const at = positions.follow()!;
  const [parent, middle] = [at.get("parent0")!, at.get("middle")!];
  return parent.y > middle.y && Math.abs(parent.x - middle.x) < 1;
};

test("what stood above the middle stays there when more comes to hang on it than it has room for", () => {
  expect(isOver(grown(family(0)))).toBe(true);
  expect(isOver(grown(family(12)))).toBe(false);
  expect(isOver(grown(family(0), family(12)))).toBe(true);
});

test("a graph that grows with nothing above the middle has a crowded parent beside it, as from the start", () => {
  const small = kinds(names(2), names(2));
  expect(isOver(grown(small, family(12)))).toBe(false);
});

test("more than a hundred nodes stand in columns where those out of reach make up the number", () => {
  const data = plus(
    round({ kinds: [names(48), names(48)] }),
    Array.from({ length: 20 }, (_, i) => `loose${i}`),
  );
  const picture = drawn(data);
  expect(new Set(beside(picture).map(({ x }) => x)).size).toBeLessThan(5);
});

// How far from the middle names have room, at the side that has less
const nearerEnd = (picture: Picture, unit: number) =>
  Math.min(
    ...[-1, 1].map((side) =>
      Math.min(
        ...[...picture.names!].flatMap(([id, { width }]) => {
          const x = at(picture, id).x / unit;
          return Math.sign(x) === side ? [Math.abs(x) + width] : [];
        }),
      ),
    ),
  );

test.each<[string, Asked, Screen]>([
  ["thirty parents", { kinds: [names(5), names(5)], parents: 30 }, WIDE],
  [
    "parents over names longer at one side",
    { kinds: [names(20, 3), names(4, 40)], parents: 36 },
    WIDE,
  ],
  [
    "parents over close rows",
    { kinds: [names(30), names(30)], parents: 36 },
    { width: 1280, height: 300 },
  ],
])("%s spread no wider than names have room beside", (_, asked, view) => {
  // Long names of their own would have them stand much further apart
  const { nodes, edges } = round(asked);
  const long = nodes.map((node) =>
    node.id.startsWith("parent")
      ? { ...node, label: node.id.padEnd(60, "x") }
      : node,
  );
  const picture = drawn({ nodes: long, edges }, view);
  const { scale } = picture.sizes!;
  const out = Math.max(...above(picture).map(({ x }) => Math.abs(x) / scale));
  // By no more than a dot
  expect(out).toBeLessThanOrEqual(nearerEnd(picture, scale) + 2 * RADIUS);
});

test.each([6, 7])(
  "%i parents stand as low over families four deep as over families one deep",
  (parents) => {
    const lowest = (deep: number) =>
      Math.min(
        ...above(
          drawn(
            round({ kinds: [names(4), names(4)], deep: [deep, deep], parents }),
          ),
        ).map(({ y }) => y),
      );
    expect(lowest(4)).toBe(lowest(1));
  },
);

// Made-up graphs of every kind of neighbour, by their seed
const inView = (seed: number, view: ViewName) => {
  const seen = wholeView(scattered(seed), {
    view: VIEWS[view],
    layout: "radial",
    options: { hierarchyTypes: ["is_a"] },
  });
  return { seen, dots: seen.dots() };
};

test.each<[number, ViewName]>([
  [31, "middle"],
  [56, "narrow"],
  [58, "middle"],
  [67, "middle"],
  [166, "middle"],
])("in scattered graph %i, %s view, no dot lies on another", (seed, view) => {
  expect(apartDots(inView(seed, view).dots)).toEqual([]);
});

// Not every picture is clear of it, but most are
test("of sixty scattered graphs at most half have a line through a dot", () => {
  const through = Array.from({ length: 60 }, (_, i) => i + 1).filter((seed) => {
    const { seen, dots } = inView(seed, "middle");
    return runThrough(seen.lines(), dots).length > 0;
  });
  expect(through.length).toBeLessThanOrEqual(30);
});
