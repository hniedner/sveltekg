// Which labels show at which zoom. A zoom is in pixels to one unit of the graph. Every character is as wide as the next
// here; what a browser measures is for site/browser/labels.spec.ts.
import { expect, test } from "vitest";
import { ladderOf, meets, zoomsOf, type Labelled } from "./label-choice.ts";
import { random, terminology } from "../../test/graphs.ts";

const WIDE = 7;
const HIGH = 16;
const text = { width: (of: string) => WIDE * of.length, height: HIGH };

const at = (
  x: number,
  y: number,
  label: string,
  more: Partial<Labelled> = {},
): Labelled => ({ x, y, label, size: 10, edges: 0, ...more });

const zooms = (nodes: readonly Labelled[], ladder: readonly number[]) =>
  zoomsOf(nodes, ladder, text);

// The zoom from which a label that begins to show must be clear of the nodes, as the last argument: 0 in a graph that has
// room when it is whole; in a crowd the zoom from which its nodes have their full size
const choose: (
  ...asks: [...Parameters<typeof zoomsOf>, clear?: number]
) => number[] = zoomsOf;
const clearing = (
  nodes: readonly Labelled[],
  ladder: readonly number[],
  clear: number,
) => choose(nodes, ladder, text, meets, clear);

/** The labels that show at a zoom, as their boxes without any margin: to the right of the node at its full size */
const boxes = (
  nodes: readonly Labelled[],
  from: readonly number[],
  zoom: number,
) =>
  nodes.flatMap(({ x, y, size, label }, index) =>
    from[index] <= zoom
      ? [
          {
            label,
            left: x * zoom + size,
            right: x * zoom + size + text.width(label),
            top: y * zoom - HIGH / 2,
            bottom: y * zoom + HIGH / 2,
          },
        ]
      : [],
  );
type Box = ReturnType<typeof boxes>[number];

const overlap = (a: Box, b: Box, room = 0) =>
  a.left < b.right + room &&
  b.left < a.right + room &&
  a.top < b.bottom + room &&
  b.top < a.bottom + room;

const overlaps = (shown: Box[]) =>
  shown.flatMap((one, index) =>
    shown
      .slice(index + 1)
      .filter((other) => overlap(one, other))
      .map((other) => `${one.label} over ${other.label}`),
  );

// Less its first pixels, which may be left free between a node and its label
const FREE = 4;

/** Which labels cover a node other than their own at a zoom, where all nodes have their full size */
const covers = (
  nodes: readonly Labelled[],
  from: readonly number[],
  zoom: number,
) =>
  boxes(nodes, from, zoom).flatMap(({ label, left, right, top, bottom }) =>
    nodes
      .filter((node) => {
        const [x, y] = [node.x * zoom, node.y * zoom];
        const beside = Math.max(left + FREE - x, x - right, 0);
        const above = Math.max(top - y, y - bottom, 0);
        return (
          node.label !== label && Math.hypot(beside, above) < node.size - 1e-6
        );
      })
      .map((node) => `${label} over the node ${node.label}`),
  );

/** From one zoom to another, by 3 % each time */
const onTheWay = (far: number, near: number) =>
  Array.from(
    { length: Math.ceil(Math.log(near / far) / Math.log(1.03)) + 1 },
    (_, step) => Math.min(near, far * 1.03 ** step),
  );

// Nodes of any size strewn over 1000 units, a few with many edges
function strewn(seed: number, count = 150): Labelled[] {
  const next = random(seed);
  return Array.from({ length: count }, (_, index) =>
    at(
      next() * 1000,
      next() * 1000,
      `${index} `.padEnd(3 + Math.floor(next() * 22), "x"),
      { size: 4 + next() ** 3 * 60, edges: Math.floor(1 / (next() + 0.02)) },
    ),
  );
}
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const LADDER = ladderOf(0.25, 20);

test("the zoom goes from far to near in about a dozen steps", () => {
  expect(LADDER[0]).toBeCloseTo(0.25, 10);
  expect(LADDER.at(-1)).toBeCloseTo(20, 10);
  expect(LADDER.length).toBeGreaterThanOrEqual(8);
  expect(LADDER.length).toBeLessThanOrEqual(16);
  expect([...LADDER].sort((a, b) => a - b)).toEqual(LADDER);
  expect(new Set(LADDER).size).toBe(LADDER.length);
});

// That a label which shows stays as one comes closer needs no test of its own: a node has one zoom from which it shows
test.each(SEEDS)(
  "no two labels lie over each other, at a step or between two (seed %i)",
  (seed) => {
    const nodes = strewn(seed);
    const from = zooms(nodes, LADDER);
    // Enough of them to have been in each other's way
    expect(boxes(nodes, from, 20).length).toBeGreaterThan(75);
    const between = LADDER.slice(1).flatMap((near, index) =>
      Array.from(
        { length: 10 },
        (_, part) => LADDER[index] + ((near - LADDER[index]) * part) / 10,
      ),
    );
    expect(
      [...between, 20].flatMap((zoom) => overlaps(boxes(nodes, from, zoom))),
    ).toEqual([]);
  },
);

