// What of the picture stays when the graph changes and no node was expanded or collapsed, and how a radial one is turned.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import type { LayoutFunction, LayoutOptions } from "../types.ts";
import type { LayoutName } from "./layout.ts";
import type { Place, Places } from "./place.ts";
import { Positions } from "./positions.ts";
import { distance, graph, spot } from "../../../test/graphs.ts";

// Shows the data with all nodes at their end, and answers with a copy of the places
function show(
  positions: Positions,
  data: GraphData,
  layout: LayoutName | LayoutFunction,
  options: LayoutOptions = {},
): Places {
  const { positions: places } = positions.update(data, layout, options);
  positions.settle(true);
  return new Map(places);
}

const middleOf = (places: Places, ids: readonly string[]): Place => {
  const all = ids.map(spot(places));
  const mean = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  return { x: mean(all.map(({ x }) => x)), y: mean(all.map(({ y }) => y)) };
};

const ids = "r a b c";
const edges = "a>r b>r c>r c1>c c2>c";
const small = graph(`${ids} c1 c2`, edges);
// Hangs on none of the others, and is wide enough to move the middle of all
const joined = graph(`${ids} c1 c2 x y z`, `${edges} x>y z>y`);
const dropped = { x: 900, y: -700 };

test("hierarchy: when nodes come that hang on none of the others, a dragged one does not have the rest move", () => {
  const positions = new Positions();
  const before = show(positions, small, "hierarchy");
  positions.move("b", dropped);
  const after = show(positions, joined, "hierarchy");
  expect(after.get("b")).toEqual(dropped);
  for (const id of ["r", "a", "c", "c1", "c2"])
    expect(distance(spot(after)(id), spot(before)(id))).toBeLessThan(1e-6);
});

test("hierarchy: where every node was dragged, those that come stand about the middle of where they were dropped", () => {
  const positions = new Positions();
  const layout = show(new Positions(), joined, "hierarchy");
  const before = show(positions, small, "hierarchy");
  const all = [...before.keys()];
  all.forEach((id, i) =>
    positions.move(id, { x: 500 + 90 * i, y: 40 * i ** 2 }),
  );
  const after = show(positions, joined, "hierarchy");
  const [then, now] = [middleOf(layout, all), middleOf(after, all)];
  for (const id of ["x", "y", "z"]) {
    const [from, to] = [spot(layout)(id), spot(after)(id)];
    expect(to.x - now.x).toBeCloseTo(from.x - then.x);
    expect(to.y - now.y).toBeCloseTo(from.y - then.y);
  }
});

test("own layout: nodes that came while the answer was awaited do not count for the middle that stays", async () => {
  const row: LayoutFunction = ({ nodes }) =>
    Promise.resolve(
      new Map(nodes.map(({ id }, i) => [id, { x: 100 * i ** 2, y: 30 * i }])),
    );
  let answered = () => {};
  const positions = new Positions(() => answered());
  const answer = () => new Promise<void>((done) => (answered = done));
  let heard = answer();
  show(positions, small, row);
  await heard;
  const before = show(positions, small, row);
  heard = answer();
  show(positions, joined, row);
  await heard;
  const after = show(positions, joined, row);
  const first = [...before.keys()];
  expect(
    distance(middleOf(after, first), middleOf(before, first)),
  ).toBeLessThan(1e-6);
});

// How far the nodes are, squared and in all, from how they stood about their middle, with the new picture turned
function misfit(
  before: Places,
  after: Places,
  ids: readonly string[],
  angle: number,
): number {
  const [then, now] = [middleOf(before, ids), middleOf(after, ids)];
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return ids.reduce((sum, id) => {
    const [from, to] = [spot(before)(id), spot(after)(id)];
    const [x, y] = [to.x - now.x, to.y - now.y];
    return (
      sum +
      (x * cos - y * sin - from.x + then.x) ** 2 +
      (x * sin + y * cos - from.y + then.y) ** 2
    );
  }, 0);
}

const spokes = "b>a c>a d>a b1>b b2>b b3>b b4>b c1>c";
const wheel = "a b c d b1 b2 b3 b4 c1";
test.each([
  [
    "all nodes that were there, when the centre was opened",
    ["a"],
    graph(`${wheel} e f g h`, `${spokes} e>a f>a g>a h>g`),
    wheel,
  ],
  [
    "the centre and its neighbours, when another centre comes that leads nowhere",
    ["a", "z"],
    graph(`${wheel} z`, spokes),
    "a b c d",
  ],
])(
  "radial: the picture is turned to stand as close as it can to how it stood, by %s",
  (_, center, data, by) => {
    const positions = new Positions();
    const before = show(positions, graph(wheel, spokes), "radial", { center });
    const after = show(positions, data, "radial", { center });
    const ids = by.split(" ");
    const kept = misfit(before, after, ids, 0);
    for (let turn = 0.05; turn < 2 * Math.PI; turn += 0.05)
      expect(
        misfit(before, after, ids, turn),
        `turned further by ${turn}`,
      ).toBeGreaterThan(kept);
  },
);
