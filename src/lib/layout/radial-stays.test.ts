// A radial layout that grows: what the user has opened stays where it is, and so does most of the rest.
import { expect, test } from "vitest";
import { edgesOf, ids } from "../../../test/radial-draws.ts";
import type { GraphData } from "../data.ts";
import { Positions } from "./positions.ts";

const dataOf = (edges: GraphData["edges"]): GraphData => ({
  nodes: [
    ...new Set(edges.flatMap(({ source, target }) => [source, target])),
  ].map((id) => ({ id, label: id })),
  edges,
});

// The places before and after a change of the edges, in one view after another
function grown(before: GraphData["edges"], after: GraphData["edges"]) {
  const positions = new Positions();
  const draw = (edges: GraphData["edges"]) =>
    new Map(
      positions.update(dataOf(edges), "radial", { center: ["middle"] })
        .positions,
    );
  const [from, to] = [draw(before), draw(after)];
  return {
    ...{ from, to },
    moved: (id: string) => to.get(id)!.y - from.get(id)!.y,
  };
}

const under = (count: number) =>
  ids("child", count).map((id) => `${id}>middle`);
const opened = (of: string, count: number) =>
  ids("new", count).map((id) => `${id}>${of}`);

test.each([
  [4, 0, 3],
  [20, 3, 6],
  [20, 9, 12],
  [30, 14, 30],
])(
  "of %i neighbours the one that is opened, number %i, stays where it is as %i come to stand beyond it",
  (count, open, more) => {
    const { moved } = grown(
      edgesOf(...under(count)),
      edgesOf(...under(count), ...opened(`child${open}`, more)),
    );
    expect(moved(`child${open}`)).toBeCloseTo(0);
  },
);

test("where the columns have the room, all nodes stay as one of them is opened", () => {
  const { moved } = grown(
    edgesOf(...under(4)),
    edgesOf(...under(4), ...opened("child0", 3)),
  );
  for (const id of ids("child", 4)) expect(moved(id)).toBeCloseTo(0);
});

test.each([
  [22, 4, 7],
  [22, 6, 4],
  [18, 2, 4],
])(
  "at the side where nothing is opened most nodes stay, of %i, as one goes from under child %i and one comes under child %i",
  (count, lost, found) => {
    const before = [...under(count), `lost>child${lost}`];
    // One opens at the right; at the left a node goes from under one, and another comes under one further down
    const after = [
      ...under(22),
      `found>child${found}`,
      ...opened(`child${count - 2}`, 3),
    ];
    const { from, moved } = grown(edgesOf(...before), edgesOf(...after));
    const left = ids("child", count).filter((id) => from.get(id)!.x < 0);
    expect(left.length).toBeGreaterThan(7);
    const staying = left.filter((id) => Math.abs(moved(id)) < 1);
    expect(staying.length).toBeGreaterThan(left.length / 2);
    expect(staying.length).toBeLessThan(left.length);
  },
);

// A column is moved for what stood before, but only so far
test.each([
  [4, 0, 20],
  [4, 3, 40],
  [10, 0, 60],
])(
  "of %i neighbours, as number %i is opened by %i, no column is moved far off the middle",
  (count, open, more) => {
    const { to } = grown(
      edgesOf(...under(count)),
      edgesOf(...under(count), ...opened(`child${open}`, more)),
    );
    const sides = [-1, 1].map((side) =>
      [...to.values()]
        .filter(({ x }) => Math.sign(x) === side)
        .map(({ y }) => y - to.get("middle")!.y)
        .sort((a, b) => a - b),
    );
    // Each column stays about the middle: it reaches nearly as far to one side of it as to the other
    const height = Math.max(...sides.map((ys) => ys.at(-1)! - ys[0]));
    for (const ys of sides)
      expect(Math.abs(ys.at(-1)! + ys[0]) / 2).toBeLessThan(height / 2);
  },
);

test("what did not open stays near where it stood as a column grows by many rows", () => {
  const { moved } = grown(
    edgesOf(...under(4)),
    edgesOf(...under(4), ...opened("child0", 20)),
  );
  // Three rows, of 36 at most
  for (const id of ids("child", 4))
    expect(Math.abs(moved(id))).toBeLessThan(108);
});