test("two labels that are apart at two steps and meet on the way are not both shown", () => {
  // The second node is the smaller one: at 1 its label lies far left of the first one's, at 3 on it, at 8 far right
  const nodes = [
    at(0, 0, "abcd", { size: 300, edges: 1 }),
    at(100, 0, "ab", { size: 0 }),
  ];
  const [first, second] = zooms(nodes, [1, 8]);
  expect(first).toBe(1);
  expect(second).toBe(8);
});

test("a label shows from a step of the ladder on, or never", () => {
  const nodes = strewn(9);
  const steps = [...LADDER, Infinity];
  expect(zooms(nodes, LADDER).filter((zoom) => !steps.includes(zoom))).toEqual(
    [],
  );
});

test("a label that has room shows at the furthest step", () => {
  const nodes = [at(0, 0, "a"), at(5000, 0, "b"), at(0, 5000, "c")];
  const [far] = LADDER;
  expect(zooms(nodes, LADDER)).toEqual([far, far, far]);
});

test("a label that shows at no step has another one in its way at the last", () => {
  // Nodes of one size, whose labels keep the distance their nodes have
  const nodes = strewn(10, 400).map((node) => ({ ...node, size: 10 }));
  const from = zooms(nodes, [0.25, 0.5, 1]);
  const shown = boxes(nodes, from, 1);
  const left = nodes.filter((_, index) => from[index] === Infinity);
  expect(left.length).toBeGreaterThan(20);
  const free = left.filter((node) => {
    const [box] = boxes([node], [0], 1);
    return !shown.some((other) => overlap(box, other, 24));
  });
  expect(free.map(({ label }) => label)).toEqual([]);
});

// Nodes a few units apart, whose labels need about 16 pixels
test.each([
  ["the one with more edges", [1, 5, 3], [Infinity, 1, Infinity]],
  ["of as many the first in the data", [2, 2, 2], [1, Infinity, Infinity]],
])("where only one label has room it is %s", (_, edges, expected) => {
  const nodes = edges.map((count, y) => at(0, y, `n${y}`, { edges: count }));
  expect(zooms(nodes, [1])).toEqual(expected);
});

test("what shows from further away stays, also in the way of a node with more edges", () => {
  // At 1 the hub's label meets the top's, at 2 only the leaf's, which has shown since 1
  const wide = "x".repeat(28);
  const top = at(0, 0, wide, { edges: 9 });
  const hub = at(150, 0, wide, { edges: 5 });
  const leaf = at(240, 0, "leaf", { edges: 1 });
  expect(zooms([top, hub, leaf], [1, 2])).toEqual([1, Infinity, 1]);
  expect(zooms([top, hub], [1, 2])).toEqual([1, 2]);
});

test("the same nodes have the same labels, and wherever the graph stands", () => {
  // Sixteenths, which a shift does not round
  const nodes = strewn(11).map((node) => ({
    ...node,
    x: Math.round(node.x * 16) / 16,
    y: Math.round(node.y * 16) / 16,
  }));
  const from = zooms(nodes, LADDER);
  expect(zooms(nodes, LADDER)).toEqual(from);
  const shifted = nodes.map((node) => ({
    ...node,
    x: node.x + 4096,
    y: node.y - 8192,
  }));
  expect(zooms(shifted, LADDER)).toEqual(from);
});

// The least distance in pixels at which two labels, one over the other, both show at the step
const apartAt = (ladder: number[], step: number) => {
  for (let pixels = 0; pixels < 400; pixels += 1) {
    const nodes = [
      at(0, 0, "a label"),
      at(0, pixels / ladder[step], "a label"),
    ];
    if (Math.max(...zooms(nodes, ladder)) <= ladder[step]) return pixels;
  }
  return Infinity;
};

test("labels keep more room between them the further away one is", () => {
  const needed = LADDER.map((_, step) => apartAt(LADDER, step));
  expect(needed.at(-1)).toBeGreaterThanOrEqual(HIGH);
  expect(needed.at(-1)).toBeLessThan(2 * HIGH);
  expect(needed[0]).toBeGreaterThan(1.5 * needed.at(-1)!);
  expect([...needed].sort((a, b) => b - a)).toEqual(needed);
});

