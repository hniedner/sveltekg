import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { dottedAt, shareAt } from "../legible.js";
import { drawHierarchy, type Direction } from "./hierarchy.ts";
import { pointOn } from "./line.ts";

const SIZE = 10;
const SCALES = [0.03, 0.07, 0.15, 0.3, 0.6, 1];

type Pair = readonly [child: string, parent: string];
const range = (length: number) => Array.from({ length }, (_, i) => i);
const dataOf = (pairs: readonly Pair[]): GraphData => ({
  nodes: [...new Set(pairs.flat())].map((id) => ({
    id,
    label: `The concept with a rather long name ${id}`,
  })),
  edges: pairs.map(([source, target]) => ({ source, target, type: "is_a" })),
});
const leavesOf = (parent: string, count: number): Pair[] =>
  range(count).map((i) => [`${parent}-${i}`, parent]);

// Many families of different sizes. Some leaves have a second parent two ranks up, whose line runs through the rank
// between. Too wide for ranks one below the other, so that all is drawn far apart down the page
const familiesOf = (count: number) =>
  dataOf(
    range(count).flatMap((i): Pair[] => [
      [`f${i}`, "top"],
      ...leavesOf(`f${i}`, 2 + (i % 7)),
      ...(i % 5 === 0 ? [[`f${i}-0`, "top"] as const] : []),
    ]),
  );
const [WIDE, WIDER] = [familiesOf(12), familiesOf(24)];
// Too long for ranks side by side in a narrow view, so that there all is drawn far apart across them
const LONG = dataOf(
  range(4).flatMap((i): Pair[] => [
    ...leavesOf(`f${i}`, 4),
    [`f${i + 1}`, `f${i}`],
  ]),
);

// Folded into one column, far apart down the page, with lines to second parents round it
const ROUND = dataOf([
  ...range(6).map((i): Pair => ["c0", `p${i}`]),
  ...range(5).map((i): Pair => [`c${i + 1}`, `c${i}`]),
]);
const SHAPES = { wide: WIDE, wider: WIDER, long: LONG, round: ROUND };

const drawIn = (
  data: GraphData,
  direction: Direction,
  width: number,
  height: number,
) =>
  drawHierarchy(
    data,
    { hierarchyTypes: ["is_a"], direction },
    { width: (text) => 6.6 * text.length, line: 16, view: { width, height } },
  );

// How far lines stay from the nodes that they do not lead to, in units of the layout: those to the parent of a leaf from
// the other leaves of that parent, and the others
function leastBeside(
  { edges }: GraphData,
  { places, lines }: ReturnType<typeof drawIn>,
) {
  const least = { siblings: Infinity, others: Infinity };
  edges.forEach(({ source, target }, index) => {
    const ends = [places.get(source)!, places.get(target)!] as const;
    const points = Array.from({ length: 201 }, (_, step) =>
      pointOn(lines[index], ...ends, step / 200),
    );
    for (const [id, { x, y }] of places) {
      if (id === source || id === target) continue;
      const key = id.startsWith(`${target}-`) ? "siblings" : "others";
      const away = points.map((at) => Math.hypot(x - at.x, y - at.y));
      least[key] = Math.min(least[key], ...away);
    }
  });
  return least;
}

const at = (apart: number, scale: number) => {
  const share = shareAt(apart * scale, SIZE);
  // Two pixels at full size, one in smaller pictures, and less only where dots are no more than specks
  const line = Math.min(5 * share, Math.max(1, 2 * share));
  return { radius: SIZE * dottedAt(share, SIZE), line };
};

test.each([
  ["wide", "BT", 1280, 720],
  ["wider", "BT", 1280, 720],
  ["wider", "BT", 820, 560],
  ["wide", "TB", 1280, 720],
  ["wide", "BT", 820, 560],
  ["wide", "BT", 390, 480],
  ["wide", "RL", 1280, 720],
  ["wide", "LR", 1280, 720],
  ["long", "RL", 390, 480],
  ["long", "LR", 390, 480],
  ["round", "BT", 390, 480],
] as const)(
  "a %s graph, direction %s in %d by %d: at every scale no line runs through a dot",
  (shape, direction, width, height) => {
    const data = SHAPES[shape];
    const drawn = drawIn(data, direction, width, height);
    const { siblings, others } = leastBeside(data, drawn);
    for (const scale of SCALES)
      expect(Math.min(siblings, others) * scale).toBeGreaterThan(
        at(drawn.apart!, scale).radius,
      );
  },
);

test.each([
  ["wide", "BT"],
  ["wide", "TB"],
  ["wider", "BT"],
] as const)(
  "a %s graph, direction %s: at every scale the line beside leaves stays clear of their dots with its whole width",
  (shape, direction) => {
    const data = SHAPES[shape];
    const drawn = drawIn(data, direction, 1280, 720);
    const { siblings } = leastBeside(data, drawn);
    for (const scale of SCALES) {
      const { radius, line } = at(drawn.apart!, scale);
      expect(siblings * scale).toBeGreaterThan(radius + line / 2);
    }
  },
);

test("in a graph of more than 100 nodes, seen smaller, the lines leave room for larger dots", () => {
  expect(WIDE.nodes.length).toBeLessThan(100);
  expect(WIDER.nodes.length).toBeGreaterThan(100);
  const [few, many] = [WIDE, WIDER].map(
    (data) => drawIn(data, "BT", 1280, 720).apart!,
  );
  expect(many).toBeGreaterThan(1.5 * few);
});
