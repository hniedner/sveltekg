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

test("four times as many nodes take about four times the comparisons, not sixteen times", () => {
  // As far apart in both graphs
  const compared = (count: number) => {
    const next = random(count);
    const side = 30 * Math.sqrt(count);
    const nodes = Array.from({ length: count }, (_, index) =>
      at(next() * side, next() * side, `Concept ${index}`, {
        size: 4 + next() * 20,
        edges: Math.floor(next() * 9),
      }),
    );
    let comparisons = 0;
    zoomsOf(nodes, ladderOf(0.05, 5), text, (...pair) => {
      comparisons += 1;
      return meets(...pair);
    });
    return comparisons;
  };
  const [few, many] = [compared(1250), compared(5000)];
  // They are counted at all
  expect(few).toBeGreaterThan(1250);
  expect(many / few).toBeLessThan(7);
});