test("a large graph shown whole has the labels of some of its hubs and no wall of text", () => {
  const { nodes, edges } = terminology(2000);
  const count = new Map<string, number>();
  for (const { source, target } of edges)
    for (const id of [source, target]) count.set(id, (count.get(id) ?? 0) + 1);
  // 45 columns over 1000 pixels at the furthest step
  const gap = 1000 / 45;
  const placed = nodes.map(({ id }, index) =>
    at((index % 45) * gap, Math.floor(index / 45) * gap, `Concept ${id}`, {
      edges: count.get(id) ?? 0,
    }),
  );
  const from = zooms(placed, ladderOf(1, 20));
  const shown = placed.filter((_, index) => from[index] === 1);
  const most = Math.max(...count.values());
  expect(shown.some(({ edges }) => edges === most)).toBe(true);
  expect(shown.length).toBeGreaterThanOrEqual(8);
  const covered = shown.reduce(
    (sum, { label }) => sum + text.width(label) * HIGH,
    0,
  );
  expect(covered / 1000 ** 2).toBeLessThan(0.25);
});

test.each([
  ["no node", [], []],
  ["one node", [at(3, 4, "a")], [1]],
  ["an empty label, which takes no room", ["", "b"], [Infinity, 1]],
  ["equal places", ["a", "b", "c"], [1, Infinity, Infinity]],
])("%s", (_, given, expected) => {
  const nodes = given.map((it) => (typeof it === "string" ? at(0, 0, it) : it));
  expect(zooms(nodes, [1, 2, 4])).toEqual(expected);
});

test("a long label takes the room of what is drawn of it, 200 px", () => {
  const long = "x".repeat(150);
  const beside = (x: number) =>
    zooms([at(0, 0, long, { edges: 1 }), at(x, 0, "b")], [1])[1];
  expect(beside(100)).toBe(Infinity);
  expect(beside(300)).toBe(1);
});

test.each(SEEDS)(
  "in a graph with room no label covers a node, from where it shows to the closest view (seed %i)",
  (seed) => {
    const nodes = strewn(seed);
    const from = clearing(nodes, LADDER, 0);
    // Most still show in the end
    expect(boxes(nodes, from, 20).length).toBeGreaterThan(75);
    const seen = onTheWay(LADDER[0], 20);
    expect(
      seen.flatMap((zoom) => covers(nodes, from, zoom)).slice(0, 3),
    ).toEqual([]);
    expect(seen.flatMap((zoom) => overlaps(boxes(nodes, from, zoom)))).toEqual(
      [],
    );
  },
);

test.each(SEEDS)(
  "in a crowd the labels that show from far away are as they were, and those that begin where nodes have their size cover none (seed %i)",
  (seed) => {
    const nodes = strewn(seed);
    // A step of the ladder: those that begin right there are among the latter
    const full = LADDER[5];
    const before = zooms(nodes, LADDER);
    const from = clearing(nodes, LADDER, full);
    const far = (all: number[]) => all.map((zoom) => zoom < full && zoom);
    expect(far(from)).toEqual(far(before));
    const seen = onTheWay(full, 20);
    // Some of them lie over nodes
    expect(
      seen.flatMap((zoom) =>
        covers(
          nodes,
          from.map((it) => (it < full ? it : Infinity)),
          zoom,
        ),
      ).length,
    ).toBeGreaterThan(0);
    const late = from.map((it) => (it < full ? Infinity : it));
    expect(boxes(nodes, late, 20).length).toBeGreaterThan(20);
    expect(
      seen.flatMap((zoom) => covers(nodes, late, zoom)).slice(0, 3),
    ).toEqual([]);
  },
);

// The label is 28 px wide and begins 10 px from its node
test.each<[string, Labelled, number]>([
  ["on its line, until it is beyond the label", at(10, 0, ""), 8],
  ["with a label of its own", at(10, 0, "b"), 8],
  ["on its line to the left", at(-10, 0, ""), 1],
  ["a little below, until it is below the label", at(3, 5, ""), 4],
  ["far below", at(3, 40, ""), 1],
  ["on the same place, no larger", at(0, 0, ""), 1],
  ["on the same place, larger", at(0, 0, "", { size: 30 }), Infinity],
])(
  "a label shows from the first step at which it is clear of the other node: %s",
  (_, other, expected) => {
    const nodes = [at(0, 0, "abcd"), other];
    expect(clearing(nodes, [1, 2, 4, 8], 0)[0]).toBe(expected);
  },
);

test("a label that would cover a node only between two steps waits for the second", () => {
  // At 1 the small node is within the large one, at 3.2 under its label, at 8 beyond that
  const nodes = [at(0, 0, "abcd", { size: 300 }), at(100, 0, "", { size: 5 })];
  expect(clearing(nodes, [1, 8], 0)[0]).toBe(8);
});

// So many nodes, as far apart in each graph, and what is compared to choose their labels
function compared(
  count: number,
  ladder = ladderOf(0.05, 5),
  clear?: number,
): number {
  const next = random(count);
  const side = 30 * Math.sqrt(count);
  const nodes = Array.from({ length: count }, (_, index) =>
    at(next() * side, next() * side, `Concept ${index}`, {
      size: 4 + next() * 20,
      edges: Math.floor(next() * 9),
    }),
  );
  let comparisons = 0;
  choose(
    nodes,
    ladder,
    text,
    (...pair) => {
      comparisons += 1;
      return meets(...pair);
    },
    clear,
  );
  return comparisons;
}

test("four times as many nodes take about four times the comparisons, not sixteen times", () => {
  const [few, many] = [compared(1250), compared(5000)];
  // They are counted at all
  expect(few).toBeGreaterThan(1250);
  expect(many / few).toBeLessThan(7);
});

test.each([
  // Neighbours are usually 14 units apart. With room those are 50 px where the graph is whole
  ["with room", ladderOf(3.5 / 4, 3.5 * 20), 0],
  ["in a crowd", ladderOf(0.05, 12), 3.5],
])(
  "to keep the labels off the nodes takes a few comparisons for each node, in a large graph too: %s",
  (_, ladder, clear) => {
    // All go through `meet`, or they would not be counted: where nothing meets, every label shows at once
    expect(
      choose(
        [at(0, 0, "abcd"), at(10, 0, "b")],
        [1, 8],
        text,
        () => false,
        clear,
      ),
    ).toEqual([1, 1]);
    const [few, many] = [1250, 5000].map((count) =>
      compared(count, ladder, clear),
    );
    // The nodes have been looked at too
    expect(many).toBeGreaterThan(compared(5000, ladder));
    expect(many / few).toBeLessThan(7);
    // What the labels of a crowd take among themselves
    expect(many / compared(5000)).toBeLessThan(4);
  },
);

test("many nodes on one place, as those a layout knows nothing of, are looked at as one: the largest", () => {
  const many = Array.from({ length: 1000 }, (_, i) =>
    at(0, 0, "", { size: 5 + (i % 7) }),
  );
  // Close to them, some under and some beside what the largest covers
  const labelled = Array.from({ length: 9 }, (_, i) =>
    at(i % 2 === 0 ? -30 : 12, 14 * (i - 4), `Concept ${i}`),
  );
  let comparisons = 0;
  const from = choose(
    [...labelled, ...many],
    [1, 2],
    text,
    (...pair) => {
      comparisons += 1;
      return meets(...pair);
    },
    0,
  );
  const alone = [...labelled, at(0, 0, "", { size: 11 })];
  expect(from.slice(0, 9)).toEqual(clearing(alone, [1, 2], 0).slice(0, 9));
  expect(from.slice(0, 9)).not.toEqual(zooms(labelled, [1, 2]));
  expect(comparisons).toBeLessThan(1000);
});

// Boxes of 20 by 10 whose nodes are at these places, and whose middles are so far right of them
const box = (x: number, y: number, shift = 0) => ({
  x,
  y,
  shift,
  width: 20,
  height: 10,
});
test.each([
  ["side by side, as far apart as the room", box(25, 0), false],
  ["side by side, a little closer", box(24.9, 0), true],
  ["one below the other, as far apart as the room", box(0, 15), false],
  ["one below the other, a little closer", box(0, 14.9), true],
  ["of nodes on one place, as far apart", box(0, 0, 25), false],
  ["of nodes on one place, a little closer", box(0, 0, 24.9), true],
])(
  "two labels meet where they are closer than the room: %s",
  (_, other, is) => {
    expect(meets(box(0, 0), other, 1, 5)).toBe(is);
    expect(meets(other, box(0, 0), 1, 5)).toBe(is);
  },
);

test("a label keeps off the largest node of a place whichever is the first there, and off one of half a pixel", () => {
  const label = at(0, 0, "abcd");
  const [small, large] = [5, 40].map((size) => at(30, 0, "", { size }));
  const wanted = clearing([label, large], LADDER, 0)[0];
  expect(wanted).toBeGreaterThan(clearing([label, small], LADDER, 0)[0]);
  expect(clearing([label, small, large], LADDER, 0)[0]).toBe(wanted);
  expect(clearing([label, large, small], LADDER, 0)[0]).toBe(wanted);
  const speck = at(10, 0, "", { size: 0.5 });
  expect(clearing([label, speck], [1, 2, 4, 8], 0)[0]).toBe(8);
});

test("a tiny node under the very end of a label is found, wherever the two stand", () => {
  // The label of 28 px begins 5 px from its node
  const found = Array.from({ length: 40 }, (_, x) =>
    clearing(
      [at(x, 0, "abcd", { size: 1 }), at(x + 33, 0, "", { size: 1 })],
      [1, 8],
      0,
    ),
  );
  expect(found.filter(([from]) => from !== 8)).toEqual([]);
});
